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
 * A large item is split when its day is short of room: what fits goes on that day and
 * the rest on the next days with room (still before its due date, and from its start-by
 * date when the days from then on have enough room in total).
 *
 * An item that can't fit even split is left out, so it stays visible in Triage
 * instead of quietly overloading a day.
 */
export interface PlaceItem {
  id: string;
  points: number;
  deadline: string | null;
  isWork: boolean;
  /** Set for large items: the day they should be started by. */
  startBy?: string | null;
  /** May be split across days when no single day has room (large items). */
  splittable?: boolean;
}

export interface PlaceDay {
  day: string;
  remaining: number;
  workDay: boolean;
  /** Extra room only work items can use: what's left of the day's work block. */
  workRoom?: number;
}

export interface Placement {
  id: string;
  /** The (first) day it goes on. */
  day: string;
  /** Set when the item was split: each day and the points it gets there, in day order. */
  parts?: { day: string; points: number }[];
}

/**
 * Places items so the week comes out level: first with each day's room trimmed to the
 * same share of what the week needs, so no day fills up while another sits empty; then
 * anything left over gets the room that's really there.
 */
export function autoPlace(items: PlaceItem[], days: PlaceDay[]): { placed: Placement[]; unplaced: string[] } {
  const need = items.reduce((n, i) => n + i.points, 0);
  const free = days.reduce((n, d) => n + Math.max(0, d.remaining), 0);
  if (!free || need >= free) {
    const r = placeOnce(items, days);
    return { placed: r.placed, unplaced: r.unplaced };
  }
  const share = Math.min(1, (need / free) * 1.25);
  // In the level pass, an item only splits when it would anyway (started early or overdue);
  // otherwise it waits for the second pass and goes on one day whole.
  const overdue = (i: PlaceItem) => !!i.deadline && !!days.length && i.deadline < days[0].day;
  const firstItems = items.map((i) => (i.splittable && !i.startBy && !overdue(i) ? { ...i, splittable: false } : i));
  const capped = days.map((d) => ({ ...d, remaining: Math.floor(Math.max(0, d.remaining) * share) }));
  const first = placeOnce(firstItems, capped);
  if (!first.unplaced.length) return { placed: first.placed, unplaced: first.unplaced };
  // Second pass: the real room, less what the first pass took.
  const second = placeOnce(
    items.filter((i) => first.unplaced.includes(i.id)),
    days.map((d, n) => ({ ...d, remaining: d.remaining - (capped[n].remaining - first.room.get(d.day)!), workRoom: first.workRoom.get(d.day) })),
  );
  return { placed: [...first.placed, ...second.placed], unplaced: second.unplaced };
}

function placeOnce(items: PlaceItem[], days: PlaceDay[]) {
  const room = new Map(days.map((d) => [d.day, d.remaining]));
  const workRoom = new Map(days.map((d) => [d.day, d.workRoom ?? 0]));
  const placed: Placement[] = [];
  const unplaced: string[] = [];
  for (const it of items) {
    const overdue = !!it.deadline && !!days.length && it.deadline < days[0].day;
    const avail = (d: PlaceDay) => room.get(d.day)! + (it.isWork ? workRoom.get(d.day)! : 0);
    // Work items prefer work days, but take another day rather than none.
    const preferWork = (ds: PlaceDay[]) => (it.isWork && ds.some((d) => d.workDay) ? ds.filter((d) => d.workDay) : ds);
    const fitting = (ds: PlaceDay[]) => {
      const best = preferWork(ds).filter((d) => avail(d) >= it.points);
      return best.length ? best : ds.filter((d) => avail(d) >= it.points);
    };
    // A large item starts on the first day with room and, if that day is short, carries on
    // to the next days with room, rather than skipping ahead to a later day that fits it whole.
    if (it.splittable && (overdue || it.startBy)) {
      const parts = split(it, overdue, preferWork, avail);
      if (parts) place(it, parts);
      else unplaced.push(it.id);
      continue;
    }
    let fits = fitting(days.filter((d) => !it.deadline || overdue || d.day < it.deadline));
    if (!fits.length && it.deadline && !overdue) fits = fitting(days.filter((d) => d.day <= it.deadline!));
    if (!fits.length) {
      const parts = it.splittable ? split(it, overdue, preferWork, avail) : null;
      if (parts) {
        place(it, parts);
        continue;
      }
      unplaced.push(it.id);
      continue;
    }
    let pick: PlaceDay;
    if (overdue) pick = fits[0];
    else if (it.startBy) pick = fits.find((d) => d.day >= it.startBy!) ?? fits[0];
    else pick = fits.reduce((best, d) => (avail(d) > avail(best) ? d : best));
    take(it, pick.day, it.points);
    placed.push({ id: it.id, day: pick.day });
  }
  return { placed, unplaced, room, workRoom };

  /** Use a day's room; work items use the work block first. */
  function take(it: PlaceItem, day: string, points: number) {
    const fromWork = it.isWork ? Math.min(points, workRoom.get(day)!) : 0;
    workRoom.set(day, workRoom.get(day)! - fromWork);
    room.set(day, room.get(day)! - (points - fromWork));
  }

  function place(it: PlaceItem, parts: { day: string; points: number }[]) {
    for (const p of parts) take(it, p.day, p.points);
    placed.push(parts.length > 1 ? { id: it.id, day: parts[0].day, parts } : { id: it.id, day: parts[0].day });
  }

  /** Spread an item over days with room, earliest first, or null if there isn't enough room. */
  function split(it: PlaceItem, overdue: boolean, preferWork: (ds: PlaceDay[]) => PlaceDay[], avail: (d: PlaceDay) => number) {
    const windows = !it.deadline || overdue ? [days] : [days.filter((d) => d.day < it.deadline!), days.filter((d) => d.day <= it.deadline!)];
    for (const w of windows) {
      const open = preferWork(w).filter((d) => avail(d) > 0);
      const total = (ds: PlaceDay[]) => ds.reduce((n, d) => n + avail(d), 0);
      const fromStart = it.startBy && !overdue ? open.filter((d) => d.day >= it.startBy!) : open;
      const use = total(fromStart) >= it.points ? fromStart : total(open) >= it.points ? open : null;
      if (!use) continue;
      const parts: { day: string; points: number }[] = [];
      let left = it.points;
      for (const d of use) {
        if (!left) break;
        const got = Math.min(left, avail(d));
        parts.push({ day: d.day, points: got });
        left -= got;
      }
      return parts;
    }
    return null;
  }
}
