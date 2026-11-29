"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireOwner } from "@/auth";
import { addDays, todayStr, weekday } from "@/lib/dates";
import { buildWeek, getSettings, planningPool } from "@/lib/planner";
import { sizePoints, type Size } from "@/lib/capacity";
import { byStartBy, startBy } from "@/lib/startBy";
import { autoPlace } from "@/lib/autoPlace";
import { promotedHorizon, type Horizon } from "@/lib/horizon";

/**
 * Places every item that needs a slot this week (overdue, due this week, or large and
 * due to start this week) onto the remaining days of the week. Items that don't fit
 * stay in Triage. Returns what was placed (so the board can undo it) and how many
 * didn't fit.
 */
export async function autoPlaceWeek(monday: string): Promise<{ placed: string[]; leftOver: number }> {
  await requireOwner();
  const today = todayStr();
  const sunday = addDays(monday, 6);
  const [settings, days, pool] = await Promise.all([getSettings(), buildWeek(monday, today), planningPool(monday)]);
  const urgent = byStartBy(pool).filter((i) => (!!i.deadline && i.deadline <= sunday) || (startBy(i) ?? "9999") <= sunday);
  const open = days
    .filter((d) => d.day >= today)
    .map((d) => ({ day: d.day, remaining: d.capacity.budget - d.capacity.used, workDay: settings.workDays.includes(weekday(d.day)) }));
  const { placed, unplaced } = autoPlace(
    urgent.map((i) => ({ id: i.id, points: sizePoints(i.size as Size, settings), deadline: i.deadline, isWork: i.area.isWork, startBy: i.size === "L" ? startBy(i) : null })),
    open,
  );
  for (const p of placed) {
    const it = urgent.find((i) => i.id === p.id)!;
    await prisma.item.update({
      where: { id: p.id },
      data: { scheduledDay: p.day, rolledFrom: null, horizon: promotedHorizon(it.horizon as Horizon, p.day, today) },
    });
  }
  if (placed.length) revalidatePath("/", "layout");
  return { placed: placed.map((p) => p.id), leftOver: unplaced.length };
}

/**
 * Re-spreads the unfinished items already placed on the days left this week (today
 * onward), using the same rules as auto-place. Items with no due date stay put, since
 * a pinned undated item (like helping a friend move) is usually tied to that day.
 * Items that no longer fit go back to Triage, so an overfull week is visible.
 * Returns each changed item's previous day so the board can undo it.
 */
export async function rebalanceWeek(monday: string): Promise<{ moves: { id: string; from: string }[]; leftOver: number }> {
  await requireOwner();
  const today = todayStr();
  const [settings, days] = await Promise.all([getSettings(), buildWeek(monday, today)]);
  const open = days.filter((d) => d.day >= today);
  const items = byStartBy(open.flatMap((d) => d.items.filter((i) => i.status === "active" && !!i.deadline)));
  if (!items.length) return { moves: [], leftOver: 0 };
  const pts = (i: (typeof items)[number]) => sizePoints(i.size as Size, settings);
  const placeDays = open.map((d) => {
    const freed = items.filter((i) => i.scheduledDay === d.day).reduce((n, i) => n + pts(i), 0);
    return { day: d.day, remaining: d.capacity.budget - d.capacity.used + freed, workDay: settings.workDays.includes(weekday(d.day)) };
  });
  const { placed, unplaced } = autoPlace(
    items.map((i) => ({ id: i.id, points: pts(i), deadline: i.deadline, isWork: i.area.isWork, startBy: i.size === "L" ? startBy(i) : null })),
    placeDays,
  );
  const moves: { id: string; from: string }[] = [];
  const targets = [...placed, ...unplaced.map((id) => ({ id, day: null }))];
  for (const p of targets) {
    const it = items.find((i) => i.id === p.id)!;
    if (it.scheduledDay === p.day) continue;
    await prisma.item.update({ where: { id: p.id }, data: { scheduledDay: p.day } });
    moves.push({ id: p.id, from: it.scheduledDay! });
  }
  if (moves.length) revalidatePath("/", "layout");
  return { moves, leftOver: unplaced.length };
}

/** Undo a rebalance: put each item back on the day it was on. */
export async function restoreDays(moves: { id: string; from: string }[]) {
  await requireOwner();
  for (const m of moves) await prisma.item.updateMany({ where: { id: m.id, status: "active" }, data: { scheduledDay: m.from } });
  revalidatePath("/", "layout");
}

/** Undo an auto-place: send those items back to "To place". */
export async function unplaceItems(ids: string[]) {
  await requireOwner();
  await prisma.item.updateMany({ where: { id: { in: ids }, status: "active" }, data: { scheduledDay: null } });
  revalidatePath("/", "layout");
}
