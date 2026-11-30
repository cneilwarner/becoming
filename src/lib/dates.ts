// Calendar-day helpers. A "day" is a "YYYY-MM-DD" string in the app timezone.

export const TZ = process.env.APP_TIMEZONE || "America/New_York";

export function todayStr(now: Date = new Date(), tz: string = TZ): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return parts; // en-CA formats as YYYY-MM-DD
}

function toUTC(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function fromUTC(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(day: string, n: number): string {
  const d = toUTC(day);
  d.setUTCDate(d.getUTCDate() + n);
  return fromUTC(d);
}

/** 0 = Sunday … 6 = Saturday */
export function weekday(day: string): number {
  return toUTC(day).getUTCDay();
}

export function daysBetween(from: string, to: string): number {
  return Math.round((toUTC(to).getTime() - toUTC(from).getTime()) / 86400000);
}

/** Sunday of the week containing `day`. Weeks run Sunday to Saturday. */
export function weekStart(day: string): string {
  return addDays(day, -weekday(day));
}

export function weekDays(start: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** The week the Sunday review plans: the week that starts on (or contains) today. */
export function planningWeekStart(today: string): string {
  return weekStart(today);
}

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function dowShort(day: string): string {
  return DOW[weekday(day)];
}

export function fmtDay(day: string): string {
  const [, m, d] = day.split("-").map(Number);
  return `${DOW[weekday(day)]} ${MONTHS[m - 1]} ${d}`;
}

export function fmtShort(day: string): string {
  const [, m, d] = day.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}

export function monthKey(day: string): string {
  return day.slice(0, 7);
}

export function fmtMonth(key: string): string {
  const [y, m] = key.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

export function quarterOf(day: string): string {
  const [y, m] = day.split("-").map(Number);
  return `${y}-Q${Math.floor((m - 1) / 3) + 1}`;
}

export function minutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
}

export function fmtTime(hhmm: string): string {
  const mins = minutesOf(hhmm);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const suffix = h >= 12 ? "pm" : "am";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m ? `${h12}:${String(m).padStart(2, "0")}${suffix}` : `${h12}${suffix}`;
}

export const MONTH_NAMES = MONTHS;
export const DOW_NAMES = DOW;

/** Minutes since midnight right now, in the app timezone. */
export function nowMinutes(now: Date = new Date(), tz: string = TZ): number {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .format(now)
    .split(":")
    .map(Number);
  return h * 60 + m;
}
