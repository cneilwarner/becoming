import { daysBetween } from "./dates";

export type Horizon = "week" | "month" | "quarter" | "later";
export const HORIZONS: Horizon[] = ["week", "month", "quarter", "later"];
export const HORIZON_LABEL: Record<Horizon, string> = {
  week: "This week",
  month: "This month",
  quarter: "This quarter",
  later: "Later",
};

const RANK: Record<Horizon, number> = { week: 0, month: 1, quarter: 2, later: 3 };

/** Horizon implied by a deadline. GUESS: 7 / 31 / 92 day windows. */
export function horizonForDeadline(deadline: string, today: string): Horizon {
  const days = daysBetween(today, deadline);
  if (days <= 7) return "week";
  if (days <= 31) return "month";
  if (days <= 92) return "quarter";
  return "later";
}

/**
 * Auto-promotion: an item only ever moves closer as its deadline approaches.
 * A user who pulls something into "This week" early keeps it there.
 */
export function promotedHorizon(current: Horizon, deadline: string | null, today: string): Horizon {
  if (!deadline) return current;
  const implied = horizonForDeadline(deadline, today);
  return RANK[implied] < RANK[current] ? implied : current;
}
