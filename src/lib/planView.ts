// Pure helpers for the Plan page: which colour group an item or event belongs to,
// which bucket (day, week, no date) a to-do sits in, and the week's status line.

import { addDays, weekStart, weekday } from "./dates";

/** The four colour groups in the key. Areas map onto them by slug. */
export type Group = "work" | "school" | "life" | "vol";
export const GROUPS: { key: Group; label: string }[] = [
  { key: "work", label: "Work" },
  { key: "school", label: "School" },
  { key: "life", label: "Life" },
  { key: "vol", label: "Volunteering" },
];

const SLUG_GROUP: Record<string, Group> = {
  "origin-social": "work",
  columbia: "school",
  "identity-house": "vol",
  life: "life",
  shopping: "life",
};

/** An area's group. Areas added later fall under Life unless they are the day job. */
export function groupOf(area: { slug: string; isWork?: boolean }): Group {
  return SLUG_GROUP[area.slug] ?? (area.isWork ? "work" : "life");
}

const SCHOOL = /\b(lecture|lab|class|seminar|section|exam|midterm|final|research methods|psyc\w*|columbia|ta)\b/i;
const VOL = /\b(ihouse|identity house|intake|peer counsel\w*)\b/i;

/**
 * GUESS: a meeting's group. Work-calendar events are Work; personal ones are School
 * when they look like a class, Volunteering for Identity House, otherwise Life.
 */
/** A "Work from Joel's" style block: time spent working somewhere, not a meeting. */
export function isWorkBlock(e: { title: string }): boolean {
  return /^\s*work(ing)?\s+(from|at)\b/i.test(e.title);
}

export function eventGroup(e: { calendar: string; title: string }): Group {
  if (e.calendar === "work" || isWorkBlock(e)) return "work";
  if (VOL.test(e.title)) return "vol";
  if (SCHOOL.test(e.title)) return "school";
  return "life";
}

export type Bucket =
  | { kind: "triage" }
  | { kind: "day"; day: string }
  | { kind: "thisWeek" } // due this week, no day yet
  | { kind: "week"; week: string } // a later week (its Sunday)
  | { kind: "later" }
  | { kind: "noDate" };

export interface BucketItem {
  status: string;
  scheduledDay: string | null;
  deadline: string | null;
  weekOf: string | null;
  /** Large items: the day they should be started by. */
  startBy?: string | null;
}

/**
 * Where a to-do shows on the Plan page. `weekSun` is this week's Sunday and
 * `weeksShown` how many later weeks Coming up lists before "Later".
 */
export function bucketOf(i: BucketItem, weekSun: string, weeksShown: number): Bucket {
  if (i.status === "inbox") return { kind: "triage" };
  const sat = addDays(weekSun, 6);
  const lastShown = addDays(weekSun, 7 * weeksShown);
  const toWeek = (sunday: string): Bucket =>
    sunday <= weekSun ? { kind: "thisWeek" } : sunday <= lastShown ? { kind: "week", week: sunday } : { kind: "later" };
  if (i.scheduledDay) {
    if (i.scheduledDay < weekSun) return { kind: "thisWeek" };
    if (i.scheduledDay <= sat) return { kind: "day", day: i.scheduledDay };
    return toWeek(weekStart(i.scheduledDay));
  }
  if (i.startBy && i.startBy <= sat && (!i.weekOf || i.weekOf <= weekSun)) return { kind: "thisWeek" };
  if (i.weekOf) return toWeek(i.weekOf);
  if (i.deadline) return toWeek(weekStart(i.deadline));
  return { kind: "noDate" };
}

const DOW_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export interface DayLoad {
  day: string;
  /** Minutes booked: meetings plus to-dos. */
  booked: number;
  /** Minutes of to-dos still open. */
  open: number;
  /** Minutes free for to-dos after meetings. */
  room: number;
}

/**
 * The line under "This week". Fits when no day from today on has more open to-dos
 * than room, and the to-dos still without a day fit in what's left.
 */
export function statusLine(days: DayLoad[], unplacedMinutes: number, today: string): { fits: boolean; text: string } {
  const ahead = days.filter((d) => d.day >= today);
  const over = ahead.filter((d) => d.open > d.room);
  const spare = ahead.reduce((n, d) => n + Math.max(0, d.room - d.open), 0);
  const name = (d: string) => (d === today ? "Today" : DOW_LONG[weekday(d)]);
  const fullest = ahead.reduce<DayLoad | null>((best, d) => (!best || d.booked > best.booked ? d : best), null);
  const fullestText = fullest && fullest.booked > 0 ? `${name(fullest.day)} is the fullest day.` : "";
  if (over.length) {
    const list = over.map((d) => name(d.day));
    const joined = list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}` : list[0];
    return { fits: false, text: `${joined} ${over.length > 1 ? "have" : "has"} more than fits.` };
  }
  if (unplacedMinutes > spare) return { fits: false, text: "What's due this week needs more time than the days have left." };
  return { fits: true, text: fullestText };
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DOW3 = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const dm = (day: string) => `${Number(day.slice(8, 10))} ${MON[Number(day.slice(5, 7)) - 1]}`;

/** "29 Nov" */
export const dayMonth = dm;
/** "Dec 13", for week labels. */
export const monthDay = (day: string) => `${MON[Number(day.slice(5, 7)) - 1]} ${Number(day.slice(8, 10))}`;
/** "Sun" */
export const dow3 = (day: string) => DOW3[weekday(day)];

/** "14:45" → "2:45p", "16:00" → "4p". */
export function shortTime(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${m ? `:${String(m).padStart(2, "0")}` : ""}${h >= 12 ? "p" : "a"}`;
}

/** "Every week", "Every day", "Every 3 days". */
export function repeatText(days: number): string {
  if (days === 1) return "Every day";
  if (days === 7) return "Every week";
  if (days % 7 === 0) return `Every ${days / 7} weeks`;
  return `Every ${days} days`;
}

/**
 * The small note on a to-do tile, and whether it is a warning. Overdue wins, then a
 * repeat, then the due date ("Due Wed" this week, "Due Sun 6 Dec" later).
 */
export function tileNote(
  i: { deadline: string | null; rolledFrom?: string | null; repeatDays?: number | null; status?: string },
  today: string,
): { text: string; warn: boolean } | null {
  if (i.status === "done") return { text: "Done", warn: false };
  const late = [i.rolledFrom, i.deadline && i.deadline < today ? i.deadline : null].filter(Boolean).sort()[0];
  if (late) return { text: `Overdue since ${dm(late)}`, warn: true };
  if (i.repeatDays) return { text: repeatText(i.repeatDays), warn: false };
  if (!i.deadline) return null;
  if (i.deadline === today) return { text: "Due today", warn: false };
  const sameWeek = weekStart(i.deadline) === weekStart(today);
  return { text: sameWeek ? `Due ${DOW3[weekday(i.deadline)]}` : `Due ${DOW3[weekday(i.deadline)]} ${dm(i.deadline)}`, warn: false };
}

/** "2½", "1", "½" — hours rounded down to the half hour. */
function halves(minutes: number): string {
  const h = Math.floor(minutes / 30) / 2;
  const whole = Math.floor(h);
  return h - whole ? (whole ? `${whole}½` : "½") : `${whole}`;
}

/**
 * Minutes free from now until the stop, minus what's left of today's meetings in that
 * window, or null once the stop has passed. Times are minutes since midnight.
 */
export function freeMinutes(now: number, stop: number, events: { start: number; end: number }[]): number | null {
  if (now >= stop) return null;
  const busy = events.reduce((n, e) => n + Math.max(0, Math.min(e.end, stop) - Math.max(e.start, now)), 0);
  return Math.max(0, stop - now - busy);
}

/** "5h free", "2½h free", "Under ½h free". */
export function freeText(minutes: number): string {
  return minutes < 30 ? "Under ½h free" : `${halves(minutes)}h free`;
}
