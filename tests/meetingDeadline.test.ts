import { describe, expect, it } from "vitest";
import { meetingDateFromNotes, meetingWeekDeadline } from "../src/lib/meetingDeadline";

describe("meetingWeekDeadline", () => {
  it("is the Friday of the meeting's week", () => {
    expect(meetingWeekDeadline("2026-11-24")).toBe("2026-11-27"); // Tue -> Fri
    expect(meetingWeekDeadline("2026-11-27")).toBe("2026-11-27"); // Fri -> same day
  });
  it("treats Sunday as the start of the week and Saturday as its last day", () => {
    expect(meetingWeekDeadline("2026-11-29")).toBe("2026-12-04"); // Sun -> that week's Fri
    expect(meetingWeekDeadline("2026-11-28")).toBe("2026-11-28"); // Sat -> same day
  });
  it("is never before today", () => {
    expect(meetingWeekDeadline("2026-11-24", "2026-11-29")).toBe("2026-12-04");
    expect(meetingWeekDeadline("2026-11-24", "2026-11-25")).toBe("2026-11-27");
  });
  it("reads the meeting date from notes", () => {
    expect(meetingDateFromNotes("From meeting: Weekly Kickoff (2026-11-23)\nhttps://x")).toBe("2026-11-23");
    expect(meetingDateFromNotes("PSYC syllabus")).toBeNull();
  });
});
