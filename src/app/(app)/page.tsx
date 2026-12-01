import { prisma } from "@/lib/db";
import { addDays, fmtTime, minutesOf, nowMinutes, todayStr, weekStart, weekday } from "@/lib/dates";
import { buildWeek, getSettings, type ItemWithArea } from "@/lib/planner";
import { itemPoints } from "@/lib/capacity";
import { earlyStart } from "@/lib/startBy";
import { coveredMinutes, getCalendarProvider, type CalendarEvent } from "@/lib/services/calendar";
import {
  bucketOf,
  dayMonth,
  dow3,
  eventGroup,
  freeMinutes,
  freeText,
  groupOf,
  isWorkBlock,
  monthDay,
  shortTime,
  statusLine,
  tileNote,
  type Group,
} from "@/lib/planView";
import { PlanBoard, type PlanEvent, type PlanRow, type PlanTile, type TodayCard } from "@/components/PlanBoard";

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** How many weeks after this one Coming up lists, before "Later". */
const WEEKS_SHOWN = 4;

/** "part 1 of 2" labels for items split across days, numbered in day order. */
async function partLabels(items: { id: string; partOf: string | null; points: number | null }[]): Promise<Map<string, string>> {
  const roots = [...new Set(items.filter((i) => i.partOf || i.points !== null).map((i) => i.partOf ?? i.id))];
  if (!roots.length) return new Map();
  const rows = await prisma.item.findMany({
    where: { OR: [{ id: { in: roots } }, { partOf: { in: roots } }], status: { in: ["active", "done"] } },
    select: { id: true, partOf: true, scheduledDay: true, createdAt: true },
  });
  const out = new Map<string, string>();
  for (const root of roots) {
    const g = rows
      .filter((r) => (r.partOf ?? r.id) === root)
      .sort((a, b) => (a.scheduledDay ?? "9999").localeCompare(b.scheduledDay ?? "9999") || a.createdAt.getTime() - b.createdAt.getTime());
    if (g.length > 1) g.forEach((r, n) => out.set(r.id, `${n + 1} of ${g.length}`));
  }
  return out;
}

/** One-off events of a later week, with multi-day all-day events shown once ("Thu–Sat"). */
function weekEvents(events: CalendarEvent[]): PlanEvent[] {
  const timed = events.filter((e) => !e.allDay);
  const allDay = new Map<string, CalendarEvent[]>();
  for (const e of events.filter((e) => e.allDay)) allDay.set(e.title, [...(allDay.get(e.title) ?? []), e]);
  const out: (PlanEvent & { sort: string })[] = [];
  for (const [title, list] of allDay) {
    const days = [...new Set(list.map((e) => e.day))].sort();
    const when = days.length > 1 ? `${dow3(days[0])}–${dow3(days[days.length - 1])}` : dow3(days[0]);
    out.push({ id: list[0].id, time: when, title: `${title}, all day`, group: null, sort: `${days[0]} 00:00` });
  }
  for (const e of timed) {
    out.push({ id: e.id, time: `${dow3(e.day)} ${shortTime(e.start)}`, title: e.title, group: eventGroup(e), sort: `${e.day} ${e.start}` });
  }
  return out.sort((a, b) => a.sort.localeCompare(b.sort)).map((e) => ({ id: e.id, time: e.time, title: e.title, group: e.group }));
}

export default async function PlanPage() {
  const today = todayStr();
  const weekSun = weekStart(today);
  const sat = addDays(weekSun, 6);
  const laterDays = Array.from({ length: 7 * WEEKS_SHOWN }, (_, n) => addDays(weekSun, 7 + n));

  const [settings, days, open, future] = await Promise.all([
    getSettings(),
    buildWeek(weekSun, today),
    prisma.item.findMany({
      where: {
        status: { in: ["inbox", "active"] },
        OR: [{ scheduledDay: null }, { scheduledDay: { lt: weekSun } }, { scheduledDay: { gt: sat } }],
      },
      include: { area: true },
      orderBy: [{ deadline: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
    }),
    getCalendarProvider().listEvents(laterDays),
  ]);

  const parts = await partLabels([...days.flatMap((d) => d.items), ...open]);
  const tile = (i: ItemWithArea): PlanTile => {
    const note = tileNote(i, today);
    const part = parts.get(i.id);
    return {
      id: i.id,
      title: i.title,
      group: groupOf(i.area),
      note: [note?.text, part].filter(Boolean).join(" · ") || null,
      warn: !!note?.warn,
      done: i.status === "done",
      triage: i.status === "inbox",
    };
  };

  const wakingMinutes = settings.wakingHours * 60;
  const loads = new Map<string, Partial<Record<Group, number>>>();
  const dayRows: PlanRow[] = days.map((d) => {
    const load: Partial<Record<Group, number>> = {};
    // Meetings by group; time already counted for an earlier group isn't counted again.
    const timed = d.events.filter((e) => !e.allDay).map((e) => ({ g: eventGroup(e), block: isWorkBlock(e), start: minutesOf(e.start), end: minutesOf(e.end) }));
    const counted: { start: number; end: number }[] = [];
    for (const g of ["work", "school", "vol", "life"] as Group[]) {
      const spans = timed.filter((t) => t.g === g);
      if (!spans.length) continue;
      const before = coveredMinutes(counted);
      counted.push(...spans);
      load[g] = coveredMinutes(counted) - before;
    }
    let workTodos = 0;
    for (const i of d.items) {
      const g = groupOf(i.area);
      if (g === "work") workTodos += itemPoints(i, settings);
      else load[g] = (load[g] ?? 0) + itemPoints(i, settings);
    }
    // A work day always holds the day job's hours, planned or not. "Work from …" blocks
    // are work time: work to-dos fit inside them, only meetings take room from them.
    const workMeetings = coveredMinutes(timed.filter((t) => t.g === "work" && !t.block));
    const floor = settings.workDays.includes(weekday(d.day)) ? settings.workHours * 60 : 0;
    const work = Math.max(floor, load.work ?? 0, workMeetings + workTodos);
    if (work) load.work = work;
    loads.set(d.day, load);
    const events = [...d.events]
      .sort((a, b) => Number(!!b.allDay) - Number(!!a.allDay) || a.start.localeCompare(b.start))
      .map((e) =>
        e.allDay
          ? { id: e.id, time: "", title: `${e.title}, all day`, group: null }
          : { id: e.id, time: shortTime(e.start), title: e.title, group: eventGroup(e) },
      );
    return {
      key: `day:${d.day}`,
      target: { day: d.day },
      label: dow3(d.day),
      sub: d.isToday ? "Today" : dayMonth(d.day),
      today: d.isToday,
      load,
      over: !d.isPast && d.capacity.used > d.capacity.budget ? d.capacity.used - d.capacity.budget : 0,
      events,
      tiles: d.items.map(tile),
      empty: "Nothing planned",
    };
  });

  const buckets = open.map((i) => ({ i, b: bucketOf({ ...i, startBy: earlyStart(i) }, weekSun, WEEKS_SHOWN) }));
  const inBucket = (test: (b: (typeof buckets)[number]["b"]) => boolean) => buckets.filter((x) => test(x.b)).map((x) => x.i);

  const thisWeek = inBucket((b) => b.kind === "thisWeek");
  dayRows.push({
    key: "thisWeek",
    target: { week: weekSun },
    label: "No day yet",
    sub: "due this week",
    soft: true,
    events: [],
    tiles: thisWeek.map(tile),
    empty: "",
  });

  const ahead: PlanRow[] = Array.from({ length: WEEKS_SHOWN }, (_, n) => {
    const sun = addDays(weekSun, 7 * (n + 1));
    const evs = future.filter((e) => e.day >= sun && e.day <= addDays(sun, 6) && !e.recurring);
    return {
      key: `week:${sun}`,
      target: { week: sun },
      label: n === 0 ? "Next week" : `Week of ${monthDay(sun)}`,
      sub: n === 0 ? `Week of ${monthDay(sun)}` : "",
      events: weekEvents(evs),
      tiles: inBucket((b) => b.kind === "week" && b.week === sun).map(tile),
      empty: "Nothing due",
      wide: true,
    };
  });
  const later = inBucket((b) => b.kind === "later");
  if (later.length) ahead.push({ key: "later", target: null, label: "Later", sub: "", events: [], tiles: later.map(tile), empty: "", wide: true });
  ahead.push({ key: "noDate", target: { noDate: true }, label: "No date", sub: "", events: [], tiles: inBucket((b) => b.kind === "noDate").map(tile), empty: "", wide: true });

  const status = statusLine(
    days.map((d) => ({
      day: d.day,
      booked: Object.values(loads.get(d.day) ?? {}).reduce((n, m) => n + (m ?? 0), 0),
      open: d.capacity.used,
      room: d.capacity.budget,
    })),
    thisWeek.reduce((n, i) => n + itemPoints(i, settings), 0),
    today,
  );

  const now = nowMinutes();
  const td = days.find((d) => d.isToday)!;
  const kept = await prisma.routineLog.findMany({ where: { day: today, status: "kept" }, select: { routineId: true } });
  const timedToday = td.events.filter((e) => !e.allDay).sort((a, b) => a.start.localeCompare(b.start));
  const stop = minutesOf(settings.hardStop);
  const left = timedToday.filter((e) => minutesOf(e.end) > now && minutesOf(e.start) < stop);
  const free = freeMinutes(now, stop, left.map((e) => ({ start: minutesOf(e.start), end: minutesOf(e.end) })));
  // Repeating chores placed on today sit with the daily basics, not the to-dos.
  const chores = td.items.filter((i) => i.repeatDays);
  const todayCard: TodayCard = {
    day: today,
    label: `${DAY_NAMES[new Date(`${today}T12:00:00Z`).getUTCDay()]} ${dayMonth(today)}`,
    energy: td.energy,
    tiles: td.items.filter((i) => !i.repeatDays).map(tile),
    basics: [
      ...td.anchors.map((r) => ({ id: r.id, name: r.name, kind: "routine" as const, done: kept.some((k) => k.routineId === r.id) })),
      ...chores.map((i) => ({ id: i.id, name: i.title, kind: "item" as const, done: i.status === "done" })),
    ],
    free: free === null ? null : freeText(free),
    now,
    stop,
    nowLabel: shortTime(`${Math.floor(now / 60)}:${now % 60}`),
    stopLabel: shortTime(settings.hardStop),
    hardStop: fmtTime(settings.hardStop),
    events: left.map((e) => ({ id: e.id, title: e.title, start: minutesOf(e.start), end: minutesOf(e.end) })),
  };

  return (
    <PlanBoard
      today={todayCard}
      weekSun={weekSun}
      wakingMinutes={wakingMinutes}
      status={status}
      week={dayRows}
      triage={inBucket((b) => b.kind === "triage").map(tile)}
      ahead={ahead}
    />
  );
}
