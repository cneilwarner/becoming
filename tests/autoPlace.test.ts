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

describe("autoPlace splitting large items", () => {
  const L = (o: Partial<PlaceItem> = {}): PlaceItem => ({ id: "L", points: 4, deadline: "2026-12-11", isWork: false, startBy: "2026-11-27", splittable: true, ...o });

  it("puts what fits on its start day and the rest on the next day with room", () => {
    // Mon has 2 left, so 2 go there and 2 on Tue, instead of skipping to Tue whole.
    expect(autoPlace([L()], week).placed).toEqual([
      { id: "L", day: "2026-11-30", parts: [{ day: "2026-11-30", points: 2 }, { day: "2026-12-01", points: 2 }] },
    ]);
  });

  it("doesn't split when the start day has room for all of it", () => {
    expect(autoPlace([L({ startBy: "2026-12-01" })], week).placed).toEqual([{ id: "L", day: "2026-12-01" }]);
  });

  it("splits over more than two days when it has to", () => {
    const thin = week.map((d) => ({ ...d, remaining: 1 }));
    const r = autoPlace([L({ points: 3 })], thin);
    expect(r.placed[0].parts?.map((p) => p.points)).toEqual([1, 1, 1]);
  });

  it("splits an undated large item only when no single day fits it", () => {
    expect(autoPlace([L({ deadline: null, startBy: null })], week).placed).toEqual([{ id: "L", day: "2026-12-05" }]);
    const small = week.map((d) => ({ ...d, remaining: 3 }));
    const r = autoPlace([L({ deadline: null, startBy: null })], small);
    expect(r.placed[0].parts).toEqual([{ day: "2026-11-30", points: 3 }, { day: "2026-12-01", points: 1 }]);
  });

  it("keeps pieces before the due date, using the due date only if it must", () => {
    const r = autoPlace([L({ deadline: "2026-12-02", points: 6 })], week);
    expect(r.placed[0].parts).toEqual([{ day: "2026-11-30", points: 2 }, { day: "2026-12-01", points: 4 }]);
    const r2 = autoPlace([L({ deadline: "2026-12-02", points: 9 })], week);
    expect(r2.placed[0].parts).toEqual([{ day: "2026-11-30", points: 2 }, { day: "2026-12-01", points: 5 }, { day: "2026-12-02", points: 2 }]);
  });

  it("never overloads a day, and leaves it in Triage when the week can't hold it", () => {
    const r = autoPlace([L({ deadline: "2026-12-02", points: 11 })], week);
    expect(r).toEqual({ placed: [], unplaced: ["L"] });
  });

  it("uses up room so later items see what's left", () => {
    const r = autoPlace([L(), { id: "m", points: 2, deadline: "2026-12-02", isWork: true }], week);
    expect(r.placed[1]).toEqual({ id: "m", day: "2026-12-01" }); // Tue: 5 - 2 = 3 left, the roomiest before Wed
  });

  it("doesn't split items that aren't marked splittable", () => {
    const r = autoPlace([{ id: "M", points: 6, deadline: null, isWork: false }], week);
    expect(r.placed[0]).toEqual({ id: "M", day: "2026-12-05" });
    expect(autoPlace([{ id: "M", points: 9, deadline: null, isWork: false }], week).unplaced).toEqual(["M"]);
  });
});

describe("autoPlace levels the week", () => {
  it("doesn't fill one day while another sits empty", () => {
    const days = ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03"].map((day) => ({ day, remaining: 600, workDay: true }));
    const items = ["a", "b", "c", "d"].map((id) => ({ id, points: 120, deadline: "2026-12-05", isWork: false }));
    const r = autoPlace(items, days);
    expect(new Set(r.placed.map((p) => p.day)).size).toBe(4);
  });
  it("puts nothing on a day with no room left, like late tonight", () => {
    const days = [{ day: "2026-11-29", remaining: 0, workDay: false }, { day: "2026-11-30", remaining: 600, workDay: true }];
    const r = autoPlace([{ id: "x", points: 60, deadline: "2026-11-25", isWork: false }], days);
    expect(r.placed).toEqual([{ id: "x", day: "2026-11-30" }]);
  });
});

describe("autoPlace inside the work block", () => {
  it("fits work to-dos into a work day's work block, leaving its other room alone", () => {
    const days = [{ day: "2026-12-03", remaining: 60, workRoom: 300, workDay: true }];
    const r = autoPlace([{ id: "w", points: 240, deadline: null, isWork: true }, { id: "s", points: 60, deadline: null, isWork: false }], days);
    expect(r.unplaced).toEqual([]);
  });
  it("puts a work to-do on a weekend day rather than leaving it out", () => {
    const days = [{ day: "2026-12-04", remaining: 0, workDay: true }, { day: "2026-12-05", remaining: 300, workDay: false }];
    expect(autoPlace([{ id: "w", points: 120, deadline: "2026-12-07", isWork: true }], days).placed).toEqual([{ id: "w", day: "2026-12-05" }]);
  });
});
