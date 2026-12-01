"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireOwner } from "@/auth";
import { addDays, minutesOf, nowMinutes, todayStr, weekday } from "@/lib/dates";
import { freeMinutes } from "@/lib/planView";
import type { DayPlan } from "@/lib/planner";
import { buildWeek, getSettings, planningPool } from "@/lib/planner";
import { fullMinutes, itemPoints, roomAfter } from "@/lib/capacity";
import { byStartBy, startBy } from "@/lib/startBy";
import { autoPlace } from "@/lib/autoPlace";
import { promotedHorizon, type Horizon } from "@/lib/horizon";
import { areaGoalIds } from "@/lib/areaGoals";
import { createPiece, emptyUndo, restoreUndo, rootOf, storedPoints, type PlanUndo } from "@/lib/splitPieces";

/**
 * Minutes a day can hold. Today only gets what's left of it: the time from now to the
 * hard stop, minus meetings still ahead, so nothing is planned into hours already gone.
 */
function dayBudget(d: DayPlan, hardStop: string): number {
  if (!d.isToday) return d.capacity.budget;
  const now = nowMinutes();
  const ahead = d.events.filter((e) => !e.allDay).map((e) => ({ start: minutesOf(e.start), end: minutesOf(e.end) }));
  return Math.min(d.capacity.budget, freeMinutes(now, minutesOf(hardStop), ahead) ?? 0);
}

/** Not on a day yet but needs one this week: overdue, due this week, or large and due to start. */
function needsDay(i: { deadline: string | null; size: string; weekOf: string | null }, monday: string) {
  const sunday = addDays(monday, 6);
  return (!i.weekOf || i.weekOf <= monday) && ((!!i.deadline && i.deadline <= sunday) || (startBy(i) ?? "9999") <= sunday);
}

/** Earliest due first (so what's due soonest always gets room), bigger first on ties. */
function byDeadline<T extends { size: string; deadline: string | null }>(items: T[]): T[] {
  const rank: Record<string, number> = { L: 0, M: 1, S: 2, XS: 3 };
  return [...items].sort((a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999") || (rank[a.size] ?? 1) - (rank[b.size] ?? 1));
}

/**
 * A day as auto-place sees it: room for any to-do, plus room only work to-dos can use
 * (what's left of the 8-hour work block), after lifting some of its to-dos off.
 * Today is held to the time it has left.
 */
function openDay(d: DayPlan, settings: { hardStop: string; workDays: number[] }, liftedWork = 0, liftedOther = 0) {
  let { remaining, workRoom } = roomAfter(d.capacity, liftedWork, liftedOther);
  if (d.isToday) {
    const booked = Math.max(0, d.capacity.workUsed - liftedWork) + Math.max(0, d.capacity.otherUsed - liftedOther);
    const room = Math.max(0, dayBudget(d, settings.hardStop) - booked);
    remaining = Math.min(remaining, room);
    workRoom = Math.max(0, Math.min(workRoom, room - Math.max(0, remaining)));
  }
  return { day: d.day, remaining, workRoom, workDay: settings.workDays.includes(weekday(d.day)) };
}

/**
 * Places every item that needs a slot this week (overdue, due this week, or large and
 * due to start this week) onto the remaining days of the week. A large item whose day
 * is short of room is split over the next days with room. Items that don't fit stay in
 * Triage. Returns how many were placed and split, how many didn't fit, and what to undo.
 */
export async function autoPlaceWeek(monday: string, only?: Set<string>): Promise<{ placed: number; split: number; leftOver: number; undo: PlanUndo }> {
  await requireOwner();
  const today = todayStr();
  const [settings, days, pool] = await Promise.all([getSettings(), buildWeek(monday, today), planningPool(monday)]);
  const urgent = byStartBy(pool).filter((i) => (!only || only.has(i.id)) && needsDay(i, monday));
  const open = days
    .filter((d) => d.day >= today)
    .map((d) => openDay(d, settings));
  const { placed, unplaced } = autoPlace(
    urgent.map((i) => ({
      id: i.id,
      points: itemPoints(i, settings),
      deadline: i.deadline,
      isWork: i.area.isWork,
      startBy: i.size === "L" ? startBy(i) : null,
      splittable: i.size === "L",
    })),
    open,
  );
  const undo = emptyUndo();
  for (const p of placed) {
    const it = urgent.find((i) => i.id === p.id)!;
    undo.rows.push({ id: it.id, day: it.scheduledDay, points: it.points });
    const first = p.parts?.[0];
    await prisma.item.update({
      where: { id: p.id },
      data: {
        scheduledDay: p.day,
        rolledFrom: null,
        horizon: promotedHorizon(it.horizon as Horizon, p.day, today),
        ...(first ? { points: first.points } : {}),
      },
    });
    for (const part of p.parts?.slice(1) ?? []) undo.created.push(await createPiece(it, part.day, part.points, today));
  }
  if (placed.length) revalidatePath("/", "layout");
  return { placed: placed.length, split: placed.filter((p) => p.parts).length, leftOver: unplaced.length, undo };
}

/**
 * Rebalance: re-spreads the unfinished items already placed on the days left this week
 * (today onward), together with what has no day yet but needs one this week, using the
 * same rules as auto-place. Everything is placed in one go, earliest due first, so the
 * week comes out level and nothing due soon gets crowded out. Today only counts the
 * time it has left. The unfinished pieces of a split item
 * are treated as one item again, so they can come back together or split differently.
 * Items with no due date stay put, since a pinned undated item (like helping a friend
 * move) is usually tied to that day. Items that no longer fit go back to No day yet, so
 * an overfull week is visible. Returns what changed so the board can undo it.
 */
export async function rebalanceWeek(monday: string): Promise<{ changed: number; leftOver: number; undo: PlanUndo }> {
  await requireOwner();
  const today = todayStr();
  const [settings, days, pool] = await Promise.all([getSettings(), buildWeek(monday, today), planningPool(monday)]);
  const open = days.filter((d) => d.day >= today);
  const placedRows = open.flatMap((d) => d.items.filter((i) => i.status === "active" && !!i.deadline));
  const taken = new Set(placedRows.map((i) => i.id));
  // Items with no day yet that need one this week join in, so everything is placed together.
  const extras: typeof placedRows = pool.filter((i) => !taken.has(i.id) && needsDay(i, monday));
  const extraIds = new Set(extras.map((i) => i.id));
  const items = [...placedRows, ...extras];
  const undo = emptyUndo();
  if (!items.length) return { changed: 0, leftOver: 0, undo };
  const pts = (i: (typeof items)[number]) => itemPoints(i, settings);
  const full = (i: (typeof items)[number]) => fullMinutes(i, settings);
  // One group per item: the item itself and/or its unfinished pieces, first row leading.
  const groups = new Map<string, typeof items>();
  for (const i of items) groups.set(rootOf(i), [...(groups.get(rootOf(i)) ?? []), i]);
  for (const [root, g] of groups) g.sort((a, b) => Number(b.id === root) - Number(a.id === root) || a.scheduledDay!.localeCompare(b.scheduledDay!));
  const leads = byDeadline([...groups.values()].map((g) => g[0]));
  const total = (lead: (typeof items)[number]) => groups.get(rootOf(lead))!.reduce((n, i) => n + pts(i), 0);
  const placeDays = open.map((d) => {
    const lifted = placedRows.filter((i) => i.scheduledDay === d.day);
    const sum = (xs: typeof items) => xs.reduce((n, i) => n + pts(i), 0);
    return openDay(d, settings, sum(lifted.filter((i) => i.area.isWork)), sum(lifted.filter((i) => !i.area.isWork)));
  });
  const { placed, unplaced } = autoPlace(
    leads.map((i) => ({
      id: i.id,
      points: total(i),
      deadline: i.deadline,
      isWork: i.area.isWork,
      startBy: i.size === "L" ? startBy(i) : null,
      splittable: i.size === "L",
    })),
    placeDays,
  );
  const targets = [
    ...placed.map((p) => ({ id: p.id, parts: p.parts ?? [{ day: p.day as string | null, points: total(leads.find((l) => l.id === p.id)!) }] })),
    // What no longer fits goes back to No day yet; items that had no day stay where they were.
    ...unplaced.filter((id) => !extraIds.has(id)).map((id) => ({ id, parts: [{ day: null as string | null, points: total(leads.find((l) => l.id === id)!) }] })),
  ];
  for (const t of targets) {
    const g = groups.get(rootOf(leads.find((l) => l.id === t.id)!))!;
    for (const [n, row] of g.entries()) {
      const part = t.parts[n];
      if (!part) {
        // More pieces than needed now: fold this one away.
        undo.removed.push({ id: row.id, day: row.scheduledDay, points: row.points, partOf: rootOf(row) });
        await prisma.item.delete({ where: { id: row.id } });
        continue;
      }
      const points = storedPoints(row, part.points, full(row));
      if (row.scheduledDay === part.day && row.points === points) continue;
      undo.rows.push({ id: row.id, day: row.scheduledDay, points: row.points });
      const fresh = extraIds.has(row.id) && part.day ? { rolledFrom: null, horizon: promotedHorizon(row.horizon as Horizon, part.day, today) } : {};
      await prisma.item.update({ where: { id: row.id }, data: { scheduledDay: part.day, points, ...fresh } });
    }
    for (const part of t.parts.slice(g.length)) undo.created.push(await createPiece(g[0], part.day, part.points, today));
  }
  const changed = undo.rows.length + undo.created.length + undo.removed.length;
  if (changed) revalidatePath("/", "layout");
  return { changed, leftOver: unplaced.length, undo };
}

/** Undo an auto-place or rebalance. */
export async function restorePlan(undo: PlanUndo) {
  await requireOwner();
  await restoreUndo(undo, todayStr());
  revalidatePath("/", "layout");
}

export type PlanTarget = { day: string } | { week: string } | { noDate: true };

/**
 * Drop a to-do somewhere on the Plan page: onto a day, into a week (no day yet), or
 * into No date. A triage item dropped anywhere is kept (and gets its area's goal).
 */
export async function planItem(id: string, target: PlanTarget) {
  await requireOwner();
  const today = todayStr();
  const item = await prisma.item.findUniqueOrThrow({ where: { id } });
  const keep = item.status === "inbox" ? { status: "active", goalId: item.goalId ?? (await areaGoal(item.areaId)) } : {};
  if ("day" in target) {
    await prisma.item.update({
      where: { id },
      data: { ...keep, scheduledDay: target.day, weekOf: null, rolledFrom: null, horizon: promotedHorizon(item.horizon as Horizon, target.day, today) },
    });
  } else if ("week" in target) {
    await prisma.item.update({
      where: { id },
      data: { ...keep, scheduledDay: null, weekOf: target.week, horizon: promotedHorizon(item.horizon as Horizon, addDays(target.week, 6), today) },
    });
  } else {
    await prisma.item.update({ where: { id }, data: { ...keep, scheduledDay: null, weekOf: null } });
  }
  revalidatePath("/", "layout");
}

async function areaGoal(areaId: string): Promise<string | null> {
  const [areas, goals] = await Promise.all([prisma.area.findMany(), prisma.goal.findMany({ select: { id: true, short: true } })]);
  return areaGoalIds(areas, goals)[areaId] ?? null;
}

/**
 * Keep everything in Triage and place it by due date: what's due (or due to start)
 * this week goes onto a day with room, the rest waits in its week or in No date.
 */
export async function placeAllTriage(weekSun: string): Promise<{ kept: number; placed: number; leftOver: number; undo: PlanUndo }> {
  await requireOwner();
  const inbox = await prisma.item.findMany({ where: { status: "inbox" }, select: { id: true, areaId: true, goalId: true } });
  for (const i of inbox) {
    await prisma.item.update({ where: { id: i.id }, data: { status: "active", goalId: i.goalId ?? (await areaGoal(i.areaId)) } });
  }
  const res = await autoPlaceWeek(weekSun, new Set(inbox.map((i) => i.id)));
  revalidatePath("/", "layout");
  return { kept: inbox.length, placed: res.placed, leftOver: res.leftOver, undo: res.undo };
}

export type RemovedRows = { id: string; status: string }[];

/**
 * The × on a to-do in This week: drop the whole to-do, with every unfinished piece of
 * it on other days. Returns what it changed so the board can undo it.
 */
export async function removeFromWeek(id: string): Promise<RemovedRows> {
  await requireOwner();
  const row = await prisma.item.findUniqueOrThrow({ where: { id }, select: { id: true, partOf: true } });
  const root = rootOf(row);
  const rows = await prisma.item.findMany({
    where: { OR: [{ id }, { id: root, status: { in: ["active", "inbox"] } }, { partOf: root, status: { in: ["active", "inbox"] } }] },
    select: { id: true, status: true },
  });
  await prisma.item.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { status: "dismissed" } });
  revalidatePath("/", "layout");
  return rows;
}

/** Undo removeFromWeek. */
export async function restoreRemoved(rows: RemovedRows) {
  await requireOwner();
  for (const r of rows) await prisma.item.update({ where: { id: r.id }, data: { status: r.status } });
  revalidatePath("/", "layout");
}
