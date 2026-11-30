// Google Calendar via each calendar's "Secret address in iCal format".
// Read-only, no OAuth: the secret URLs live only in Vercel env vars.

import ICAL from "ical.js";
import { TZ, addDays } from "../dates";
import type { CalendarEvent, CalendarProvider, CalendarSource } from "./calendar";

const FEEDS: { calendar: CalendarSource; env: string }[] = [
  { calendar: "personal", env: "CALENDAR_ICS_PERSONAL" },
  { calendar: "work", env: "CALENDAR_ICS_WORK" },
  // Extra personal calendars (e.g. a Pilates sub-calendar), so the existing variables never need editing.
  { calendar: "personal", env: "CALENDAR_ICS_EXTRA" },
];

/** An env var may hold several links (one per calendar), separated by spaces, commas or new lines. */
export function feedUrls(value: string | undefined): string[] {
  return (value ?? "")
    .split(/[\s,]+/)
    .map((u) => u.trim().replace(/^webcal:\/\//i, "https://"))
    .filter((u) => /^https?:\/\//i.test(u));
}

export function icsConfigured(): boolean {
  return FEEDS.some((f) => !!process.env[f.env]);
}

function dayAndTime(d: Date, tz: string): { day: string; time: string } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
  return { day: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

function dateOnly(t: ICAL.Time): string {
  return `${t.year}-${String(t.month).padStart(2, "0")}-${String(t.day).padStart(2, "0")}`;
}

/** Turn one occurrence into per-day events in the app timezone. */
function occurrenceToEvents(
  uid: string,
  title: string,
  start: ICAL.Time,
  end: ICAL.Time,
  calendar: CalendarSource,
  wanted: Set<string>,
  tz: string,
  recurring = false,
): CalendarEvent[] {
  const out: CalendarEvent[] = [];
  if (start.isDate) {
    // All-day: DTEND is exclusive.
    const first = dateOnly(start);
    const last = end && end.isDate ? addDays(dateOnly(end), -1) : first;
    for (let d = first; d <= last && out.length < 60; d = addDays(d, 1)) {
      if (wanted.has(d)) out.push({ id: `${calendar}-${uid}-${d}`, calendar, title, day: d, start: "00:00", end: "00:00", allDay: true, recurring });
    }
    return out;
  }
  const s = dayAndTime(start.toJSDate(), tz);
  const e = dayAndTime((end ?? start).toJSDate(), tz);
  // Clip events that cross midnight to each day they touch.
  for (let d = s.day; d <= e.day && out.length < 14; d = addDays(d, 1)) {
    const from = d === s.day ? s.time : "00:00";
    const to = d === e.day ? e.time : "23:59";
    if (d !== s.day && to === "00:00") break;
    if (wanted.has(d)) out.push({ id: `${calendar}-${uid}-${s.day}T${s.time}-${d}`, calendar, title, day: d, start: from, end: to, recurring });
  }
  return out;
}

/** Parse an iCalendar feed and return events that fall on the given days. Exported for tests. */
export function parseIcs(text: string, calendar: CalendarSource, days: string[], tz: string = TZ): CalendarEvent[] {
  if (!days.length) return [];
  const wanted = new Set(days);
  const sorted = [...days].sort();
  // Pad the window by a day on each side to catch timezone shifts.
  const rangeStart = ICAL.Time.fromDateString(addDays(sorted[0], -1));
  const rangeEnd = ICAL.Time.fromDateString(addDays(sorted[sorted.length - 1], 2));

  const root = new ICAL.Component(ICAL.parse(text));
  for (const vtz of root.getAllSubcomponents("vtimezone")) {
    const tzid = String(vtz.getFirstPropertyValue("tzid"));
    if (!ICAL.TimezoneService.has(tzid)) ICAL.TimezoneService.register(vtz);
  }

  const vevents = root.getAllSubcomponents("vevent");
  const exceptions = new Map<string, ICAL.Event[]>();
  const masters: ICAL.Event[] = [];
  for (const v of vevents) {
    const ev = new ICAL.Event(v);
    if (ev.isRecurrenceException()) {
      const list = exceptions.get(ev.uid) ?? [];
      list.push(ev);
      exceptions.set(ev.uid, list);
    } else {
      masters.push(ev);
    }
  }

  const out: CalendarEvent[] = [];
  const cancelled = (c: ICAL.Component) => String(c.getFirstPropertyValue("status") ?? "").toUpperCase() === "CANCELLED";

  for (const ev of masters) {
    if (cancelled(ev.component)) continue;
    const title = ev.summary || "(busy)";
    if (!ev.isRecurring()) {
      if (ev.endDate && ev.endDate.compare(rangeStart) < 0) continue;
      if (ev.startDate.compare(rangeEnd) > 0) continue;
      out.push(...occurrenceToEvents(ev.uid, title, ev.startDate, ev.endDate, calendar, wanted, tz));
      continue;
    }
    for (const exc of exceptions.get(ev.uid) ?? []) ev.relateException(exc);
    const it = ev.iterator();
    let next: ICAL.Time | null;
    let guard = 0;
    while ((next = it.next()) && guard++ < 20000) {
      if (next.compare(rangeEnd) > 0) break;
      const occ = ev.getOccurrenceDetails(next);
      if (cancelled(occ.item.component)) continue;
      if (occ.endDate.compare(rangeStart) < 0) continue;
      out.push(...occurrenceToEvents(ev.uid, occ.item.summary || title, occ.startDate, occ.endDate, calendar, wanted, tz, true));
    }
  }
  // Exceptions whose master is missing from the feed.
  const masterIds = new Set(masters.map((m) => m.uid));
  for (const [uid, list] of exceptions) {
    if (masterIds.has(uid)) continue;
    for (const ev of list) {
      if (cancelled(ev.component)) continue;
      out.push(...occurrenceToEvents(uid, ev.summary || "(busy)", ev.startDate, ev.endDate, calendar, wanted, tz, true));
    }
  }
  return out;
}

export class IcsCalendarProvider implements CalendarProvider {
  readonly name = "Google Calendar (private iCal links)";

  async listEvents(days: string[]): Promise<CalendarEvent[]> {
    const jobs = FEEDS.flatMap(({ calendar, env }) => feedUrls(process.env[env]).map((url, i) => ({ calendar, env, url, i })));
    const results = await Promise.all(
      jobs.map(async ({ calendar, env, url, i }) => {
        try {
          // Cached for 5 minutes so page loads stay fast.
          const res = await fetch(url, { next: { revalidate: 300 } });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return parseIcs(await res.text(), calendar, days);
        } catch (err) {
          console.error(`[calendar] could not load ${env} #${i + 1}:`, err instanceof Error ? err.message : err);
          return [];
        }
      }),
    );
    // The same event can appear on two calendars (e.g. an invite); show it once.
    const seen = new Set<string>();
    return results.flat().filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true)));
  }
}
