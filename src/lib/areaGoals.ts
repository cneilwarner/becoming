// Some areas always serve one goal, so items in them get that goal automatically.
// Keyed by area slug -> goal short tag (the tag used in quick-add).
export const GOAL_FOR_AREA: Record<string, string> = {
  "origin-social": "pmf", // Origin Social reaches product-market fit
  columbia: "grad", // PhD / research lab in human-AI interaction
};

/** areaId -> goalId for the areas above, given the rows from the database. */
export function areaGoalIds(areas: { id: string; slug: string }[], goals: { id: string; short: string }[]): Record<string, string> {
  const byShort = new Map(goals.map((g) => [g.short, g.id]));
  const out: Record<string, string> = {};
  for (const a of areas) {
    const g = byShort.get(GOAL_FOR_AREA[a.slug] ?? "");
    if (g) out[a.id] = g;
  }
  return out;
}
