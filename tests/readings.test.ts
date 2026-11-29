import { describe, expect, it, vi } from "vitest";
import { byline, courseFromNotes, isReadingTask } from "@/lib/readings";

vi.mock("server-only", () => ({}));
const blobs: Record<string, string> = { a: "%PDF-1.7 first ", b: "second ", c: "third" };
vi.mock("@vercel/blob", () => ({
  get: async (p: string) =>
    p in blobs ? { statusCode: 200, stream: new Response(blobs[p]).body } : null,
  put: vi.fn(),
  del: vi.fn(),
}));

describe("readings helpers", () => {
  it("spots reading tasks", () => {
    expect(isReadingTask({ title: "Read Stirman & Pennebaker (2001)" })).toBe(true);
    expect(isReadingTask({ title: "Skim chapter 4" })).toBe(true);
    expect(isReadingTask({ title: "Midterm exam" , sourceRef: "granola:syllabus-psyc1450:midterm" })).toBe(false);
    expect(isReadingTask({ title: "Chapter 3: Memory", sourceRef: "granola:syllabus-psyc1450:ch-3" })).toBe(true);
    expect(isReadingTask({ title: "Reach out to Kassy" })).toBe(false);
  });
  it("reads the course from notes", () => {
    expect(courseFromNotes("From meeting: PSYC 1450 Fall 2026 (2026-09-08)\nmore")).toBe("PSYC 1450 Fall 2026");
    expect(courseFromNotes(null)).toBeNull();
  });
  it("builds a byline", () => {
    expect(byline({ authors: "Stirman & Pennebaker", year: 2001 })).toBe("Stirman & Pennebaker, 2001");
    expect(byline({ authors: null, year: null })).toBeNull();
  });
});

describe("openPdf", () => {
  it("streams parts back to back", async () => {
    const { openPdf } = await import("@/lib/services/readingFiles");
    const s = await openPdf(["a", "b", "c"]);
    expect(await new Response(s).text()).toBe("%PDF-1.7 first second third");
  });
  it("returns null without parts or when the first is missing", async () => {
    const { openPdf } = await import("@/lib/services/readingFiles");
    expect(await openPdf([])).toBeNull();
    expect(await openPdf(["zzz"])).toBeNull();
  });
});

describe("cite and shortTitle", async () => {
  const { cite, shortTitle } = await import("@/lib/readings");
  it("cites like in class", () => {
    expect(cite({ authors: "Wegner, Schneider, Carter & White", year: 1987 })).toBe("Wegner et al., 1987");
    expect(cite({ authors: "Gross & John", year: 1997 })).toBe("Gross & John, 1997");
    expect(cite({ authors: "Devine", year: 1989 })).toBe("Devine, 1989");
    expect(cite({ authors: "Ekman, Friesen et al.", year: 1987 })).toBe("Ekman et al., 1987");
    expect(cite({ authors: "Nosek et al.", year: 2009 })).toBe("Nosek et al., 2009");
  });
  it("drops the subtitle", () => {
    expect(shortTitle("The chameleon effect: The perception-behavior link")).toBe("The chameleon effect");
    expect(shortTitle("Mood: a note")).toBe("Mood: a note");
  });
});
