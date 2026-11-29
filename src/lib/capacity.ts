// Pure capacity maths, shared by the planner screens and the tests.

export type Size = "S" | "M" | "L";
export type Energy = "low" | "okay" | "high";

export interface CapacitySettings {
  pointsS: number;
  pointsM: number;
  pointsL: number;
  weekdayBudget: number;
  weekendBudget: number;
  meetingHoursPerPt: number;
  heavyMeetingHours: number;
  lowEnergyFactor: number;
}

export interface DayItem {
  id: string;
  title: string;
  size: Size;
  /** Set on a piece of a split item: its own points, instead of its size's. */
  points?: number | null;
  isWork: boolean;
  deadline: string | null;
}

export interface DayCapacityInput {
  weekday: number; // 0 = Sunday
  isWorkDay: boolean;
  meetingHours: number; // hours blocked on the calendars that fall outside protected anchors
  energy: Energy | null;
  items: DayItem[];
}

export interface Warning {
  kind: "collision" | "overbudget" | "outside-work-hours" | "late-meeting";
  message: string;
}

export interface DayCapacity {
  baseBudget: number;
  meetingDeduction: number;
  energyDeduction: number;
  budget: number;
  used: number;
  remaining: number;
  heavyMeetings: boolean;
  warnings: Warning[];
}

export function sizePoints(size: Size, s: CapacitySettings): number {
  return size === "L" ? s.pointsL : size === "M" ? s.pointsM : s.pointsS;
}

/** An item's points: its own when it is a piece of a split item, else its size's. */
export function itemPoints(item: { size: string; points?: number | null }, s: CapacitySettings): number {
  return item.points ?? sizePoints(item.size as Size, s);
}

export function dayCapacity(input: DayCapacityInput, s: CapacitySettings): DayCapacity {
  const isWeekend = input.weekday === 0 || input.weekday === 6;
  const baseBudget = isWeekend ? s.weekendBudget : s.weekdayBudget;
  const meetingDeduction =
    s.meetingHoursPerPt > 0 ? Math.floor(input.meetingHours / s.meetingHoursPerPt) : 0;
  const afterMeetings = Math.max(0, baseBudget - meetingDeduction);
  const budget =
    input.energy === "low" ? Math.floor(afterMeetings * s.lowEnergyFactor) : afterMeetings;
  const energyDeduction = afterMeetings - budget;
  const used = input.items.reduce((sum, i) => sum + itemPoints(i, s), 0);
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
    warnings.push({ kind: "overbudget", message: `Over budget by ${used - budget} pt` });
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
