"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireOwner } from "@/auth";
import { addDays, minutesOf, nowMinutes, todayStr, weekday } from "@/lib/dates";
import { freeMinutes } from "@/lib/planView";
import type { DayPlan } from "@/lib/planner";
import { buildWeek, getSettings, planningPool } from "@/lib/planner";
import { fullMinutes, itemPoints } from "@/lib/capacity";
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

/**
 * Places every item that needs a slot this week (overdue, due this week, or large and
 * due to start this week) onto the remaining days of the week. A large item whose day
 * is short of room is split over the next days with room. Items that don't fit stay in
 * Triage. Returns how many were placed and split, how many didn't fit, and what to undo.
 */
export async function autoPlaceWeek(monday: string, only?: Set<string>): Promise<{ placed: number; split: number; leftOver: number; undo: PlanUndo }> {
  await requireOwner();
  const today = todayStr();
  const sunday = addDays(monday, 6);
  const [settings, days, pool] = await Promise.all([getSettings(), buildWeek(monday, today), planningPool(monday)]);
  const urgent = byStartBy(pool).filter(
    (i) => (!only || only.has(i.id)) && (!i.weekOf || i.weekOf <= monday) && ((!!i.deadline && i.deadline <= sunday) || (startBy(i) ?? "9999") <= sunday),
  );
  const open = days
    .filter((d) => d.day >= today)
    .map((d) => ({ day: d.day, remaining: dayBudget(d, settings.hardStop) - d.capacity.used, workDay: settings.workDays.includes(weekday(d.day)) }));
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
 * Re-spreads the unfinished items already placed on the days left this week (today
 * onward), using the same rules as auto-place. The unfinished pieces of a split item
 * are treated as one item again, so they can come back together or split differently.
 * Items with no due date stay put, since a pinned undated item (like helping a friend
 * move) is usually tied to that day. Items that no longer fit go back to Triage, so an
 * overfull week is visible. Returns what changed so the board can undo it.
 */
async function respreadWeek(monday: string): Promise<{ changed: number; leftOver: number; undo: PlanUndo }> {
  await requireOwner();
  const today = todayStr();
  const [settings, days] = await Promise.all([getSettings(), buildWeek(monday, today)]);
  const open = days.filter((d) => d.day >= today);
  const items = open.flatMap((d) => d.items.filter((i) => i.status === "active" && !!i.deadline));
  const undo = emptyUndo();
  if (!items.length) return { changed: 0, leftOver: 0, undo };
  const pts = (i: (typeof items)[number]) => itemPoints(i, settings);
  const full = (i: (typeof items)[number]) => fullMinutes(i, settings);
  // One group per item: the item itself and/or its unfinished pieces, first row leading.
  const groups = new Map<string, typeof items>();
  for (const i of items) groups.set(rootOf(i), [...(groups.get(rootOf(i)) ?? []), i]);
  for (const [root, g] of groups) g.sort((a, b) => Number(b.id === root) - Number(a.id === root) || a.scheduledDay!.localeCompare(b.scheduledDay!));
  const leads = byStartBy([...groups.values()].map((g) => g[0]));
  const total = (lead: (typeof items)[number]) => groups.get(rootOf(lead))!.reduce((n, i) => n + pts(i), 0);
  const placeDays = open.map((d) => {
    const freed = items.filter((i) => i.scheduledDay === d.day).reduce((n, i) => n + pts(i), 0);
    return { day: d.day, remaining: dayBudget(d, settings.hardStop) - d.capacity.used + freed, workDay: settings.workDays.includes(weekday(d.day)) };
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
    ...unplaced.map((id) => ({ id, parts: [{ day: null as string | null, points: total(leads.find((l) => l.id === id)!) }] })),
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
      await prisma.item.update({ where: { id: row.id }, data: { scheduledDay: part.day, points } });
    }
    for (const part of t.parts.slice(g.length)) undo.created.push(await createPiece(g[0], part.day, part.points, today));
  }
  const changed = undo.rows.length + undo.created.length + undo.removed.length;
  if (changed) revalidatePath("/", "layout");
  return { changed, leftOver: unplaced.length, undo };
}

/**
 * Rebalance: re-spread what's already on the days left this week, then place what's
 * due this week but has no day yet. Today only counts the time it has left.
 */
export async function rebalanceWeek(monday: string): Promise<{ changed: number; leftOver: number; undo: PlanUndo }> {
  const spread = await respreadWeek(monday);
  const placed = await autoPlaceWeek(monday);
  // Undo replays rows in order, so the second step's rows go first and the originals win.
  const undo: PlanUndo = {
    rows: [...placed.undo.rows, ...spread.undo.rows],
    created: [...spread.undo.created, ...placed.undo.created],
    removed: [...spread.undo.removed, ...placed.undo.removed],
  };
  return { changed: spread.changed + placed.placed, leftOver: placed.leftOver, undo };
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
