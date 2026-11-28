import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.settings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });

  const areas = [
    { slug: "origin-social", name: "Origin Social", color: "#4f7cac", isWork: true, sortOrder: 0 },
    { slug: "columbia", name: "Columbia", color: "#7a6fb0", sortOrder: 1 },
    { slug: "identity-house", name: "Identity House", color: "#c07a9b", sortOrder: 2 },
    { slug: "life", name: "Life", color: "#6a9a6e", sortOrder: 3 },
    {
      slug: "startup-shutdown",
      name: "Startup shutdown",
      color: "#b8875a",
      sortOrder: 4,
      temporary: true,
      deadline: "2026-12-31",
    },
  ];
  for (const a of areas) {
    await prisma.area.upsert({ where: { slug: a.slug }, update: {}, create: a });
  }
  const area = Object.fromEntries(
    (await prisma.area.findMany()).map((a) => [a.slug, a.id]),
  ) as Record<string, string>;

  if ((await prisma.goal.count()) === 0) {
    const goals = [
      {
        title: "Psychology grad program or research lab in human-AI interaction",
        short: "grad",
        milestones: [
          { title: "Shortlist 8 programs and labs", quarter: "2026-Q4" },
          { title: "Email 3 potential advisors", quarter: "2027-Q1" },
        ],
      },
      {
        title: "Origin Social reaches product-market fit (keep role)",
        short: "pmf",
        milestones: [
          { title: "Retention experiment shipped", quarter: "2026-Q4" },
          { title: "40% 'very disappointed' on PMF survey", quarter: "2027-Q1" },
        ],
      },
      {
        title: "Finish a new novel; new round of querying agents",
        short: "novel",
        milestones: [
          { title: "Finish act one draft", quarter: "2026-Q4" },
          { title: "Draft through the midpoint", quarter: "2027-Q1" },
        ],
      },
      {
        title: "Well into transition (FtM); maybe dating",
        short: "transition",
        milestones: [{ title: "Schedule consult with new provider", quarter: "2026-Q4" }],
      },
    ];
    for (const [i, g] of goals.entries()) {
      await prisma.goal.create({
        data: { title: g.title, short: g.short, sortOrder: i, milestones: { create: g.milestones } },
      });
    }
  }

  if ((await prisma.routine.count()) === 0) {
    const weekdays = [1, 2, 3, 4, 5];
    const all = [0, 1, 2, 3, 4, 5, 6];
    // GUESS: meal times, replies block and reading slot. Edit on the Routines screen.
    await prisma.routine.createMany({
      data: [
        { name: "Breakfast", kind: "anchor", startTime: "07:30", durationMin: 20, days: all, sortOrder: 0 },
        { name: "Lunch", kind: "anchor", startTime: "12:30", durationMin: 30, days: all, sortOrder: 1 },
        { name: "Dinner", kind: "anchor", startTime: "18:30", durationMin: 45, days: all, sortOrder: 2 },
        { name: "Replies block (texts + urgent email)", kind: "anchor", startTime: "18:00", durationMin: 20, days: all, sortOrder: 3 },
        { name: "School reading", kind: "anchor", startTime: "07:00", durationMin: 30, days: weekdays, areaId: area["columbia"], sortOrder: 4 },
        { name: "PT / stretching", kind: "anchor", startTime: "21:00", durationMin: 60, days: all, sortOrder: 5 },
        { name: "Exercise", kind: "quota", timesPerWeek: 3, durationMin: 45, sortOrder: 6 },
        { name: "Apartment cleaning / titivating", kind: "quota", timesPerWeek: 2, durationMin: 30, areaId: area["life"], sortOrder: 7 },
        { name: "Journal-article reading", kind: "quota", timesPerWeek: 2, durationMin: 45, sortOrder: 8 },
      ],
    });
  }

  // Sample items only for local development (or when SEED_SAMPLE_ITEMS=true).
  const wantSamples = process.env.NODE_ENV !== "production" && !process.env.VERCEL ? true : process.env.SEED_SAMPLE_ITEMS === "true";
  if (wantSamples && (await prisma.item.count()) === 0) {
    const goal = Object.fromEntries(
      (await prisma.goal.findMany()).map((g) => [g.short, g.id]),
    ) as Record<string, string>;
    // Sample items so the screens have something to show. Safe to delete.
    await prisma.item.createMany({
      data: [
        { title: "Retention experiment results write-up", areaId: area["origin-social"], size: "L", deadline: "2026-12-04", horizon: "week", status: "active", goalId: goal.pmf },
        { title: "Q1 roadmap draft", areaId: area["origin-social"], size: "M", deadline: "2026-12-15", horizon: "month", status: "active", goalId: goal.pmf },
        { title: "Final paper: Social cognition seminar", areaId: area["columbia"], size: "L", deadline: "2026-12-11", horizon: "month", status: "active", source: "syllabus", goalId: goal.grad },
        { title: "Reading response 9", areaId: area["columbia"], size: "S", deadline: "2026-12-02", horizon: "week", status: "active", source: "syllabus" },
        { title: "Volunteer training module", areaId: area["identity-house"], size: "M", deadline: "2026-12-09", horizon: "month", status: "active" },
        { title: "File final state tax return", areaId: area["startup-shutdown"], size: "M", deadline: "2026-12-18", horizon: "month", status: "active" },
        { title: "Close business bank account", areaId: area["startup-shutdown"], size: "S", deadline: "2026-12-30", horizon: "month", status: "active" },
        { title: "Novel: outline chapters 4–6", areaId: area["life"], size: "M", horizon: "month", status: "active", goalId: goal.novel },
        { title: "Research human-AI interaction labs", areaId: area["life"], size: "M", horizon: "quarter", status: "active", goalId: goal.grad },
        { title: "Renew passport", areaId: area["life"], size: "S", deadline: "2027-02-15", horizon: "later", status: "active" },
        { title: "Help Sam move", areaId: area["life"], size: "M", scheduledDay: "2026-12-05", horizon: "week", status: "active" },
      ],
    });
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
