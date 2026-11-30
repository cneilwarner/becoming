import "server-only";
import type { Item } from "@prisma/client";
import { prisma } from "./db";
import { promotedHorizon, type Horizon } from "./horizon";

/**
 * A large item that doesn't fit on one day is split into pieces: the item itself keeps
 * the first day and its share of the points, and each further day gets a piece (an Item
 * row with partOf set to the original and its own points). Each piece is ticked off and
 * rolls over on its own, like any other item.
 */

/** What an auto-place or rebalance changed, so the board can undo it. */
export interface PlanUndo {
  /** Rows that stayed, with the day and points they had before. */
  rows: { id: string; day: string | null; points: number | null }[];
  /** Pieces it created. */
  created: string[];
  /** Pieces it folded back into another row. */
  removed: { id: string; day: string | null; points: number | null; partOf: string }[];
}

export const emptyUndo = (): PlanUndo => ({ rows: [], created: [], removed: [] });

/** The id of the item a row belongs to: itself, or the item it was split from. */
export const rootOf = (i: { id: string; partOf: string | null }) => i.partOf ?? i.id;

/** Points to store on a row: none when it carries the whole item, so it reads from its size again. */
export function storedPoints(row: { id: string; partOf: string | null }, points: number, fullPoints: number) {
  return !row.partOf && points === fullPoints ? null : points;
}

/** Create a piece of `source` on a day. Returns its id. */
export async function createPiece(source: Item, day: string | null, points: number, today: string, id?: string) {
  const piece = await prisma.item.create({
    data: {
      ...(id ? { id } : {}),
      title: source.title,
      notes: source.notes,
      areaId: source.areaId,
      deadline: source.deadline,
      size: source.size,
      minutes: source.minutes,
      horizon: day ? promotedHorizon(source.horizon as Horizon, day, today) : source.horizon,
      goalId: source.goalId,
      status: "active",
      source: "split",
      scheduledDay: day,
      points,
      partOf: rootOf(source),
    },
  });
  return piece.id;
}

/** Put things back the way they were before an auto-place or rebalance. */
export async function restoreUndo(u: PlanUndo, today: string) {
  if (u.created.length) await prisma.item.deleteMany({ where: { id: { in: u.created } } });
  for (const r of u.removed) {
    const source = await prisma.item.findUnique({ where: { id: r.partOf } });
    if (source) await createPiece(source, r.day, r.points ?? 0, today, r.id);
  }
  for (const r of u.rows) {
    await prisma.item.updateMany({ where: { id: r.id, status: "active" }, data: { scheduledDay: r.day, points: r.points } });
  }
}

/**
 * When two unfinished pieces of one item end up on the same day (say, one rolled over
 * onto the next), fold them into one card with their points added up.
 */
export async function mergePiecesOnDay(day: string, fullPoints: (i: Item) => number) {
  const rows = await prisma.item.findMany({ where: { status: "active", scheduledDay: day }, orderBy: { createdAt: "asc" } });
  const groups = new Map<string, Item[]>();
  for (const r of rows) groups.set(rootOf(r), [...(groups.get(rootOf(r)) ?? []), r]);
  for (const [root, g] of groups) {
    if (g.length < 2) continue;
    const keep = g.find((r) => r.id === root) ?? g[0];
    const total = g.reduce((n, r) => n + (r.points ?? fullPoints(r)), 0);
    const rolledFrom = g.map((r) => r.rolledFrom).filter((d): d is string => !!d).sort()[0] ?? null;
    await prisma.item.update({ where: { id: keep.id }, data: { points: storedPoints(keep, total, fullPoints(keep)), rolledFrom } });
    await prisma.item.deleteMany({ where: { id: { in: g.filter((r) => r !== keep).map((r) => r.id) } } });
  }
}

/** One row per to-do: the pieces of a split item collapse into the first one listed. */
export function onePerItem<T extends { id: string; partOf: string | null }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((i) => {
    const root = i.partOf ?? i.id;
    if (seen.has(root)) return false;
    seen.add(root);
    return true;
  });
}
