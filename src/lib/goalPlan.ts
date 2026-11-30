// Neil's two-year master plan, December 2026 to December 2028.
// Hand-written content, built on motivation science (WOOP, implementation
// intentions, proximal subgoals, identity-based motivation, progress principle).
// Guesses about where Neil starts are marked `guess` so the page can show them.

export type Phase = { label: string; from: string; to: string; end?: boolean }; // months "YYYY-MM", `to` exclusive
export type Deadline = { label: string; day: string }; // "YYYY-MM-DD"
export type Milestone = {
  month: string; // "YYYY-MM", when it should be done
  title: string;
  note?: string;
  hard?: string; // a deadline someone else sets
  step?: string; // the first small step, shown in "This week" while this milestone is current
  end?: boolean; // the 2028 destination
};
export type Science = { name: string; text: string };
export type GoalPlan = {
  slug: string;
  name: string; // short name for the road map and This week
  title: string;
  identity: string;
  floor: string;
  nowGuess: string; // shown in amber: a guess to correct
  nowKnown?: string;
  end: string;
  milestones: Milestone[];
  phases: Phase[];
  deadlines?: Deadline[];
  obstacle: string;
  plan: string;
  cue: { when: string; then: string };
  science: Science[]; // first shows under the obstacle, the rest under "Keep it alive"
};

export const PLAN_START = "2026-12";
export const PLAN_END = "2029-01";

export const GOAL_PLANS: GoalPlan[] = [
  {
    slug: "pmf",
    name: "Origin Social",
    title: "Origin Social finds product-market fit",
    identity: "A product lead who finds out what's true, quickly, and builds from it.",
    floor: "Talk to two real users every week",
    nowGuess: "Retention experiment shipped or close; no PMF survey baseline yet.",
    nowKnown: "You run product and want to keep the role.",
    end: "40% of active users say they'd be “very disappointed” without Origin Social, retention curves flatten, and you still lead product.",
    milestones: [
      { month: "2026-12", title: "Retention experiment read out", note: "What it says about who stays, in one page.", step: "Write the readout of the retention experiment" },
      { month: "2027-03", title: "Core user named in one sentence", note: "Plus a PMF survey baseline: Ellis's question to 40+ active users.", step: "Draft the one-sentence core user" },
      { month: "2027-06", title: "15 interviews with “very disappointed” users", note: "Cut or freeze what they don't use.", step: "Book two interviews with very disappointed users" },
      { month: "2027-12", title: "Weekly retention flat for 8 straight weeks", step: "Look at this week's retention cohort and name one cause" },
      { month: "2028-12", title: "40% very disappointed, and growth by word of mouth", end: true, step: "Rerun the PMF survey" },
    ],
    phases: [
      { label: "Read out", from: "2026-12", to: "2027-03" },
      { label: "Find the core user", from: "2027-03", to: "2027-07" },
      { label: "Make it stick", from: "2027-07", to: "2028-07" },
      { label: "40% very disappointed", from: "2028-07", to: "2029-01", end: true },
    ],
    obstacle: "Building feels more productive than hearing users say no, so learning gets pushed behind shipping.",
    plan: "If a roadmap debate passes 15 minutes, then I ask: which user did we hear this from?",
    cue: { when: "If it's Tuesday after standup,", then: "then I do this before opening Slack." },
    science: [
      {
        name: "Mental contrasting (WOOP).",
        text: "Picturing the wish and then the inner obstacle in its way builds commitment that positive fantasy alone undercuts (Oettingen, 2012). Each goal names one obstacle that is yours, not the world's.",
      },
    ],
  },
  {
    slug: "grad",
    name: "Research",
    title: "Psychology research: a lab, then a PhD",
    identity: "A scientist of how we're made by each other, and by what we talk to.",
    floor: "One paper a week, read deep",
    nowGuess: "In Columbia's postbac track, one class a term (PSYC 1450 this fall), not yet in a lab.",
    nowKnown: "Your questions about the co-created self were written down this week.",
    end: "Admitted to a PhD program studying the relational self, or working full-time in such a lab and reapplying. Fall 2028 start.",
    milestones: [
      { month: "2026-12", title: "Your question in one paragraph, and 10 labs whose papers you'd star", note: "Draw from the readings you've starred.", step: "Star three papers and note who runs each lab" },
      { month: "2027-02", title: "Email five lab heads; join one as a research assistant", note: "Postbac labs expect about 10 hours a week; one semester can be for credit (PSYC W3950).", step: "Send one lab head a short email about their paper" },
      { month: "2027-08", title: "One project you can explain end to end", note: "The thing your statement and letters will be about.", step: "Write one paragraph on what your lab project is testing" },
      { month: "2027-10", title: "Statement drafted; three letter writers asked", note: "Ask at least six weeks before the first deadline.", step: "Draft the first page of your statement" },
      { month: "2027-12", title: "Applications in", hard: "Hard deadline · most programs Dec 1–15", step: "Submit one application" },
      { month: "2028-04", title: "Interviews done; decide by April 15", note: "Fallback: a full-time lab manager or RA job, apply again in Dec 2028.", step: "Prepare for the next interview" },
      { month: "2028-09", title: "Start", end: true },
    ],
    phases: [
      { label: "Question", from: "2026-12", to: "2027-03" },
      { label: "In a lab", from: "2027-03", to: "2027-09" },
      { label: "Apply", from: "2027-09", to: "2027-12" },
      { label: "Interview, decide", from: "2028-01", to: "2028-05" },
      { label: "Start", from: "2028-08", to: "2029-01", end: true },
    ],
    deadlines: [
      { label: "Apps due ~Dec 1", day: "2027-12-01" },
      { label: "Decide Apr 15", day: "2028-04-15" },
    ],
    obstacle: "Research becomes “after Origin Social”, and after a full day there's nothing left for it.",
    plan: "If it's Saturday at 10, then 90 minutes on research before anything else, phone in the other room.",
    cue: { when: "If it's Saturday at 10,", then: "then 90 minutes on this before anything else." },
    science: [
      {
        name: "Identity-based motivation.",
        text: "When a future self feels connected to today, difficulty reads as “this matters” rather than “this isn't for me” (Oyserman, 2015). That's why each goal opens with who you're becoming.",
      },
      {
        name: "Self-determination theory.",
        text: "Goals that come from your own interests are pursued longer, and with more wellbeing, than goals held for approval (Deci & Ryan, 2000; Sheldon & Elliot, 1999).",
      },
    ],
  },
  {
    slug: "novel",
    name: "Novel",
    title: "A traditionally published sci-fi novel",
    identity: "A novelist who writes most weeks, whatever else is happening.",
    floor: "Three writing sessions a week, any length",
    nowGuess: "Queried an earlier book; the new sci-fi novel is in act one.",
    nowKnown: "It's ranked last, so it's the goal that gets bumped first.",
    end: "An agent signed and the book on submission to publishers. Publication usually follows a deal by 18 to 24 months, so 2029 or 2030.",
    milestones: [
      { month: "2026-12", title: "Finish act one", step: "Write the next scene of act one" },
      { month: "2027-06", title: "Draft through the midpoint", step: "Write the next scene" },
      { month: "2027-12", title: "Full draft", note: "Adult sci-fi debuts usually run 90,000 to 120,000 words.", step: "Write the next scene" },
      { month: "2028-05", title: "Revised, with two or three beta readers", note: "Query letter and one-page synopsis written.", step: "Revise one chapter" },
      { month: "2028-10", title: "Query in batches of about ten agents", note: "Adjust the letter after each batch.", step: "Send the next batch of queries" },
      { month: "2028-12", title: "Offer of representation, then submission", end: true },
    ],
    phases: [
      { label: "Act one", from: "2026-12", to: "2027-03" },
      { label: "To the midpoint", from: "2027-03", to: "2027-07" },
      { label: "Full draft", from: "2027-07", to: "2028-01" },
      { label: "Revise", from: "2028-01", to: "2028-06" },
      { label: "Query", from: "2028-06", to: "2028-10" },
      { label: "Agent", from: "2028-10", to: "2029-01", end: true },
    ],
    obstacle: "Because it's last in rank, it waits for spare time, and spare time doesn't come.",
    plan: "If Sunday planning is done, then 45 minutes in the draft before the week starts.",
    cue: { when: "If Sunday planning is done,", then: "then 45 minutes on this." },
    science: [
      {
        name: "The progress principle.",
        text: "Small wins in meaningful work are the strongest everyday lift to motivation (Amabile & Kramer, 2011). The floor is three sessions, not a word count, so the win is easy to get.",
      },
      {
        name: "Habits.",
        text: "Automaticity took a median of 66 days (range 18 to 254), and missing one day didn't undo it (Lally et al., 2010). A missed session isn't a broken streak.",
      },
    ],
  },
];

export const ASSUMPTIONS = [
  "Origin Social: the retention experiment from your first plan is shipped or close, and there's no PMF survey baseline yet.",
  "Research: you're in Columbia's postbac psychology track (one class a term) and not yet in a lab. The postbac asks for two semesters of lab research, one of them for credit, about 10 hours a week.",
  "Research: applying to PhD programs in fall 2027 for a fall 2028 start. Your first plan said “human-AI interaction”; your newer interests are the relational self. The plan assumes labs where the two meet.",
  "Novel: you've queried an earlier book (your first plan said “a new round”) and the new sci-fi novel is in act one.",
];

const monthIndex = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return y * 12 + (mo - 1);
};

/** Position of a day or month on the road map, 0-100. */
export function mapPct(dayOrMonth: string): number {
  const [y, m, d = 1] = dayOrMonth.split("-").map(Number);
  const start = monthIndex(PLAN_START);
  const span = monthIndex(PLAN_END) - start;
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const v = ((y * 12 + (m - 1) - start) + (d - 1) / daysInMonth) / span;
  return Math.max(0, Math.min(100, v * 100));
}

/** The first milestone not yet past: the one to work on now. */
export function currentMilestone(g: GoalPlan, today: string): number {
  const now = Math.max(monthIndex(today.slice(0, 7)), monthIndex(PLAN_START));
  const i = g.milestones.findIndex((m) => monthIndex(m.month) >= now);
  return i === -1 ? g.milestones.length - 1 : i;
}

/** The phase that contains today (or none, in a gap). */
export function currentPhase(g: GoalPlan, today: string): number {
  const now = Math.max(monthIndex(today.slice(0, 7)), monthIndex(PLAN_START));
  return g.phases.findIndex((p) => monthIndex(p.from) <= now && now < monthIndex(p.to));
}

/** Quarter ticks for the road map axis. */
export function mapTicks(): { month: string; label: string; year: boolean }[] {
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const out = [];
  for (let i = monthIndex(PLAN_START) + 1; i < monthIndex(PLAN_END); i++) {
    const mo = i % 12;
    if (mo % 3 !== 0) continue;
    const y = Math.floor(i / 12);
    out.push({ month: `${y}-${String(mo + 1).padStart(2, "0")}`, label: mo === 0 ? String(y) : names[mo], year: mo === 0 });
  }
  return out;
}

export function fmtMonthYear(m: string): string {
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const [y, mo] = m.split("-").map(Number);
  return `${names[mo - 1]} ${y}`;
}
