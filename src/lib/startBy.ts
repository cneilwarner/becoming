import { addDays } from "./dates";

/** How many days before the deadline an item of each size should be started. */
export const LEAD_DAYS: Record<string, number> = { L: 14, M: 5, S: 2, XS: 1 };

/**
 * The day work should start so a deadline is met comfortably, or null with no deadline.
 * An item given its own start day (like catch-up readings) starts then instead.
 */
export function startBy(item: { size: string; deadline: string | null; startOn?: string | null }): string | null {
  if (item.startOn) return item.startOn;
  return item.deadline ? addDays(item.deadline, -(LEAD_DAYS[item.size] ?? LEAD_DAYS.M)) : null;
}

/** Start-by date for items that should start early: large items, and items given a start day. */
export function earlyStart(item: { size: string; deadline: string | null; startOn?: string | null }): string | null {
  return item.size === "L" || item.startOn ? startBy(item) : null;
}

/**
 * Order for the "To place" list: whatever has to be started soonest comes first, so a
 * large item due in two weeks sits above a small one due in three days. Ties go to the
 * bigger item; items without a deadline go last, large ones first.
 */
export function byStartBy<T extends { size: string; deadline: string | null; startOn?: string | null }>(items: T[]): T[] {
  const rank: Record<string, number> = { L: 0, M: 1, S: 2, XS: 3 };
  return [...items].sort((a, b) => {
    const sa = startBy(a);
    const sb = startBy(b);
    if (sa !== sb) return sa === null ? 1 : sb === null ? -1 : sa.localeCompare(sb);
    return (rank[a.size] ?? 1) - (rank[b.size] ?? 1);
  });
}
