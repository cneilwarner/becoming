import { addDays, weekStart } from "./dates";

/** Areas whose meeting to-dos are time-sensitive by default. */
export const MEETING_DEADLINE_AREAS = ["origin-social"];

/**
 * Tentative due date for a meeting to-do with no date of its own: the Friday of the
 * meeting's week, or that week's Sunday for a meeting held on the weekend.
 */
export function meetingWeekDeadline(meetingDate: string): string {
  const friday = addDays(weekStart(meetingDate), 4);
  return meetingDate > friday ? addDays(friday, 2) : friday;
}

/** The meeting date stored in an imported item's notes ("From meeting: Title (2026-11-24)"). */
export function meetingDateFromNotes(notes: string | null): string | null {
  return notes?.match(/^From meeting: .*\((\d{4}-\d{2}-\d{2})\)/m)?.[1] ?? null;
}
