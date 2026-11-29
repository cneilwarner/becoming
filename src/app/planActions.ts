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
 * due to start this week) onto the remaining days of the week. Returns what moved so
 * the board can offer an undo.
 */
export async function autoPlaceWeek(monday: string): Promise<{ id: string; day: string }[]> {
  await requireOwner();
  const today = todayStr();
  const sunday = addDays(monday, 6);
  const [settings, days, pool] = await Promise.all([getSettings(), buildWeek(monday, today), planningPool(monday)]);
  const urgent = byStartBy(pool).filter((i) => (!!i.deadline && i.deadline <= sunday) || (startBy(i) ?? "9999") <= sunday);
  const open = days
    .filter((d) => d.day >= today)
    .map((d) => ({ day: d.day, remaining: d.capacity.budget - d.capacity.used, workDay: settings.workDays.includes(weekday(d.day)) }));
  const placed = autoPlace(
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
  return placed;
}

/** Undo an auto-place: send those items back to "To place". */
export async function unplaceItems(ids: string[]) {
  await requireOwner();
  await prisma.item.updateMany({ where: { id: { in: ids }, status: "active" }, data: { scheduledDay: null } });
  revalidatePath("/", "layout");
}
