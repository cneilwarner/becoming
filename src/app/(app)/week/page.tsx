import Link from "next/link";
import { prisma } from "@/lib/db";
import { addDays, fmtShort, planningWeekStart, todayStr, weekStart, DOW_NAMES } from "@/lib/dates";
import { buildWeek, energyPattern, getSettings, neglectedGoals, planningPool, routineStats } from "@/lib/planner";
import { WeekBoard, type BoardDay, type BoardItem } from "@/components/WeekBoard";
import { ArchiveAreaButton } from "@/components/ArchiveAreaButton";
import { TriageSection } from "@/components/TriageSection";
import type { ItemWithArea } from "@/lib/planner";
import { byStartBy, startBy } from "@/lib/startBy";

type ReadingLink = NonNullable<BoardItem["reading"]>;

function toBoardItem(i: ItemWithArea, readings: Map<string, ReadingLink>, parts: Map<string, string>): BoardItem {
  return {
    id: i.id,
    title: i.title,
    size: i.size,
    status: i.status,
    deadline: i.deadline,
    scheduledDay: i.scheduledDay,
    rolledFrom: i.rolledFrom,
    startBy: startBy(i),
    part: parts.get(i.id) ?? null,
    area: { name: i.area.name, color: i.area.color },
    reading: readings.get(i.partOf ?? i.id) ?? null,
  };
}

/** Library readings linked to these tasks, for the star and Open link on their cards. */
async function readingLinks(itemIds: string[]): Promise<Map<string, ReadingLink>> {
  const rows = await prisma.reading.findMany({
    where: { itemId: { in: itemIds } },
    select: { id: true, itemId: true, starTheme: true, pdfReady: true },
  });
  return new Map(rows.map((r) => [r.itemId!, { id: r.id, starred: r.starTheme, hasPdf: r.pdfReady }]));
}

/** "part 1 of 2" labels for items split across days, numbered in day order. */
async function partLabels(items: { id: string; partOf: string | null; points: number | null }[]): Promise<Map<string, string>> {
  const roots = [...new Set(items.filter((i) => i.partOf || i.points !== null).map((i) => i.partOf ?? i.id))];
  if (!roots.length) return new Map();
  const rows = await prisma.item.findMany({
    where: { OR: [{ id: { in: roots } }, { partOf: { in: roots } }], status: { in: ["active", "done"] } },
    select: { id: true, partOf: true, scheduledDay: true, createdAt: true },
  });
  const out = new Map<string, string>();
  for (const root of roots) {
    const g = rows
      .filter((r) => (r.partOf ?? r.id) === root)
      .sort((a, b) => (a.scheduledDay ?? "9999").localeCompare(b.scheduledDay ?? "9999") || a.createdAt.getTime() - b.createdAt.getTime());
    if (g.length > 1) g.forEach((r, n) => out.set(r.id, `part ${n + 1} of ${g.length}`));
  }
  return out;
}

export default async function WeekPage({ searchParams }: { searchParams: Promise<{ w?: string }> }) {
  const { w } = await searchParams;
  const today = todayStr();
  const monday = w && /^\d{4}-\d{2}-\d{2}$/.test(w) ? weekStart(w) : planningWeekStart(today);
  const sunday = addDays(monday, 6);
  const lastMonday = addDays(monday, -7);
  const lastSunday = addDays(monday, -1);

  const [settings, days, pool, quotas, stats, neglected, pattern, doneLastWeek, temps] = await Promise.all([
    getSettings(),
    buildWeek(monday, today),
    planningPool(monday),
    prisma.routine.findMany({ where: { active: true, kind: "quota" }, orderBy: { sortOrder: "asc" } }),
    routineStats(lastMonday, lastSunday, today),
    neglectedGoals(today),
    energyPattern(today),
    prisma.item.findMany({
      where: {
        status: "done",
        completedAt: { gte: new Date(`${lastMonday}T00:00:00`), lt: new Date(`${monday}T00:00:00`) },
      },
      include: { area: true },
    }),
    prisma.area.findMany({
      where: { temporary: true, archivedAt: null },
      include: { items: { select: { status: true } } },
    }),
  ]);

  const shown = [...days.flatMap((d) => d.items), ...pool];
  const [readings, parts] = await Promise.all([readingLinks(shown.map((i) => i.partOf ?? i.id)), partLabels(shown)]);
  const boardDays: BoardDay[] = days.map((d) => ({
    day: d.day,
    isToday: d.isToday,
    isPast: d.isPast,
    items: d.items.map((i) => toBoardItem(i, readings, parts)),
    quotas: d.quotas.map((q) => ({ id: q.id, name: q.routine.name, status: q.status })),
    meetingHours: d.meetingHours,
    events: [...d.events]
      .sort((a, b) => Number(!!b.allDay) - Number(!!a.allDay) || a.start.localeCompare(b.start))
      .map((e) => ({ id: e.id, title: e.title, start: e.start, end: e.end, work: e.calendar === "work", allDay: !!e.allDay })),
    energy: d.energy,
    used: d.capacity.used,
    budget: d.capacity.budget,
    warnings: d.warnings,
  }));

  const placedCounts = Object.fromEntries(
    quotas.map((q) => [
      q.id,
      days.reduce((n, d) => n + d.quotas.filter((p) => p.routine.id === q.id).length, 0),
    ]),
  );
  const overloadDays = days.filter((d) => d.warnings.length > 0);
  const lowDays = pattern.filter((p) => p.avg !== null && p.count >= 2 && p.avg < 0.75);
  const slipped = stats.filter((r) => r.kept < r.expected);
  const readyToArchive = temps.filter(
    (a) => a.items.length > 0 && a.items.every((i) => i.status === "done" || i.status === "dismissed"),
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-sm text-muted">Sunday review &amp; week planner</div>
          <h1 className="h1">
            Week of {fmtShort(monday)} – {fmtShort(sunday)}
          </h1>
          <p className={`mt-1 text-sm ${overloadDays.length ? "text-warn" : "text-muted"}`}>
            {overloadDays.length
              ? `${overloadDays.length} day${overloadDays.length > 1 ? "s look" : " looks"} overloaded. Sort ${overloadDays.length > 1 ? "them" : "it"} out now, not midweek.`
              : "Look back, clear triage, then pin the week."}
          </p>
        </div>
        <div className="flex gap-2">
          <Link className="btn" href={`/week?w=${addDays(monday, -7)}`}>
            ← Prev
          </Link>
          <Link className="btn" href="/week">
            Planning week
          </Link>
          <Link className="btn" href={`/week?w=${addDays(monday, 7)}`}>
            Next →
          </Link>
        </div>
      </header>

      <section className="card p-5">
        <h2 className="h2 mb-3">Last week</h2>
        <div className="grid gap-5 md:grid-cols-3">
          <div>
            <h3 className="mb-1.5 text-sm font-semibold">Done · {doneLastWeek.length}</h3>
            {doneLastWeek.length ? (
              <details className="text-sm">
                <summary className="cursor-pointer text-muted hover:text-ink">Show what you finished</summary>
                <ul className="mt-2 space-y-1">
                  {doneLastWeek.map((i) => (
                    <li key={i.id} className="flex items-baseline gap-2">
                      <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: i.area.color }} />
                      {i.title}
                    </li>
                  ))}
                </ul>
              </details>
            ) : (
              <p className="text-sm text-muted">Nothing marked done.</p>
            )}
            {lowDays.length > 0 && <p className="mt-2 text-xs text-muted">{lowDays.map((p) => DOW_NAMES[p.dow]).join(", ")} tend to be low-energy.</p>}
          </div>
          <div>
            <h3 className="mb-1.5 text-sm font-semibold">Routines that slipped</h3>
            {slipped.length ? (
              <ul className="space-y-0.5 text-sm">
                {slipped.map((r) => (
                  <li key={r.routine.id} className="flex justify-between gap-2">
                    <span className="truncate">{r.routine.name}</span>
                    <span className="shrink-0 tabular-nums text-warn">
                      {r.kept}/{r.expected}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">All kept.</p>
            )}
          </div>
          <div>
            <h3 className="mb-1.5 text-sm font-semibold">Goals with no movement</h3>
            {neglected.length ? (
              <ul className="space-y-1 text-sm">
                {neglected.map((n) => (
                  <li key={n.goal.id} className="leading-snug">
                    {n.goal.title}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">Every goal moved in the last {settings.neglectDays} days.</p>
            )}
          </div>
        </div>
      </section>

      <TriageSection />

      {readyToArchive.map((a) => (
        <div key={a.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <span className="text-sm">
            Everything in <strong>{a.name}</strong> is done. Archive it?
          </span>
          <ArchiveAreaButton id={a.id} />
        </div>
      ))}

      <WeekBoard
        days={boardDays}
        pool={byStartBy(pool).map((i) => toBoardItem(i, readings, parts))}
        today={today}
        quotas={quotas.map((q) => ({
          id: q.id,
          name: q.name,
          target: q.timesPerWeek ?? 0,
          placed: placedCounts[q.id] ?? 0,
        }))}
      />
    </div>
  );
}
