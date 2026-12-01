// Pure capacity maths, shared by the planner screens and the tests.

export type Size = "XS" | "S" | "M" | "L";
export const SIZES: Size[] = ["XS", "S", "M", "L"];
export type Energy = "low" | "okay" | "high";

/** All amounts are minutes. A day's room is its waking hours, less its meetings. */
export interface CapacitySettings {
  minutesXS: number;
  minutesS: number;
  minutesM: number;
  minutesL: number;
  wakingHours: number;
  heavyMeetingHours: number;
  lowEnergyFactor: number;
  /** Hours of day-job work a work day always holds, planned or not. */
  workHours?: number;
}

export interface DayItem {
  id: string;
  title: string;
  size: Size;
  /** The user's own estimate in minutes (large items). */
  minutes?: number | null;
  /** Set on a piece of a split item: its own minutes. */
  points?: number | null;
  isWork: boolean;
  deadline: string | null;
}

export interface DayCapacityInput {
  weekday: number; // 0 = Sunday
  isWorkDay: boolean;
  meetingHours: number; // timed calendar events that day
  /** The part of meetingHours that is day-job meetings. */
  workMeetingHours?: number;
  /** Hours covered by day-job meetings plus "Work from …" blocks (work time, not meetings). */
  workHoursCovered?: number;
  energy: Energy | null;
  items: DayItem[];
}

export interface Warning {
  kind: "collision" | "overbudget" | "outside-work-hours" | "late-meeting";
  message: string;
}

export interface DayCapacity {
  /** Waking minutes in the day. */
  baseBudget: number;
  /** Minutes of meetings. */
  meetingDeduction: number;
  energyDeduction: number;
  /** Minutes left for to-dos after meetings (and low energy). */
  budget: number;
  /** Minutes of to-dos on the day. */
  used: number;
  remaining: number;
  /** Minutes of work to-dos, of other to-dos, and the room for work to-dos inside the work block. */
  workUsed: number;
  otherUsed: number;
  workSlack: number;
  heavyMeetings: boolean;
  warnings: Warning[];
}

export function sizeMinutes(size: string, s: CapacitySettings): number {
  return size === "L" ? s.minutesL : size === "M" ? s.minutesM : size === "XS" ? s.minutesXS : s.minutesS;
}

/** An item's full length: its own estimate, else its size's. */
export function fullMinutes(item: { size: string; minutes?: number | null }, s: CapacitySettings): number {
  return item.minutes ?? sizeMinutes(item.size, s);
}

/** Minutes a row takes: a split piece's own share, else the whole item. */
export function itemPoints(item: { size: string; minutes?: number | null; points?: number | null }, s: CapacitySettings): number {
  return item.points ?? fullMinutes(item, s);
}

/** "1.5h", "30m", "12h". */
export function fmtHours(minutes: number): string {
  if (minutes > 0 && minutes < 60) return `${Math.round(minutes)}m`;
  const h = Math.round((minutes / 60) * 10) / 10;
  return `${h}h`;
}

/**
 * A work day always holds the day job's hours (8 by default), whatever is planned.
 * Work meetings and work to-dos fill that block first; only what goes past it takes
 * more of the day. A "Work from …" calendar block counts as work time, so it can
 * make the block longer, and work to-dos fit inside it. Other meetings and to-dos come out of the hours that are left.
 */
export function dayCapacity(input: DayCapacityInput, s: CapacitySettings): DayCapacity {
  const baseBudget = Math.round(s.wakingHours * 60);
  const meetingDeduction = Math.round(input.meetingHours * 60);
  const floor = input.isWorkDay ? Math.round((s.workHours ?? 0) * 60) : 0;
  const workMeetings = Math.min(meetingDeduction, Math.round((input.workMeetingHours ?? 0) * 60));
  // A "Work from …" block is work time: it stretches the work block, and work to-dos fit inside it.
  const workCovered = Math.max(workMeetings, Math.min(meetingDeduction, Math.round((input.workHoursCovered ?? 0) * 60)));
  const workBlock = Math.max(floor, workCovered);
  const workSlack = Math.max(0, workBlock - workMeetings);
  const afterMeetings = Math.max(0, baseBudget - (meetingDeduction - workCovered) - workBlock);
  const budget = input.energy === "low" ? Math.floor(afterMeetings * s.lowEnergyFactor) : afterMeetings;
  const energyDeduction = afterMeetings - budget;
  const workUsed = input.items.filter((i) => i.isWork).reduce((sum, i) => sum + itemPoints(i, s), 0);
  const otherUsed = input.items.filter((i) => !i.isWork).reduce((sum, i) => sum + itemPoints(i, s), 0);
  const used = otherUsed + Math.max(0, workUsed - workSlack);
  const heavyMeetings = input.meetingHours >= s.heavyMeetingHours;

  const warnings: Warning[] = [];
  const larges = input.items.filter((i) => i.size === "L");
  if (larges.length >= 2) {
    warnings.push({
      kind: "collision",
      message: `Two large items on one day: ${larges.map((i) => i.title).join(" + ")}`,
    });
  }
  if (larges.length >= 1 && heavyMeetings) {
    warnings.push({
      kind: "collision",
      message: `Large item on a meeting-heavy day (${input.meetingHours.toFixed(1)}h of meetings)`,
    });
  }
  if (used > budget) {
    warnings.push({ kind: "overbudget", message: `Over by ${fmtHours(used - budget)}` });
  }
  const workItems = input.items.filter((i) => i.isWork);
  if (workItems.length && !input.isWorkDay) {
    warnings.push({
      kind: "outside-work-hours",
      message: `Day-job work on a day off: ${workItems.map((i) => i.title).join(", ")}`,
    });
  }

  return {
    baseBudget,
    meetingDeduction,
    energyDeduction,
    budget,
    used,
    remaining: budget - used,
    workUsed,
    otherUsed,
    workSlack,
    heavyMeetings,
    warnings,
  };
}

/**
 * Low-energy day: suggest which items to move and where. Items without a
 * deadline (or with the latest one) move first; each goes to the earliest
 * following day that still has room and is before the item's deadline.
 */
export function suggestMoves(
  items: DayItem[],
  overBy: number,
  candidates: { day: string; remaining: number }[],
  s: CapacitySettings,
): { item: DayItem; to: string | null }[] {
  if (overBy <= 0) return [];
  const order = [...items].sort((a, b) => {
    if (!a.deadline && b.deadline) return -1;
    if (a.deadline && !b.deadline) return 1;
    if (a.deadline && b.deadline) return b.deadline.localeCompare(a.deadline);
    return itemPoints(b, s) - itemPoints(a, s);
  });
  const room = candidates.map((c) => ({ ...c }));
  const out: { item: DayItem; to: string | null }[] = [];
  let freed = 0;
  for (const item of order) {
    if (freed >= overBy) break;
    const pts = itemPoints(item, s);
    const target = room.find(
      (c) => c.remaining >= pts && (!item.deadline || c.day <= item.deadline),
    );
    if (target) target.remaining -= pts;
    out.push({ item, to: target ? target.day : null });
    freed += pts;
  }
  return out;
}

/**
 * What a day can still take if some of its to-dos were lifted off: room for any to-do,
 * plus room that only work to-dos can use (what's left of the work block).
 */
export function roomAfter(c: Pick<DayCapacity, "budget" | "workUsed" | "otherUsed" | "workSlack">, liftedWork = 0, liftedOther = 0) {
  const work = Math.max(0, c.workUsed - liftedWork);
  const other = Math.max(0, c.otherUsed - liftedOther);
  return { remaining: c.budget - other - Math.max(0, work - c.workSlack), workRoom: Math.max(0, c.workSlack - work) };
}
