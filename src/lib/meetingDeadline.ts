import { addDays, weekStart } from "./dates";

/** Areas whose meeting to-dos are time-sensitive by default. */
export const MEETING_DEADLINE_AREAS = ["origin-social"];

/**
 * Tentative due date for a meeting to-do with no date of its own: the Friday of the
 * meeting's week (weeks run Sunday to Saturday), or the Saturday itself for a meeting
 * held on Saturday. It is never
 * in the past: a to-do from an older meeting moves to the next such day from today,
 * so it lands at the top of the list without showing as overdue.
 */
export function meetingWeekDeadline(meetingDate: string, today?: string): string {
  const friday = addDays(weekStart(meetingDate), 5);
  let due = meetingDate > friday ? meetingDate : friday;
  while (today && due < today) due = addDays(due, 7);
  return due;
}

/** The meeting date stored in an imported item's notes ("From meeting: Title (2026-11-24)"). */
export function meetingDateFromNotes(notes: string | null): string | null {
  return notes?.match(/^From meeting: .*\((\d{4}-\d{2}-\d{2})\)/m)?.[1] ?? null;
}
