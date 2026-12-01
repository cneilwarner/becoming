import "server-only";
import type { Area, Item, Routine, Settings } from "@prisma/client";
import { prisma } from "./db";
import { addDays, todayStr, weekday, weekDays, minutesOf, daysBetween } from "./dates";
import { promotedHorizon, type Horizon } from "./horizon";
import { dayCapacity, fullMinutes, type DayCapacity, type Energy, type Size, type Warning } from "./capacity";
import { mergePiecesOnDay } from "./splitPieces";
import { isWorkBlock } from "./planView";
import { getCalendarProvider, coveredHours, type CalendarEvent } from "./services/calendar";

export type ItemWithArea = Item & { area: Area };

export interface DayPlan {
  day: string;
  isToday: boolean;
  isPast: boolean;
  items: ItemWithArea[];
  anchors: Routine[];
  quotas: { id: string; routine: Routine; status: string }[];
  events: CalendarEvent[];
  meetingHours: number;
  energy: Energy | null;
  capacity: DayCapacity;
  warnings: Warning[];
}

export async function getSettings(): Promise<Settings> {
  return (
    (await prisma.settings.findUnique({ where: { id: 1 } })) ??
    (await prisma.settings.create({ data: { id: 1 } }))
  );
}

/**
 * Unfinished items pinned to a past day move to today. rolledFrom keeps the
 * first day they were pinned to, so the board can say "from Thu". If that puts two
 * pieces of a split item on today, they become one card.
 */
export async function rollOverUnfinished(today = todayStr()) {
  const late = await prisma.item.findMany({
    where: { status: "active", scheduledDay: { lt: today } },
    select: { id: true, scheduledDay: true, rolledFrom: true },
  });
  for (const it of late) {
    await prisma.item.update({ where: { id: it.id }, data: { scheduledDay: today, rolledFrom: it.rolledFrom ?? it.scheduledDay } });
  }
  if (late.length) {
    const s = await getSettings();
    await mergePiecesOnDay(today, (i) => fullMinutes(i, s));
  }
}

/**
 * Housekeeping run on page load: deadline-driven horizon promotion and
 * auto-archiving of temporary areas once their work is done.
 */
export async function runMaintenance(today = todayStr()) {
  await rollOverUnfinished(today);
  const open = await prisma.item.findMany({
    where: { status: { in: ["active", "inbox"] }, deadline: { not: null } },
    select: { id: true, horizon: true, deadline: true },
  });
  for (const it of open) {
    const next = promotedHorizon(it.horizon as Horizon, it.deadline, today);
    if (next !== it.horizon) await prisma.item.update({ where: { id: it.id }, data: { horizon: next } });
  }

  // GUESS at "auto-archives when done": a temporary area archives itself once its
  // deadline has passed and nothing in it is open. Before then, the Sunday review
  // offers to archive it early when every item is done.
  const temps = await prisma.area.findMany({ where: { temporary: true, archivedAt: null } });
  for (const a of temps) {
    const openCount = await prisma.item.count({
      where: { areaId: a.id, status: { in: ["active", "inbox"] } },
    });
    const pastDeadline = a.deadline ? today > a.deadline : false;
    if (openCount === 0 && pastDeadline) {
      await prisma.area.update({ where: { id: a.id }, data: { archivedAt: new Date() } });
    }
  }
}

function isWorkDay(day: string, s: Settings) {
  return s.workDays.includes(weekday(day));
}

function eventWarnings(events: CalendarEvent[], day: string, s: Settings): Warning[] {
  const out: Warning[] = [];
  const workDay = isWorkDay(day, s);
  for (const e of events) {
    if (minutesOf(e.end) > minutesOf(s.hardStop)) {
      out.push({ kind: "late-meeting", message: `"${e.title}" runs past the ${s.hardStop} hard stop` });
    }
    if (e.calendar === "work") {
      const outside =
        !workDay ||
        minutesOf(e.start) < minutesOf(s.workStart) ||
        minutesOf(e.end) > minutesOf(s.workEnd);
      if (outside) out.push({ kind: "outside-work-hours", message: `Work meeting outside hours: "${e.title}"` });
    }
  }
  return out;
}

export async function buildDays(days: string[], today = todayStr()): Promise<DayPlan[]> {
  const s = await getSettings();
  const first = days[0];
  const last = days[days.length - 1];
  const [items, routines, placements, energies, events] = await Promise.all([
    prisma.item.findMany({
      where: { status: { in: ["active", "done"] }, scheduledDay: { gte: first, lte: last } },
      include: { area: true },
      orderBy: [{ status: "asc" }, { createdAt: "asc" }],
    }),
    prisma.routine.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    prisma.quotaPlacement.findMany({
      where: { day: { gte: first, lte: last } },
      include: { routine: true },
    }),
    prisma.energyCheckin.findMany({ where: { day: { gte: first, lte: last } } }),
    getCalendarProvider().listEvents(days),
  ]);

  return days.map((day) => {
    const dayItems = items.filter((i) => i.scheduledDay === day);
    const dayEvents = events.filter((e) => e.day === day).sort((a, b) => a.start.localeCompare(b.start));
    const timedEvents = dayEvents.filter((e) => !e.allDay);
    const meetingHours = coveredHours(timedEvents);
    const workEvents = timedEvents.filter((e) => e.calendar === "work" || isWorkBlock(e));
    const workMeetingHours = coveredHours(workEvents.filter((e) => !isWorkBlock(e)));
    const workHoursCovered = coveredHours(workEvents);
    const energy = (energies.find((e) => e.day === day)?.level as Energy) ?? null;
    const wd = weekday(day);
    const capacity = dayCapacity(
      {
        weekday: wd,
        isWorkDay: isWorkDay(day, s),
        meetingHours,
        workMeetingHours,
        workHoursCovered,
        energy,
        items: dayItems
          .filter((i) => i.status === "active")
          .map((i) => ({
            id: i.id,
            title: i.title,
            size: i.size as Size,
            minutes: i.minutes,
            points: i.points,
            // Quick day-job items fit in the Sunday-afternoon prep block.
            isWork: i.area.isWork && !(wd === 0 && i.size === "XS"),
            deadline: i.deadline,
          })),
      },
      s,
    );
    return {
      day,
      isToday: day === today,
      isPast: day < today,
      items: dayItems,
      anchors: routines.filter((r) => r.kind === "anchor" && r.days.includes(wd)),
      quotas: placements
        .filter((p) => p.day === day)
        .map((p) => ({ id: p.id, routine: p.routine, status: p.status })),
      events: dayEvents,
      meetingHours,
      energy,
      capacity,
      warnings: [...capacity.warnings, ...eventWarnings(timedEvents, day, s)],
    };
  });
}

export async function buildWeek(monday: string, today = todayStr()) {
  return buildDays(weekDays(monday), today);
}

/** Active, unscheduled items worth considering for a given week. */
export async function planningPool(monday: string) {
  const sunday = addDays(monday, 6);
  return prisma.item.findMany({
    where: {
      status: "active",
      OR: [{ scheduledDay: null }, { scheduledDay: { lt: monday } }],
      AND: [
        {
          OR: [
            { horizon: { in: ["week", "month"] } },
            { deadline: { lte: addDays(sunday, 31) } },
          ],
        },
      ],
    },
    include: { area: true, goal: true },
    orderBy: [{ deadline: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
  });
}

export interface RoutineStats {
  routine: Routine;
  expected: number;
  kept: number;
  missed: number;
}

/**
 * Routines kept vs. missed over a past range. Anchors count as kept unless
 * marked missed; quota sessions count as kept once their day has passed
 * unless marked missed.
 */
export async function routineStats(from: string, to: string, today = todayStr()): Promise<RoutineStats[]> {
  const routines = await prisma.routine.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } });
  const logs = await prisma.routineLog.findMany({ where: { day: { gte: from, lte: to } } });
  const placements = await prisma.quotaPlacement.findMany({ where: { day: { gte: from, lte: to } } });
  const days: string[] = [];
  for (let d = from; d <= to && d < today; d = addDays(d, 1)) days.push(d);

  return routines.map((r) => {
    if (r.kind === "anchor") {
      const applicable = days.filter((d) => r.days.includes(weekday(d)));
      const missed = logs.filter((l) => l.routineId === r.id && l.status === "missed" && applicable.includes(l.day)).length;
      return { routine: r, expected: applicable.length, kept: applicable.length - missed, missed };
    }
    const mine = placements.filter((p) => p.routineId === r.id && p.day < today);
    const missed = mine.filter((p) => p.status === "missed").length;
    const kept = mine.length - missed;
    const weeks = Math.max(1, Math.round((daysBetween(from, to) + 1) / 7));
    const expected = (r.timesPerWeek ?? 0) * weeks;
    return { routine: r, expected, kept, missed: Math.max(missed, expected - kept) };
  });
}

/** Goals with no activity (items created/updated/done, milestones done) for N days. */
export async function neglectedGoals(today = todayStr()) {
  const s = await getSettings();
  const goals = await prisma.goal.findMany({
    include: {
      items: { select: { updatedAt: true, completedAt: true, createdAt: true } },
      milestones: { select: { doneAt: true } },
    },
    orderBy: { sortOrder: "asc" },
  });
  const now = new Date(`${today}T12:00:00Z`).getTime();
  return goals
    .map((g) => {
      const stamps = [
        ...g.items.flatMap((i) => [i.updatedAt, i.completedAt, i.createdAt]),
        ...g.milestones.map((m) => m.doneAt),
      ].filter((d): d is Date => !!d);
      const lastActivity = stamps.length ? new Date(Math.max(...stamps.map((d) => d.getTime()))) : null;
      const idleDays = lastActivity ? Math.floor((now - lastActivity.getTime()) / 86400000) : Infinity;
      return { goal: g, lastActivity, idleDays };
    })
    .filter((g) => g.idleDays >= s.neglectDays);
}

/** Average energy by weekday across the last N weeks. */
export async function energyPattern(today = todayStr(), weeks = 8) {
  const from = addDays(today, -7 * weeks);
  const rows = await prisma.energyCheckin.findMany({ where: { day: { gte: from, lte: today } } });
  const score: Record<string, number> = { low: 0, okay: 1, high: 2 };
  const byDow = Array.from({ length: 7 }, () => [] as number[]);
  for (const r of rows) byDow[weekday(r.day)].push(score[r.level]);
  return byDow.map((vals, dow) => ({
    dow,
    count: vals.length,
    avg: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null,
  }));
}
