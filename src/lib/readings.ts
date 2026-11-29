// Small helpers for the readings library (pure, so they can be tested).

/** A to-do that assigns a reading: a syllabus line or anything titled "Read ...". */
export function isReadingTask(i: { title: string; sourceRef?: string | null }): boolean {
  if (/^\s*(read|re-read|reread|skim)\b/i.test(i.title)) return true;
  return !!i.sourceRef && /:syllabus-/i.test(i.sourceRef) && /\b(reading|chapter|ch\.|article|paper)\b/i.test(i.title);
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
