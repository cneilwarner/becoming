import { describe, expect, it } from "vitest";
import { autoPlace, type PlaceDay, type PlaceItem } from "../src/lib/autoPlace";

const week: PlaceDay[] = [
  { day: "2026-11-30", remaining: 2, workDay: true },
  { day: "2026-12-01", remaining: 5, workDay: true },
  { day: "2026-12-02", remaining: 3, workDay: true },
  { day: "2026-12-05", remaining: 8, workDay: false },
];
const dayOf = (it: PlaceItem, days = week) => autoPlace([it], days).placed[0]?.day;

describe("autoPlace", () => {
  it("puts an item on the roomiest day before its due date", () => {
    expect(dayOf({ id: "a", points: 2, deadline: "2026-12-05", isWork: false })).toBe("2026-12-01");
  });

  it("never uses the due date when an earlier day has room", () => {
    expect(dayOf({ id: "b", points: 1, deadline: "2026-12-02", isWork: true })).not.toBe("2026-12-02");
  });

  it("uses the due date only when no earlier day has room", () => {
    expect(dayOf({ id: "c", points: 1, deadline: "2026-11-30", isWork: true })).toBe("2026-11-30");
    expect(dayOf({ id: "c2", points: 3, deadline: "2026-12-01", isWork: true })).toBe("2026-12-01");
  });

  it("starts a large item early: first day with room from its start-by date", () => {
    const big = { id: "L", points: 2, deadline: "2026-12-11", isWork: false, startBy: "2026-11-27" };
    expect(dayOf(big)).toBe("2026-11-30");
    expect(dayOf({ ...big, startBy: "2026-12-01" })).toBe("2026-12-01");
  });

  it("keeps work items on work days", () => {
    expect(dayOf({ id: "w", points: 2, deadline: null, isWork: true })).toBe("2026-12-01");
  });

  it("puts overdue items on the earliest day with room", () => {
    expect(dayOf({ id: "o", points: 2, deadline: "2026-11-20", isWork: true })).toBe("2026-11-30");
  });

  it("spreads items instead of piling them on one day", () => {
    const items = [1, 2, 3].map((n) => ({ id: `i${n}`, points: 2, deadline: "2026-12-02", isWork: true }));
    const days = autoPlace(items, week).placed.map((p) => p.day);
    expect(new Set(days).size).toBeGreaterThan(1);
  });

  it("leaves out items that don't fit instead of overloading a day", () => {
    const full = week.map((d) => ({ ...d, remaining: 0 }));
    expect(autoPlace([{ id: "x", points: 4, deadline: null, isWork: false }], full)).toEqual({ placed: [], unplaced: ["x"] });
    const items = [1, 2, 3, 4].map((n) => ({ id: `t${n}`, points: 2, deadline: "2026-12-01", isWork: true }));
    const r = autoPlace(items, week);
    expect(r.placed).toHaveLength(3); // Mon fits 1, Tue (due date) fits 2
    expect(r.unplaced).toEqual(["t4"]);
  });
});
