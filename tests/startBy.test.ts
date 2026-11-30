import { describe, expect, it } from "vitest";
import { byStartBy, startBy, earlyStart } from "../src/lib/startBy";

describe("startBy", () => {
  it("starts large items two weeks ahead", () => {
    expect(startBy({ size: "L", deadline: "2026-12-14" })).toBe("2026-11-30");
    expect(startBy({ size: "S", deadline: "2026-12-14" })).toBe("2026-12-12");
    expect(startBy({ size: "M", deadline: null })).toBeNull();
  });

  it("puts a large item due later above a small item due sooner", () => {
    const items = [
      { id: "small", size: "S", deadline: "2026-12-04" },
      { id: "none", size: "L", deadline: null },
      { id: "large", size: "L", deadline: "2026-12-11" },
      { id: "medium", size: "M", deadline: "2026-12-06" },
    ];
    expect(byStartBy(items).map((i) => i.id)).toEqual(["large", "medium", "small", "none"]);
  });
});

describe("own start day", () => {
  it("starts an item on its own start day, whatever its size", () => {
    const r = { size: "S", deadline: "2026-12-13", startOn: "2026-11-29" };
    expect(startBy(r)).toBe("2026-11-29");
    expect(earlyStart(r)).toBe("2026-11-29");
    expect(earlyStart({ size: "S", deadline: "2026-12-13" })).toBeNull();
  });
});
