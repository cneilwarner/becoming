// Small helpers for the readings library (pure, so they can be tested).

/** A to-do that assigns a reading: a syllabus line or anything titled "Read ...". */
export function isReadingTask(i: { title: string; sourceRef?: string | null }): boolean {
  if (/^\s*(read|re-read|reread|skim)\b/i.test(i.title)) return true;
  return !!i.sourceRef && /:syllabus-/i.test(i.sourceRef) && /\b(reading|chapter|ch\.|article)\b/i.test(i.title);
}

/** The course or meeting a syllabus item came from, taken from its "From meeting: X (date)" note. */
export function courseFromNotes(notes: string | null | undefined): string | null {
  const m = notes?.match(/^From meeting: (.+?) \(\d{4}-\d{2}-\d{2}\)/m);
  return m ? m[1].trim() : null;
}

/** "Stirman & Pennebaker, 2001" style byline for cards. */
export function byline(r: { authors: string | null; year: number | null }): string | null {
  const parts = [r.authors?.trim() || null, r.year ? String(r.year) : null].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

/** How papers are cited in class: "Wegner et al., 1987", "Gross & John, 1997", "Devine, 1989". */
export function cite(r: { authors: string | null; year: number | null }): string {
  const raw = r.authors ?? "";
  const etal = /\bet al\.?/.test(raw);
  const names = raw
    .replace(/\bet al\.?/, "")
    .split(/,|&| and /)
    .map((s) => s.trim())
    .filter(Boolean);
  const who =
    names.length === 0 ? "Unknown" : etal || names.length > 2 ? `${names[0]} et al.` : names.length === 1 ? names[0] : `${names[0]} & ${names[1]}`;
  return r.year ? `${who}, ${r.year}` : who;
}

/** The main title, before any subtitle after a colon. */
export function shortTitle(title: string): string {
  const i = title.indexOf(": ");
  return i > 12 ? title.slice(0, i) : title;
}

/** Read if marked read in the library, or if its reading task is done. */
export function isRead(r: { readAt: Date | null; item?: { status: string } | null }): boolean {
  return !!r.readAt || r.item?.status === "done";
}

const JOURNAL_SHORT: Record<string, string> = {
  "Journal of Personality and Social Psychology": "JPSP",
  "Journal of Experimental Social Psychology": "JESP",
  "Personality and Social Psychology Bulletin": "PSPB",
  "Proceedings of the National Academy of Sciences": "PNAS",
  "Journal of Experimental Psychology: General": "JEP: General",
  "Current Directions in Psychological Science": "Current Directions",
  "Social Psychological and Personality Science": "SPPS",
};

/** The short name psychologists use for long journal titles (JPSP, PNAS...). */
export function journalShort(journal: string | null): string | null {
  return journal ? (JOURNAL_SHORT[journal] ?? journal) : null;
}
