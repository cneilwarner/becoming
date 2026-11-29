import { describe, expect, it } from "vitest";
import { HeuristicSyllabusExtractor, collapseRepeat } from "../src/lib/services/syllabus";

describe("syllabus extractor", () => {
  it("drops repeated dates and duplicated titles", async () => {
    const out = await new HeuristicSyllabusExtractor().extract(
      "Dec 21 Final paper due Due: Final paper due Monday Dec 21\nDec 14 End of Term exam",
      { year: 2026, refPrefix: "t", today: "2026-11-29" },
    );
    expect(out.map((d) => [d.title, d.deadline])).toEqual([
      ["Final paper", "2026-12-21"],
      ["End of Term exam", "2026-12-14"],
    ]);
  });
  it("collapses only exact repeats", () => {
    expect(collapseRepeat("Final paper Final paper")).toBe("Final paper");
    expect(collapseRepeat("Paper one paper two")).toBe("Paper one paper two");
  });
});

describe("syllabus past dates", () => {
  it("skips deadlines already past", async () => {
    const out = await new HeuristicSyllabusExtractor().extract("Oct 26 MIDTERM: Covers Weeks\nDec 7 Present Final Group PPT", {
      year: 2026,
      refPrefix: "t",
      today: "2026-11-29",
    });
    expect(out.map((d) => d.deadline)).toEqual(["2026-12-07"]);
  });
});

describe("syllabus readings", () => {
  it("pulls readings and assignments, including undated lines under a date", async () => {
    const out = await new HeuristicSyllabusExtractor().extract(
      "Week 13 Dec 2: Social media and identity. Reading: boyd ch. 3; Reading response 9 due\nDec 9\nTurkle, Alone Together, ch. 4-5\nProblem set 6",
      { year: 2026, refPrefix: "t", today: "2026-11-29" },
    );
    expect(out.map((d) => [d.deadline, d.title])).toEqual([
      ["2026-12-02", "Read boyd ch. 3"],
      ["2026-12-02", "Reading response 9"],
      ["2026-12-09", "Read Turkle, Alone Together, ch. 4-5"],
      ["2026-12-09", "Problem set 6"],
    ]);
  });
});
