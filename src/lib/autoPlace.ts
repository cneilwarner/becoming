/**
 * Spreads unplaced items across the days of a week. Pure, so it can be tested.
 *
 * Items are taken in priority order (most urgent to start first). Each goes to the
 * day with the most room left, among days before its due date (so there is a buffer
 * to finish; the due date itself is used only when no earlier day is left);
 * work items prefer work days. An overdue item goes to the earliest day with room.
 * A large item (one with a start-by date) goes to the earliest day with room on or
 * after its start-by date, so it gets started well ahead of the deadline.
 * If nothing has room, it still goes to the least full allowed day, so every item
 * gets a day and the board's "Too full" note shows where to rebalance.
 */
export interface PlaceItem {
  id: string;
  points: number;
  deadline: string | null;
  isWork: boolean;
  /** Set for large items: the day they should be started by. */
  startBy?: string | null;
}

export interface PlaceDay {
  day: string;
  remaining: number;
  workDay: boolean;
}

export function autoPlace(items: PlaceItem[], days: PlaceDay[]): { id: string; day: string }[] {
  if (!days.length) return [];
  const room = new Map(days.map((d) => [d.day, d.remaining]));
  const out: { id: string; day: string }[] = [];
  for (const it of items) {
    const overdue = !!it.deadline && it.deadline < days[0].day;
    let allowed = days.filter((d) => !it.deadline || overdue || d.day < it.deadline);
    if (!allowed.length) allowed = days.filter((d) => d.day <= it.deadline!);
    if (!allowed.length) allowed = days;
    if (it.isWork && allowed.some((d) => d.workDay)) allowed = allowed.filter((d) => d.workDay);
    const fits = allowed.filter((d) => room.get(d.day)! >= it.points);
    let pick: PlaceDay;
    if (overdue && fits.length) pick = fits[0];
    else if (it.startBy && fits.length) pick = fits.find((d) => d.day >= it.startBy!) ?? fits[0];
    else {
      const pool = fits.length ? fits : allowed;
      pick = pool.reduce((best, d) => (room.get(d.day)! > room.get(best.day)! ? d : best));
    }
    room.set(pick.day, room.get(pick.day)! - it.points);
    out.push({ id: it.id, day: pick.day });
  }
  return out;
}
