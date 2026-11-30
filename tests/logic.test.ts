import { describe, expect, it } from "vitest";
import { parseQuickAdd } from "@/lib/quickadd";
import { promotedHorizon, horizonForDeadline } from "@/lib/horizon";
import { dayCapacity, suggestMoves, type CapacitySettings } from "@/lib/capacity";
import { extractActionItems } from "@/lib/services/notes";
import { HeuristicSyllabusExtractor, SAMPLE_SYLLABUS } from "@/lib/services/syllabus";
import { weekStart, planningWeekStart } from "@/lib/dates";

const TODAY = "2026-11-28"; // a Saturday

const S: CapacitySettings = {
  minutesXS: 30, minutesS: 90, minutesM: 240, minutesL: 480,
  wakingHours: 16, heavyMeetingHours: 4, lowEnergyFactor: 0.6,
};

describe("quick-add", () => {
  it("parses the spec example", () => {
    const r = parseQuickAdd("help Sam move Sat M", TODAY);
    expect(r).toMatchObject({ title: "help Sam move", size: "M", scheduledDay: "2026-11-28", deadline: null });
  });
  it("handles deadlines, tags and goals", () => {
    const r = parseQuickAdd("draft chapter 5 +novel by Dec 15 L", TODAY);
    expect(r).toMatchObject({ title: "draft chapter 5", size: "L", deadline: "2026-12-15", goalShort: "novel" });
    const r2 = parseQuickAdd("call landlord tomorrow S #life", TODAY);
    expect(r2).toMatchObject({ title: "call landlord", size: "S", scheduledDay: "2026-11-29", areaSlug: "life" });
  });
  it("guesses areas from keywords and rolls past dates into next year", () => {
    expect(parseQuickAdd("email professor about seminar", TODAY).areaSlug).toBe("columbia");
    expect(parseQuickAdd("dentist on 1/5", TODAY).scheduledDay).toBe("2027-01-05");
  });
  it("leaves a title alone when it is just words", () => {
    expect(parseQuickAdd("Mail", TODAY)).toMatchObject({ title: "Mail", size: "S" });
  });
  it("reads XS, an hours estimate and a repeat", () => {
    expect(parseQuickAdd("text Sam XS", TODAY)).toMatchObject({ title: "text Sam", size: "XS", minutes: null });
    expect(parseQuickAdd("write final paper 12h by Dec 14", TODAY)).toMatchObject({ title: "write final paper", size: "L", minutes: 720, deadline: "2026-12-14" });
    expect(parseQuickAdd("Do laundry every week", TODAY)).toMatchObject({ title: "Do laundry", repeatDays: 7 });
    expect(parseQuickAdd("Water plants every 3 days XS", TODAY)).toMatchObject({ title: "Water plants", repeatDays: 3, size: "XS" });
  });
});

describe("horizons", () => {
  it("maps deadlines to horizons and only promotes", () => {
    expect(horizonForDeadline("2026-12-03", TODAY)).toBe("week");
    expect(horizonForDeadline("2026-12-20", TODAY)).toBe("month");
    expect(horizonForDeadline("2027-02-01", TODAY)).toBe("quarter");
    expect(promotedHorizon("later", "2026-12-03", TODAY)).toBe("week");
    expect(promotedHorizon("week", "2027-06-01", TODAY)).toBe("week");
  });
});

describe("capacity", () => {
  const L = (id: string) => ({ id, title: id, size: "L" as const, isWork: false, deadline: null });
  it("shrinks with meetings and low energy", () => {
    const c = dayCapacity({ weekday: 2, isWorkDay: true, meetingHours: 3.2, energy: "low", items: [] }, S);
    expect(c.meetingDeduction).toBe(192);
    expect(c.budget).toBe(460); // floor((16h - 3.2h) in minutes * 0.6)
  });
  it("warns on two larges and an L on a meeting-heavy day", () => {
    const c = dayCapacity({ weekday: 4, isWorkDay: true, meetingHours: 5, energy: null, items: [L("a"), L("b")] }, S);
    const kinds = c.warnings.map((w) => w.kind);
    expect(kinds.filter((k) => k === "collision")).toHaveLength(2);
    expect(kinds).toContain("overbudget");
  });
  it("holds 8 hours of work on a work day, with work meetings and to-dos inside it", () => {
    const W = { ...S, workHours: 8 };
    const work = (id: string, size: "M" | "L") => ({ id, title: id, size, isWork: true, deadline: null });
    const c = dayCapacity({ weekday: 1, isWorkDay: true, meetingHours: 3, workMeetingHours: 2, energy: null, items: [work("a", "M")] }, W);
    expect(c.budget).toBe(960 - 60 - 480); // 1h other meeting, 8h work block
    expect(c.used).toBe(0); // 4h of work fits in the 6h left of the block
    const full = dayCapacity({ weekday: 1, isWorkDay: true, meetingHours: 2, workMeetingHours: 2, energy: null, items: [work("a", "L"), work("b", "M")] }, W);
    expect(full.used).toBe(480 + 240 - 360);
    const off = dayCapacity({ weekday: 0, isWorkDay: false, meetingHours: 0, energy: null, items: [] }, W);
    expect(off.budget).toBe(960);
  });
  it("flags day-job work on a day off", () => {
    const c = dayCapacity(
      { weekday: 6, isWorkDay: false, meetingHours: 0, energy: null, items: [{ ...L("deck"), isWork: true }] },
      S,
    );
    expect(c.warnings.some((w) => w.kind === "outside-work-hours")).toBe(true);
  });
  it("suggests moving undated items first, respecting deadlines", () => {
    const moves = suggestMoves(
      [
        { id: "1", title: "due soon", size: "M", isWork: false, deadline: "2026-11-28" },
        { id: "2", title: "whenever", size: "M", isWork: false, deadline: null },
      ],
      240,
      [{ day: "2026-11-29", remaining: 300 }],
      S,
    );
    expect(moves).toEqual([{ item: expect.objectContaining({ id: "2" }), to: "2026-11-29" }]);
  });
});

describe("meeting notes extraction", () => {
  it("keeps the owner's items and drops other people's", () => {
    const items = extractActionItems(
      `Action items:\n- Neil to write up the brief by Friday\n- Marcus to pull data\nTODO: send invoices\nI'll book the room`,
      "m1",
    );
    expect(items.map((i) => i.title)).toEqual(["Write up the brief", "Send invoices", "Book the room"]);
    expect(items[0].deadlineHint).toBe("Friday");
    expect(extractActionItems("TODO: Send to Jordan for review", "m3")).toHaveLength(1);
    expect(extractActionItems("TODO: Neil send the statements", "m2")[0].title).toBe("Send the statements");
  });
});

describe("syllabus extraction", () => {
  it("finds dated assignments with sizes", async () => {
    const out = await new HeuristicSyllabusExtractor().extract(SAMPLE_SYLLABUS, { year: 2027, refPrefix: "s" });
    const titles = out.map((o) => `${o.deadline} ${o.size} ${o.title}`);
    expect(titles).toContain("2027-05-08 L Final paper (15 pages)");
    expect(titles.some((t) => t.startsWith("2027-03-10 M"))).toBe(true);
    expect(out.find((o) => o.title.includes("Introduction"))).toBeUndefined();
    expect(titles).toContain("2027-04-07 M Group presentation");
  });
});

describe("weeks", () => {
  it("starts weeks on Sunday and plans the week that starts today on Sundays", () => {
    expect(weekStart(TODAY)).toBe("2026-11-22");
    expect(planningWeekStart("2026-11-29")).toBe("2026-11-29");
    expect(planningWeekStart("2026-12-05")).toBe("2026-11-29");
  });
});
