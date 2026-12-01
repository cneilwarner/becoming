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

import { dayCapacity } from "../src/lib/capacity";

describe("Work from … blocks", () => {
  const s = { minutesXS: 30, minutesS: 60, minutesM: 120, minutesL: 240, wakingHours: 14, heavyMeetingHours: 5, lowEnergyFactor: 0.6, workHours: 8 };
  const item = (id: string, minutes: number, isWork: boolean) => ({ id, title: id, size: "L" as const, minutes, isWork, deadline: null });
  it("fit work to-dos inside the block (Thu 3 Dec)", () => {
    // Joel's 10–5 (7h) holding two 30-min work meetings; 2h of Cats and Commute.
    const c = dayCapacity(
      { weekday: 4, isWorkDay: true, meetingHours: 9, workMeetingHours: 1, workHoursCovered: 7, energy: null, items: [item("brief", 120, true), item("copy", 60, true), item("ppt", 360, false)] },
      s,
    );
    expect(c.budget).toBe(240); // 14h − 2h personal − 8h work
    expect(c.used).toBe(360); // work to-dos fit in the work block
    expect(c.used - c.budget).toBe(120); // over by 2h
  });
  it("a block longer than the work hours stretches the work block", () => {
    const c = dayCapacity({ weekday: 4, isWorkDay: true, meetingHours: 10, workMeetingHours: 0, workHoursCovered: 10, energy: null, items: [] }, s);
    expect(c.budget).toBe(240);
    expect(c.workSlack).toBe(600);
  });
});
