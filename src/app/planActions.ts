"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireOwner } from "@/auth";
import { addDays, todayStr, weekday } from "@/lib/dates";
import { buildWeek, getSettings, planningPool } from "@/lib/planner";
import { itemPoints, sizePoints, type Size } from "@/lib/capacity";
import { byStartBy, startBy } from "@/lib/startBy";
import { autoPlace } from "@/lib/autoPlace";
import { promotedHorizon, type Horizon } from "@/lib/horizon";
import { createPiece, emptyUndo, restoreUndo, rootOf, storedPoints, type PlanUndo } from "@/lib/splitPieces";

/**
 * Places every item that needs a slot this week (overdue, due this week, or large and
 * due to start this week) onto the remaining days of the week. A large item whose day
 * is short of room is split over the next days with room. Items that don't fit stay in
 * Triage. Returns how many were placed and split, how many didn't fit, and what to undo.
 */
export async function autoPlaceWeek(monday: string): Promise<{ placed: number; split: number; leftOver: number; undo: PlanUndo }> {
  await requireOwner();
  const today = todayStr();
  const sunday = addDays(monday, 6);
  const [settings, days, pool] = await Promise.all([getSettings(), buildWeek(monday, today), planningPool(monday)]);
  const urgent = byStartBy(pool).filter((i) => (!!i.deadline && i.deadline <= sunday) || (startBy(i) ?? "9999") <= sunday);
  const open = days
    .filter((d) => d.day >= today)
    .map((d) => ({ day: d.day, remaining: d.capacity.budget - d.capacity.used, workDay: settings.workDays.includes(weekday(d.day)) }));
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
export async function rebalanceWeek(monday: string): Promise<{ changed: number; leftOver: number; undo: PlanUndo }> {
  await requireOwner();
  const today = todayStr();
  const [settings, days] = await Promise.all([getSettings(), buildWeek(monday, today)]);
  const open = days.filter((d) => d.day >= today);
  const items = open.flatMap((d) => d.items.filter((i) => i.status === "active" && !!i.deadline));
  const undo = emptyUndo();
  if (!items.length) return { changed: 0, leftOver: 0, undo };
  const pts = (i: (typeof items)[number]) => itemPoints(i, settings);
  const full = (i: (typeof items)[number]) => sizePoints(i.size as Size, settings);
  // One group per item: the item itself and/or its unfinished pieces, first row leading.
  const groups = new Map<string, typeof items>();
  for (const i of items) groups.set(rootOf(i), [...(groups.get(rootOf(i)) ?? []), i]);
  for (const [root, g] of groups) g.sort((a, b) => Number(b.id === root) - Number(a.id === root) || a.scheduledDay!.localeCompare(b.scheduledDay!));
  const leads = byStartBy([...groups.values()].map((g) => g[0]));
  const total = (lead: (typeof items)[number]) => groups.get(rootOf(lead))!.reduce((n, i) => n + pts(i), 0);
  const placeDays = open.map((d) => {
    const freed = items.filter((i) => i.scheduledDay === d.day).reduce((n, i) => n + pts(i), 0);
    return { day: d.day, remaining: d.capacity.budget - d.capacity.used + freed, workDay: settings.workDays.includes(weekday(d.day)) };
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

/** Undo an auto-place or rebalance. */
export async function restorePlan(undo: PlanUndo) {
  await requireOwner();
  await restoreUndo(undo, todayStr());
  revalidatePath("/", "layout");
}
