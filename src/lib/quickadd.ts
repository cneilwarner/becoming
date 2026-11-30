// One-line quick-add with natural parsing, e.g. "help Sam move Sat M".
// Pure function so it can be tested without the database.

import { addDays, weekday, MONTH_NAMES } from "./dates";
import type { Size } from "./capacity";

export interface QuickAddResult {
  title: string;
  size: Size;
  /** An hours estimate typed with the item, e.g. "12h", in minutes. */
  minutes: number | null;
  /** "every week", "weekly", "every 3 days": days between repeats. */
  repeatDays: number | null;
  scheduledDay: string | null;
  deadline: string | null;
  areaSlug: string | null;
  goalShort: string | null;
}

const DAY_WORDS: Record<string, number> = {
  sun: 0, sunday: 0,
  mon: 1, monday: 1,
  tue: 2, tues: 2, tuesday: 2,
  wed: 3, weds: 3, wednesday: 3,
  thu: 4, thur: 4, thurs: 4, thursday: 4,
  fri: 5, friday: 5,
  sat: 6, saturday: 6,
};

// GUESS: keyword hints for areas when no #tag is given.
const AREA_HINTS: [RegExp, string][] = [
  [/\b(columbia|class|seminar|syllabus|lecture|professor|reading response)\b/i, "columbia"],
  [/\b(identity house|ih|intake|peer counsel\w*)\b/i, "identity-house"],
  [/\b(origin|origin social|standup|sprint|roadmap|investor update)\b/i, "origin-social"],
  [/\b(shutdown|dissolve|dissolution|wind[- ]down|final taxes|cap table)\b/i, "life"],
];

const AREA_TAGS: Record<string, string> = {
  origin: "origin-social", os: "origin-social", work: "origin-social",
  columbia: "columbia", school: "columbia", cu: "columbia",
  ih: "identity-house", identity: "identity-house", identityhouse: "identity-house",
  life: "life", home: "life",
  shutdown: "life", startup: "life",
};

/** Next occurrence of a weekday, today counts. */
function nextWeekday(today: string, target: number): string {
  const diff = (target - weekday(today) + 7) % 7;
  return addDays(today, diff);
}

function parseDateToken(tok: string, today: string): string | null {
  const t = tok.toLowerCase().replace(/[.,]$/, "");
  if (t === "today" || t === "tonight") return today;
  if (t === "tomorrow" || t === "tmrw") return addDays(today, 1);
  if (t in DAY_WORDS) return nextWeekday(today, DAY_WORDS[t]);
  const md = t.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (md) return resolveMonthDay(Number(md[1]), Number(md[2]), today);
  return null;
}

function resolveMonthDay(month: number, day: number, today: string): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  let year = Number(today.slice(0, 4));
  const pad = (n: number) => String(n).padStart(2, "0");
  let candidate = `${year}-${pad(month)}-${pad(day)}`;
  if (candidate < today) {
    year += 1;
    candidate = `${year}-${pad(month)}-${pad(day)}`;
  }
  return candidate;
}

export function parseQuickAdd(input: string, today: string): QuickAddResult {
  let tokens = input.trim().split(/\s+/).filter(Boolean);
  let size: Size = "S";
  let minutes: number | null = null;
  let repeatDays: number | null = null;
  let scheduledDay: string | null = null;
  let deadline: string | null = null;
  let areaSlug: string | null = null;
  let goalShort: string | null = null;

  // #area and +goal tags anywhere
  tokens = tokens.filter((tok) => {
    if (tok.startsWith("#") && tok.length > 1) {
      const key = tok.slice(1).toLowerCase().replace(/[^a-z]/g, "");
      areaSlug = AREA_TAGS[key] ?? key;
      return false;
    }
    if (tok.startsWith("+") && tok.length > 1) {
      goalShort = tok.slice(1).toLowerCase();
      return false;
    }
    return true;
  });

  // Peel recognised tokens off the end: size, day, "by/due <date>", "Dec 5".
  let changed = true;
  while (changed && tokens.length > 1) {
    changed = false;
    const last = tokens[tokens.length - 1];
    const prev = tokens[tokens.length - 2]?.toLowerCase();

    if (/^(xs|s|m|l)$/i.test(last)) {
      size = last.toUpperCase() as Size;
      tokens.pop();
      changed = true;
      continue;
    }

    // "12h", "1.5h", "45m": an estimate; anything over 4 hours is a large item.
    const est = last.match(/^(\d+(?:\.\d+)?)(h|hr|hrs|hours?|m|min|mins)$/i);
    if (est) {
      const n = parseFloat(est[1]);
      minutes = Math.round(est[2].toLowerCase().startsWith("h") ? n * 60 : n);
      size = minutes <= 45 ? "XS" : minutes <= 120 ? "S" : minutes <= 240 ? "M" : "L";
      if (size !== "L") minutes = null;
      tokens.pop();
      changed = true;
      continue;
    }

    // "weekly", "daily", "every week", "every 2 weeks", "every 3 days"
    const lw = last.toLowerCase();
    if (lw === "weekly" || lw === "daily") {
      repeatDays = lw === "weekly" ? 7 : 1;
      tokens.pop();
      changed = true;
      continue;
    }
    if (prev === "every" && /^(day|week|month)$/.test(lw)) {
      repeatDays = lw === "day" ? 1 : lw === "week" ? 7 : 30;
      tokens.splice(tokens.length - 2, 2);
      changed = true;
      continue;
    }
    const third = tokens[tokens.length - 3]?.toLowerCase();
    if (third === "every" && prev && /^\d+$/.test(prev) && /^(days?|weeks?)$/.test(lw)) {
      repeatDays = parseInt(prev, 10) * (lw.startsWith("week") ? 7 : 1);
      tokens.splice(tokens.length - 3, 3);
      changed = true;
      continue;
    }

    // "Dec 5" / "by Dec 5"
    const monthIdx = prev
      ? MONTH_NAMES.findIndex((m) => prev.replace(/\.$/, "").startsWith(m.toLowerCase()))
      : -1;
    if (monthIdx >= 0 && /^\d{1,2}(st|nd|rd|th)?$/.test(last)) {
      const date = resolveMonthDay(monthIdx + 1, parseInt(last, 10), today);
      if (date) {
        tokens.splice(tokens.length - 2, 2);
        const kw = tokens[tokens.length - 1]?.toLowerCase();
        if (kw === "by" || kw === "due") {
          tokens.pop();
          deadline = date;
        } else if (!scheduledDay) scheduledDay = date;
        else deadline = date;
        changed = true;
        continue;
      }
    }

    const date = parseDateToken(last, today);
    if (date) {
      if (prev === "by" || prev === "due") {
        deadline = date;
        tokens.splice(tokens.length - 2, 2);
      } else {
        if (prev === "on") tokens.splice(tokens.length - 2, 1);
        if (!scheduledDay) scheduledDay = date;
        tokens.pop();
      }
      changed = true;
    }
  }

  const title = tokens.join(" ");
  if (!areaSlug) {
    for (const [re, slug] of AREA_HINTS) {
      if (re.test(title)) {
        areaSlug = slug;
        break;
      }
    }
  }

  return { title, size, minutes, repeatDays, scheduledDay, deadline, areaSlug, goalShort };
}
