import { describe, expect, it } from "vitest";
import { coveredMinutes } from "../src/lib/services/calendar";

describe("coveredMinutes", () => {
  it("counts meetings inside a longer block once", () => {
    // Work from Joel's 10–5, office hours 12–12:30, priorities 2–2:30.
    expect(coveredMinutes([{ start: 600, end: 1020 }, { start: 720, end: 750 }, { start: 840, end: 870 }])).toBe(420);
  });
  it("adds separate events and joins partial overlaps", () => {
    expect(coveredMinutes([{ start: 540, end: 600 }, { start: 1080, end: 1140 }])).toBe(120);
    expect(coveredMinutes([{ start: 600, end: 700 }, { start: 650, end: 760 }])).toBe(160);
    expect(coveredMinutes([])).toBe(0);
  });
});
