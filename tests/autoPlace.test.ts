import { describe, expect, it } from "vitest";
import { autoPlace, type PlaceDay } from "../src/lib/autoPlace";

const week: PlaceDay[] = [
  { day: "2026-11-30", remaining: 2, workDay: true },
  { day: "2026-12-01", remaining: 5, workDay: true },
  { day: "2026-12-02", remaining: 3, workDay: true },
  { day: "2026-12-05", remaining: 8, workDay: false },
];

describe("autoPlace", () => {
  it("puts an item on the roomiest day before its due date", () => {
    expect(autoPlace([{ id: "a", points: 2, deadline: "2026-12-05", isWork: false }], week)).toEqual([{ id: "a", day: "2026-12-01" }]);
  });

  it("never uses the due date when an earlier day is available", () => {
    expect(autoPlace([{ id: "b", points: 1, deadline: "2026-12-02", isWork: true }], week)[0].day).not.toBe("2026-12-02");
  });

  it("uses the due date only when it is the first day left", () => {
    expect(autoPlace([{ id: "c", points: 1, deadline: "2026-11-30", isWork: true }], week)[0].day).toBe("2026-11-30");
  });

  it("starts a large item early: first day with room from its start-by date", () => {
    const big = { id: "L", points: 2, deadline: "2026-12-11", isWork: false, startBy: "2026-11-27" };
    expect(autoPlace([big], week)[0].day).toBe("2026-11-30");
    expect(autoPlace([{ ...big, startBy: "2026-12-01" }], week)[0].day).toBe("2026-12-01");
  });

  it("keeps work items on work days", () => {
    expect(autoPlace([{ id: "w", points: 2, deadline: null, isWork: true }], week)[0].day).toBe("2026-12-01");
  });

  it("puts overdue items on the earliest day with room", () => {
    expect(autoPlace([{ id: "o", points: 2, deadline: "2026-11-20", isWork: true }], week)[0].day).toBe("2026-11-30");
  });

  it("spreads items instead of piling them on one day", () => {
    const items = [1, 2, 3].map((n) => ({ id: `i${n}`, points: 2, deadline: "2026-12-02", isWork: true }));
    const days = autoPlace(items, week).map((p) => p.day);
    expect(new Set(days).size).toBeGreaterThan(1);
  });

  it("still places an item when every day is full", () => {
    const full = week.map((d) => ({ ...d, remaining: 0 }));
    expect(autoPlace([{ id: "x", points: 4, deadline: null, isWork: false }], full)).toHaveLength(1);
  });
});
