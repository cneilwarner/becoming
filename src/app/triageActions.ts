"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireOwner } from "@/auth";
import { areaGoalIds } from "@/lib/areaGoals";

/** Keep every inbox item in one area, giving it the area's goal where there is one. */
export async function keepAllInArea(areaId: string) {
  await requireOwner();
  const [areas, goals] = await Promise.all([prisma.area.findMany(), prisma.goal.findMany({ select: { id: true, short: true } })]);
  const goalId = areaGoalIds(areas, goals)[areaId];
  if (goalId) await prisma.item.updateMany({ where: { status: "inbox", areaId, goalId: null }, data: { goalId } });
  await prisma.item.updateMany({ where: { status: "inbox", areaId }, data: { status: "active" } });
  revalidatePath("/", "layout");
}

/** Drop every inbox item in one area (e.g. a bad import). */
export async function dropAllInArea(areaId: string) {
  await requireOwner();
  await prisma.item.updateMany({ where: { status: "inbox", areaId }, data: { status: "dismissed" } });
  revalidatePath("/", "layout");
}
