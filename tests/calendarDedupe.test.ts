import { describe, expect, it } from "vitest";
import { hideMirroredWorkBlocks } from "../src/lib/services/calendarDedupe";
import type { CalendarEvent } from "../src/lib/services/calendar";

const ev = (id: string, calendar: "work" | "personal", start: string, end: string, day = "2026-12-04"): CalendarEvent => ({ id, calendar, title: id, day, start, end });

describe("hideMirroredWorkBlocks", () => {
  it("hides a work block that covers a personal event", () => {
    const out = hideMirroredWorkBlocks([ev("Class", "work", "09:45", "12:15"), ev("Lab", "personal", "10:00", "12:00")]);
    expect(out.map((e) => e.id)).toEqual(["Lab"]);
  });
  it("hides a short buffer block mostly inside a personal event", () => {
    const out = hideMirroredWorkBlocks([ev("Busy", "work", "08:45", "09:30"), ev("Teatime", "personal", "09:00", "10:30")]);
    expect(out.map((e) => e.id)).toEqual(["Teatime"]);
  });
  it("keeps work meetings that barely overlap, or are on another day", () => {
    const out = hideMirroredWorkBlocks([
      ev("Standup", "work", "09:00", "10:00"),
      ev("Pilates", "personal", "09:50", "11:00"),
      ev("Review", "work", "10:00", "11:00", "2026-12-05"),
    ]);
    expect(out.map((e) => e.id)).toEqual(["Standup", "Pilates", "Review"]);
  });
});
