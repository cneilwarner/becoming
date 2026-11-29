import { describe, expect, it } from "vitest";
import { parseIcs } from "../src/lib/services/ical";

const VTZ = `BEGIN:VTIMEZONE
TZID:America/New_York
BEGIN:DAYLIGHT
TZOFFSETFROM:-0500
TZOFFSETTO:-0400
TZNAME:EDT
DTSTART:19700308T020000
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU
END:DAYLIGHT
BEGIN:STANDARD
TZOFFSETFROM:-0400
TZOFFSETTO:-0500
TZNAME:EST
DTSTART:19701101T020000
RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU
END:STANDARD
END:VTIMEZONE`;

const feed = (events: string) =>
  `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Google Inc//Google Calendar 70.9054//EN\r\n${VTZ}\r\n${events}\r\nEND:VCALENDAR\r\n`.replace(/\r?\n/g, "\r\n");

describe("parseIcs", () => {
  it("converts UTC times to the app timezone", () => {
    const ics = feed(`BEGIN:VEVENT
UID:a1
DTSTART:20261130T150000Z
DTEND:20261130T160000Z
SUMMARY:Design sync
END:VEVENT`);
    const ev = parseIcs(ics, "work", ["2026-11-30"], "America/New_York");
    expect(ev).toEqual([expect.objectContaining({ title: "Design sync", day: "2026-11-30", start: "10:00", end: "11:00", calendar: "work" })]);
  });

  it("expands weekly recurrences and applies moved and cancelled instances", () => {
    const ics = feed(`BEGIN:VEVENT
UID:r1
DTSTART;TZID=America/New_York:20261102T093000
DTEND;TZID=America/New_York:20261102T094500
RRULE:FREQ=WEEKLY;BYDAY=MO,TU
SUMMARY:Standup
END:VEVENT
BEGIN:VEVENT
UID:r1
RECURRENCE-ID;TZID=America/New_York:20261130T093000
DTSTART;TZID=America/New_York:20261130T110000
DTEND;TZID=America/New_York:20261130T111500
SUMMARY:Standup (moved)
END:VEVENT
BEGIN:VEVENT
UID:r1
RECURRENCE-ID;TZID=America/New_York:20261201T093000
DTSTART;TZID=America/New_York:20261201T093000
DTEND;TZID=America/New_York:20261201T094500
STATUS:CANCELLED
SUMMARY:Standup
END:VEVENT`);
    const ev = parseIcs(ics, "work", ["2026-11-30", "2026-12-01", "2026-12-07"], "America/New_York");
    expect(ev.map((e) => [e.day, e.start, e.title])).toEqual([
      ["2026-11-30", "11:00", "Standup (moved)"],
      ["2026-12-07", "09:30", "Standup"],
    ]);
  });

  it("marks all-day events and spans multi-day ones", () => {
    const ics = feed(`BEGIN:VEVENT
UID:d1
DTSTART;VALUE=DATE:20261129
DTEND;VALUE=DATE:20261201
SUMMARY:Conference
END:VEVENT`);
    const ev = parseIcs(ics, "personal", ["2026-11-29", "2026-11-30", "2026-12-01"], "America/New_York");
    expect(ev.map((e) => [e.day, e.allDay])).toEqual([
      ["2026-11-29", true],
      ["2026-11-30", true],
    ]);
  });

  it("ignores events outside the window", () => {
    const ics = feed(`BEGIN:VEVENT
UID:o1
DTSTART:20250101T150000Z
DTEND:20250101T160000Z
SUMMARY:Old
END:VEVENT`);
    expect(parseIcs(ics, "personal", ["2026-11-29"], "America/New_York")).toEqual([]);
  });
});
