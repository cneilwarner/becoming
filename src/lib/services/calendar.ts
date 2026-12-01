// Read-only calendar access. Real calendars come from Google's private iCal
// links (see ical.ts). Local development without those links uses a stub.

import { weekday, minutesOf } from "../dates";
import { IcsCalendarProvider, icsConfigured } from "./ical";
import { hideMirroredWorkBlocks } from "./calendarDedupe";

export type CalendarSource = "personal" | "work";

export interface CalendarEvent {
  id: string;
  calendar: CalendarSource;
  title: string;
  day: string; // YYYY-MM-DD
  start: string; // HH:MM
  end: string; // HH:MM
  allDay?: boolean;
  /** Part of a repeating series (a regular meeting), as opposed to a one-off. */
  recurring?: boolean;
}

export interface CalendarProvider {
  readonly name: string;
  listEvents(days: string[]): Promise<CalendarEvent[]>;
}

/** Calendar labels shown in the UI. Real calendar IDs live in env vars, never in code. */
export const CALENDAR_LABEL: Record<CalendarSource, string> = {
  personal: "Personal",
  work: "Origin Social",
};

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

type Template = { title: string; start: string; end: string; calendar: CalendarSource };

const WEEKLY: Record<number, Template[]> = {
  1: [
    { title: "Weekly planning", start: "09:00", end: "10:00", calendar: "work" },
    { title: "Product review", start: "14:00", end: "15:30", calendar: "work" },
  ],
  2: [
    { title: "Design sync", start: "10:00", end: "11:00", calendar: "work" },
    { title: "Customer interviews", start: "13:00", end: "15:00", calendar: "work" },
    { title: "Investor prep", start: "16:00", end: "17:00", calendar: "work" },
  ],
  3: [
    { title: "1:1 with CEO", start: "11:00", end: "11:30", calendar: "work" },
    { title: "Identity House shift", start: "18:30", end: "20:30", calendar: "personal" },
  ],
  4: [
    { title: "All-hands", start: "09:30", end: "10:30", calendar: "work" },
    { title: "Eng/product roadmap", start: "11:00", end: "12:30", calendar: "work" },
    { title: "Partner call", start: "14:00", end: "15:00", calendar: "work" },
    { title: "Hiring loop", start: "15:30", end: "17:00", calendar: "work" },
  ],
  5: [{ title: "Demo day", start: "15:00", end: "16:00", calendar: "work" }],
  6: [],
  0: [],
};

const OCCASIONAL: Template[] = [
  { title: "Dinner with friends", start: "19:00", end: "21:00", calendar: "personal" },
  { title: "Doctor appointment", start: "08:30", end: "09:30", calendar: "personal" },
  { title: "Coffee chat", start: "12:30", end: "13:15", calendar: "work" },
  { title: "Writing group", start: "10:00", end: "12:00", calendar: "personal" },
];

export class StubCalendarProvider implements CalendarProvider {
  readonly name = "Sample calendar (stub)";

  async listEvents(days: string[]): Promise<CalendarEvent[]> {
    const out: CalendarEvent[] = [];
    for (const day of days) {
      const wd = weekday(day);
      const daily: Template[] =
        wd >= 1 && wd <= 5
          ? [{ title: "Standup", start: "09:30", end: "09:45", calendar: "work" }]
          : [];
      const templates = [...daily, ...WEEKLY[wd]];
      const h = hash(day);
      // Roughly a third of days get one extra event, picked deterministically.
      if (h % 3 === 0) {
        const extra = OCCASIONAL[h % OCCASIONAL.length];
        const isWeekend = wd === 0 || wd === 6;
        if (!(extra.calendar === "work" && isWeekend)) templates.push(extra);
      }
      const extra = templates.length > daily.length + WEEKLY[wd].length ? templates[templates.length - 1] : null;
      templates.forEach((t, i) => out.push({ id: `stub-${day}-${i}`, day, ...t, recurring: t !== extra }));
    }
    return out;
  }
}

export function eventHours(e: CalendarEvent): number {
  if (e.allDay) return 0;
  return (minutesOf(e.end) - minutesOf(e.start)) / 60;
}

class EmptyCalendarProvider implements CalendarProvider {
  readonly name = "Not connected";
  async listEvents(): Promise<CalendarEvent[]> {
    return [];
  }
}

/** Wraps a provider so work blocks that mirror a personal event are left out. */
function withoutMirroredBlocks(p: CalendarProvider): CalendarProvider {
  return { name: p.name, listEvents: async (days) => hideMirroredWorkBlocks(await p.listEvents(days)) };
}

export function getCalendarProvider(): CalendarProvider {
  if (icsConfigured()) return withoutMirroredBlocks(new IcsCalendarProvider());
  // Never show sample meetings on the live site.
  if (process.env.VERCEL || process.env.NODE_ENV === "production") return new EmptyCalendarProvider();
  return new StubCalendarProvider();
}

/**
 * Hours of the day the timed events cover. Overlapping events count once, so a
 * meeting held inside a longer block (e.g. a "work from" day) isn't added twice.
 */
export function coveredHours(events: CalendarEvent[]): number {
  return coveredMinutes(events.filter((e) => !e.allDay).map((e) => ({ start: minutesOf(e.start), end: minutesOf(e.end) }))) / 60;
}

export function coveredMinutes(spans: { start: number; end: number }[]): number {
  const sorted = spans.filter((s) => s.end > s.start).sort((a, b) => a.start - b.start);
  let total = 0;
  let curStart = -1;
  let curEnd = -1;
  for (const s of sorted) {
    if (s.start > curEnd) {
      total += curEnd - curStart;
      curStart = s.start;
      curEnd = s.end;
    } else if (s.end > curEnd) curEnd = s.end;
  }
  return total + (curEnd - curStart);
}
