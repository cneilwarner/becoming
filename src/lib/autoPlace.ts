/**
 * Spreads unplaced items across the days of a week. Pure, so it can be tested.
 *
 * Items are taken in priority order (most urgent to start first). Each goes to the
 * day with the most room left, among days before its due date (so there is a buffer
 * to finish; the due date itself is used only when no earlier day has room);
 * work items prefer work days. An overdue item goes to the earliest day with room.
 * A large item (one with a start-by date) goes to the earliest day with room on or
 * after its start-by date, so it gets started well ahead of the deadline.
 *
 * An item that fits on no allowed day is left out, so it stays visible in Triage
 * instead of quietly overloading a day.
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

export function autoPlace(items: PlaceItem[], days: PlaceDay[]): { placed: { id: string; day: string }[]; unplaced: string[] } {
  const room = new Map(days.map((d) => [d.day, d.remaining]));
  const placed: { id: string; day: string }[] = [];
  const unplaced: string[] = [];
  for (const it of items) {
    const overdue = !!it.deadline && !!days.length && it.deadline < days[0].day;
    const preferWork = (ds: PlaceDay[]) => (it.isWork && ds.some((d) => d.workDay) ? ds.filter((d) => d.workDay) : ds);
    const fitting = (ds: PlaceDay[]) => preferWork(ds).filter((d) => room.get(d.day)! >= it.points);
    let fits = fitting(days.filter((d) => !it.deadline || overdue || d.day < it.deadline));
    if (!fits.length && it.deadline && !overdue) fits = fitting(days.filter((d) => d.day <= it.deadline!));
    if (!fits.length) {
      unplaced.push(it.id);
      continue;
    }
    let pick: PlaceDay;
    if (overdue) pick = fits[0];
    else if (it.startBy) pick = fits.find((d) => d.day >= it.startBy!) ?? fits[0];
    else pick = fits.reduce((best, d) => (room.get(d.day)! > room.get(best.day)! ? d : best));
    room.set(pick.day, room.get(pick.day)! - it.points);
    placed.push({ id: it.id, day: pick.day });
  }
  return { placed, unplaced };
}
