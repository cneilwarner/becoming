"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireOwner } from "@/auth";

/** Mark a paper read or unread. If it's a reading task's paper, the task follows. */
export async function setReadingRead(id: string, read: boolean) {
  await requireOwner();
  const r = await prisma.reading.update({ where: { id }, data: { readAt: read ? new Date() : null } });
  if (r.itemId) {
    await prisma.item.update({
      where: { id: r.itemId },
      data: { status: read ? "done" : "active", completedAt: read ? new Date() : null },
    });
  }
  revalidatePath("/", "layout");
}

/** Take the star off a paper that isn't worth a deep read. Later imports leave it off. */
export async function removeReadingStar(id: string) {
  await requireOwner();
  await prisma.reading.update({ where: { id }, data: { starTheme: null, starReason: null, starRemoved: true } });
  revalidatePath("/", "layout");
}
