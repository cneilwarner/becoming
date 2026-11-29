// Syllabus → deadlines. v1: heuristic line-based extractor behind an interface,
// so an AI extractor can replace it later. A manual form is the fallback.

import type { Size } from "../capacity";
import { MONTH_NAMES, todayStr } from "../dates";

export interface ExtractedDeadline {
  title: string;
  deadline: string; // YYYY-MM-DD
  size: Size;
  sourceRef: string;
  line: string;
}

export interface SyllabusExtractor {
  readonly name: string;
  extract(text: string, opts: { year: number; refPrefix: string; today?: string }): Promise<ExtractedDeadline[]>;
}

// Anything that is work for the student: graded items, readings, and prep.
const KEYWORDS =
  /\b(due|paper|essay|exam|midterm|final|quiz|test|presentation|present|project|proposal|response|report|assignment|draft|review|submission|submit|problem set|pset|homework|hw|lab|read|reading|readings|chapters?|pages|article|watch|listen|post|discussion post|journal|reflection|memo|case|write|prepare|prep)\b|\b(ch|chs|pp)\.\s*\d/i;
// A bare citation ("Turkle, Alone Together, ch. 4-5") is a reading.
const CITATION = /\b(ch|chs|chapters?|pp|pages)\.?\s*\d|\barticle\b/i;
const VERB = /^(read|write|submit|post|prepare|prep|watch|listen|present|review|draft|complete|finish)\b/i;
const GRADED = /\b(due|response|paper|exam|quiz|set|homework|hw)\b/i;
const READING_LABEL = /^(required\s+)?(readings?|read|prep(aration)?)\s*[:\-–—]\s*/i;
const PART_SPLIT = /\s*(?:;|\b(?=(?:required\s+)?readings?\s*:)|\b(?=(?:assignment|due|homework|hw)\s*:))\s*/i;

const MONTH_RE = new RegExp(
  `\\b(${MONTH_NAMES.map((m) => m.toLowerCase()).join("|")})[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`,
  "i",
);
const NUMERIC_RE = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/;
const ANY_DATE_RE = new RegExp(`${MONTH_RE.source}|${NUMERIC_RE.source}`, "gi");

/** "Final paper Final paper" -> "Final paper" (syllabi often repeat a title in two columns). */
export function collapseRepeat(title: string): string {
  const w = title.split(" ");
  if (w.length % 2 === 0) {
    const half = w.length / 2;
    if (w.slice(0, half).join(" ").toLowerCase() === w.slice(half).join(" ").toLowerCase()) return w.slice(0, half).join(" ");
  }
  return title;
}

export function sizeForAssignment(title: string): Size {
  const t = title.toLowerCase();
  if (/\b(final|research paper|term paper|project|thesis)\b/.test(t)) return "L";
  if (/\b(midterm|exam|paper|essay|presentation|proposal|report)\b/.test(t)) return "M";
  return "S";
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

export class HeuristicSyllabusExtractor implements SyllabusExtractor {
  readonly name = "Pattern matcher (stub)";

  async extract(text: string, { year, refPrefix, today = todayStr() }: { year: number; refPrefix: string; today?: string }) {
    const out: ExtractedDeadline[] = [];
    const seen = new Set<string>();
    // Schedules often put the date once and list readings/assignments on the lines below it,
    // so an undated line inherits the most recent date (for a few lines).
    let carried: { date: string; age: number } | null = null;
    text.split(/\r?\n/).forEach((raw, idx) => {
      const line = raw.replace(/\s+/g, " ").trim();
      if (!line) return;
      const date = this.dateOf(line, year);
      let when: string | null = date;
      if (date) carried = { date, age: 0 };
      else if (carried && carried.age < 8) {
        carried.age++;
        when = carried.date;
      }
      if (!when || when < today) return; // undated, or already past

      const rest = cleanLine(line);
      for (const part of rest.split(PART_SPLIT)) {
        let title = part.replace(/^[\s\-–—:|,.•*]+|[\s\-–—:|,.]+$/g, "").trim();
        if (!title) continue;
        const isReading = READING_LABEL.test(title);
        if (isReading) title = `Read ${title.replace(READING_LABEL, "")}`.trim();
        else if (!KEYWORDS.test(title)) continue; // a class topic, not work
        else if (CITATION.test(title) && !VERB.test(title) && !GRADED.test(title)) title = `Read ${title}`;
        title = collapseRepeat(title.replace(/^(assignment|due|homework|hw)\s*:\s*/i, ""));
        if (!title || /^read$/i.test(title)) continue;
        if (title.length > 90) title = title.slice(0, 87) + "…";
        const key = `${when}|${title.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ title: title.charAt(0).toUpperCase() + title.slice(1), deadline: when, size: sizeForAssignment(title), sourceRef: `${refPrefix}:${idx}:${out.length}`, line });
      }
    });
    return out;
  }

  private dateOf(line: string, year: number): string | null {
    const m1 = line.match(MONTH_RE);
    const m2 = line.match(NUMERIC_RE);
    let month: number | null = null;
    let day: number | null = null;
    let y = year;
    if (m1) {
      month = MONTH_NAMES.findIndex((m) => m1[1].toLowerCase().startsWith(m.toLowerCase())) + 1;
      day = Number(m1[2]);
    } else if (m2) {
      month = Number(m2[1]);
      day = Number(m2[2]);
      if (m2[3]) y = Number(m2[3].length === 2 ? `20${m2[3]}` : m2[3]);
    }
    if (!month || !day || month > 12 || day > 31) return null;
    return `${y}-${pad(month)}-${pad(day)}`;
  }
}

/** Strip dates, weekdays, "Week 3:" prefixes and the word "due" from a schedule line. */
function cleanLine(line: string): string {
  return line
    .replace(ANY_DATE_RE, "")
    .replace(/\b(mon|tue|wed|thu|fri|sat|sun)(day|s|\.)?\b,?/gi, "")
    .replace(/\bdue\b(?!\s*:)/gi, "")
    .replace(/^\s*(week|wk|session|class|lecture)\s*\d+\s*[:\-–—]?/i, "")
    .replace(/\(\s*\)/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function getSyllabusExtractor(): SyllabusExtractor {
  return new HeuristicSyllabusExtractor();
}

export const SAMPLE_SYLLABUS = `PSYC GU4xxx — Minds, Machines and Social Behavior (Spring 2027)
Week 1 Jan 20: Introduction. Reading: Turkle ch. 1
Week 3 Feb 3: Reading response 1 due
Week 5 Feb 17: Reading response 2 due
Week 6 Feb 24: Research proposal due (2 pages)
Week 8 Mar 10: Midterm exam (in class)
Week 11 Apr 7: Group presentation
Week 13 Apr 21: Draft of final paper due for peer review
May 8: Final paper due (15 pages)`;
