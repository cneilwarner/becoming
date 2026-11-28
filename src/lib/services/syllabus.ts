// Syllabus → deadlines. v1: heuristic line-based extractor behind an interface,
// so an AI extractor can replace it later. A manual form is the fallback.

import type { Size } from "../capacity";
import { MONTH_NAMES } from "../dates";

export interface ExtractedDeadline {
  title: string;
  deadline: string; // YYYY-MM-DD
  size: Size;
  sourceRef: string;
  line: string;
}

export interface SyllabusExtractor {
  readonly name: string;
  extract(text: string, opts: { year: number; refPrefix: string }): Promise<ExtractedDeadline[]>;
}

const KEYWORDS =
  /\b(due|paper|essay|exam|midterm|final|quiz|presentation|project|proposal|response|report|assignment|draft|review|submission|problem set|pset)\b/i;

const MONTH_RE = new RegExp(
  `\\b(${MONTH_NAMES.map((m) => m.toLowerCase()).join("|")})[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`,
  "i",
);
const NUMERIC_RE = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/;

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

  async extract(text: string, { year, refPrefix }: { year: number; refPrefix: string }) {
    const out: ExtractedDeadline[] = [];
    const seen = new Set<string>();
    text.split(/\r?\n/).forEach((raw, idx) => {
      const line = raw.replace(/\s+/g, " ").trim();
      if (!line || !KEYWORDS.test(line)) return;
      let month: number | null = null;
      let day: number | null = null;
      let y = year;
      let matchText = "";
      const m1 = line.match(MONTH_RE);
      const m2 = line.match(NUMERIC_RE);
      if (m1) {
        month = MONTH_NAMES.findIndex((m) => m1[1].toLowerCase().startsWith(m.toLowerCase())) + 1;
        day = Number(m1[2]);
        matchText = m1[0];
      } else if (m2) {
        month = Number(m2[1]);
        day = Number(m2[2]);
        if (m2[3]) y = Number(m2[3].length === 2 ? `20${m2[3]}` : m2[3]);
        matchText = m2[0];
      }
      if (!month || !day || month > 12 || day > 31) return;
      const date = `${y}-${pad(month)}-${pad(day)}`;
      let title = line
        .replace(matchText, "")
        .replace(/\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?/gi, "")
        .replace(/\bdue\b:?/gi, "")
        .replace(/^\s*(week|wk|session|class)\s*\d+\s*[:\-–—]?/i, "")
        .replace(/^[\s\-–—:|,.]+|[\s\-–—:|,.]+$/g, "")
        .replace(/\s{2,}/g, " ");
      if (!title) return;
      if (title.length > 90) title = title.slice(0, 87) + "…";
      const key = `${date}|${title.toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ title, deadline: date, size: sizeForAssignment(title), sourceRef: `${refPrefix}:${idx}`, line });
    });
    return out;
  }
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
