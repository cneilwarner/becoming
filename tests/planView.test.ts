import { describe, expect, it } from "vitest";
import { bucketOf, eventGroup, freeMinutes, freeText, groupOf, repeatText, shortTime, statusLine, tileNote } from "@/lib/planView";

const SUN = "2026-11-29";
const base = { status: "active", scheduledDay: null, deadline: null, weekOf: null };

describe("plan buckets", () => {
  it("puts each to-do in one place", () => {
    expect(bucketOf({ ...base, status: "inbox", deadline: "2026-12-01" }, SUN, 4)).toEqual({ kind: "triage" });
    expect(bucketOf({ ...base, scheduledDay: "2026-12-02" }, SUN, 4)).toEqual({ kind: "day", day: "2026-12-02" });
    expect(bucketOf({ ...base, deadline: "2026-12-04" }, SUN, 4)).toEqual({ kind: "thisWeek" });
    expect(bucketOf({ ...base, deadline: "2026-11-23" }, SUN, 4)).toEqual({ kind: "thisWeek" });
    expect(bucketOf({ ...base, deadline: "2026-12-31" }, SUN, 4)).toEqual({ kind: "week", week: "2026-12-27" });
    expect(bucketOf({ ...base, deadline: "2027-02-01" }, SUN, 4)).toEqual({ kind: "later" });
    expect(bucketOf(base, SUN, 4)).toEqual({ kind: "noDate" });
  });
  it("honours a week it was dragged to, and large items due to start", () => {
    expect(bucketOf({ ...base, weekOf: "2026-12-13" }, SUN, 4)).toEqual({ kind: "week", week: "2026-12-13" });
    expect(bucketOf({ ...base, deadline: "2026-12-06", startBy: "2026-11-22" }, SUN, 4)).toEqual({ kind: "thisWeek" });
    expect(bucketOf({ ...base, scheduledDay: "2026-12-08" }, SUN, 4)).toEqual({ kind: "week", week: "2026-12-06" });
  });
});

describe("groups", () => {
  it("maps areas and meetings to the key", () => {
    expect(groupOf({ slug: "origin-social" })).toBe("work");
    expect(groupOf({ slug: "shopping" })).toBe("life");
    expect(eventGroup({ calendar: "work", title: "Weekly Kickoff" })).toBe("work");
    expect(eventGroup({ calendar: "personal", title: "Research Methods - Social Cognition & Emotion LAB" })).toBe("school");
    expect(eventGroup({ calendar: "personal", title: "Hold for IHouse Holiday Hang" })).toBe("vol");
    expect(eventGroup({ calendar: "personal", title: "Pilates" })).toBe("life");
  });
});

describe("status line", () => {
  const day = (d: string, booked: number, open: number, room = 900) => ({ day: d, booked, open, room });
  it("says it fits and names the fullest day", () => {
    expect(statusLine([day(SUN, 600, 300), day("2026-11-30", 180, 0)], 60, SUN)).toEqual({ fits: true, text: "Today is the fullest day." });
  });
  it("names days that are over", () => {
    expect(statusLine([day(SUN, 1000, 950)], 0, SUN).fits).toBe(false);
    expect(statusLine([day(SUN, 100, 100, 120)], 60, SUN).text).toMatch(/needs more time/);
  });
});

describe("plan tiles", () => {
  it("formats short times", () => {
    expect(shortTime("14:45")).toBe("2:45p");
    expect(shortTime("16:00")).toBe("4p");
    expect(shortTime("00:30")).toBe("12:30a");
  });
  it("picks the tile note", () => {
    const today = "2026-11-29";
    expect(tileNote({ deadline: null, rolledFrom: "2026-11-23" }, today)).toEqual({ text: "Overdue since 23 Nov", warn: true });
    expect(tileNote({ deadline: "2026-12-02" }, today)?.text).toBe("Due Wed");
    expect(tileNote({ deadline: "2026-12-06" }, today)?.text).toBe("Due Sun 6 Dec");
    expect(tileNote({ deadline: "2026-12-04", repeatDays: 7 }, today)?.text).toBe("Every week");
    expect(repeatText(14)).toBe("Every 2 weeks");
  });
});

describe("free time today", () => {
  it("counts from now to the stop, minus meetings still ahead", () => {
    const ev = [{ start: 14 * 60 + 45, end: 15 * 60 + 45 }, { start: 16 * 60, end: 17 * 60 }];
    expect(freeText(freeMinutes(14 * 60, 21 * 60, ev)!)).toBe("5h free");
    expect(freeText(freeMinutes(18 * 60 + 30, 21 * 60, [])!)).toBe("2½h free");
    expect(freeText(freeMinutes(20 * 60 + 40, 21 * 60, [])!)).toBe("Under ½h free");
    expect(freeMinutes(21 * 60 + 50, 21 * 60, [])).toBeNull();
  });
});
