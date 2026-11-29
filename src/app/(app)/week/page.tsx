import Link from "next/link";
import { prisma } from "@/lib/db";
import { addDays, fmtShort, planningWeekStart, todayStr, weekStart, DOW_NAMES } from "@/lib/dates";
import { buildWeek, energyPattern, getSettings, neglectedGoals, planningPool, routineStats } from "@/lib/planner";
import { WeekBoard, type BoardDay, type BoardItem } from "@/components/WeekBoard";
import { ArchiveAreaButton } from "@/components/ArchiveAreaButton";
import { Empty } from "@/components/bits";
import { TriageSection } from "@/components/TriageSection";
import type { ItemWithArea } from "@/lib/planner";

function toBoardItem(i: ItemWithArea): BoardItem {
  return {
    id: i.id,
    title: i.title,
    size: i.size,
    status: i.status,
    deadline: i.deadline,
    scheduledDay: i.scheduledDay,
    source: i.source,
    area: { name: i.area.name, color: i.area.color },
  };
}

export default async function WeekPage({ searchParams }: { searchParams: Promise<{ w?: string }> }) {
  const { w } = await searchParams;
  const today = todayStr();
  const monday = w && /^\d{4}-\d{2}-\d{2}$/.test(w) ? weekStart(w) : planningWeekStart(today);
  const sunday = addDays(monday, 6);
  const lastMonday = addDays(monday, -7);
  const lastSunday = addDays(monday, -1);

  const [settings, days, pool, quotas, stats, neglected, pattern, doneLastWeek, inboxCount, temps] = await Promise.all([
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
    prisma.item.count({ where: { status: "inbox" } }),
    prisma.area.findMany({
      where: { temporary: true, archivedAt: null },
      include: { items: { select: { status: true } } },
    }),
  ]);

  const boardDays: BoardDay[] = days.map((d) => ({
    day: d.day,
    isToday: d.isToday,
    isPast: d.isPast,
    items: d.items.map(toBoardItem),
    quotas: d.quotas.map((q) => ({ id: q.id, name: q.routine.name, status: q.status })),
    meetingHours: d.meetingHours,
    eventCount: d.events.length,
    events: [...d.events]
      .sort((a, b) => Number(!!b.allDay) - Number(!!a.allDay) || a.start.localeCompare(b.start))
      .map((e) => ({ id: e.id, title: e.title, start: e.start, end: e.end, work: e.calendar === "work", allDay: !!e.allDay })),
    anchorCount: d.anchors.length,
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
  const totalUsed = days.reduce((n, d) => n + d.capacity.used, 0);
  const totalBudget = days.reduce((n, d) => n + d.capacity.budget, 0);
  const overloadDays = days.filter((d) => d.warnings.length > 0);
  const lowDays = pattern.filter((p) => p.avg !== null && p.count >= 2 && p.avg < 0.75);
  const highDays = pattern.filter((p) => p.avg !== null && p.count >= 2 && p.avg >= 1.5);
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

      <TriageSection />

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="card card-focus p-4">
          <h2 className="h2 mb-2">This week&apos;s load</h2>
          <div className={`text-2xl font-semibold ${totalUsed > totalBudget ? "text-warn" : ""}`}>
            {totalUsed} <span className="text-base font-normal text-muted">/ {totalBudget} pt</span>
          </div>
          <p className="mt-1 text-xs text-muted">
            {overloadDays.length
              ? `${overloadDays.length} day${overloadDays.length > 1 ? "s" : ""} with warnings. Sort them out now, not midweek.`
              : "No collisions or overloads. Nice."}
          </p>
          {inboxCount > 0 && (
            <Link href="#triage" className="mt-2 inline-block text-xs text-accent underline">
              {inboxCount} item{inboxCount > 1 ? "s" : ""} waiting in triage
            </Link>
          )}
        </div>

        <div className="card p-4">
          <h2 className="h2 mb-2">Routines last week</h2>
          <ul className="space-y-1 text-sm">
            {stats.map((s) => (
              <li key={s.routine.id} className="flex justify-between gap-2">
                <span className="truncate">{s.routine.name}</span>
                <span className={`shrink-0 tabular-nums ${s.missed > 0 ? "text-warn" : "text-muted"}`}>
                  {s.kept}/{s.expected}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="card p-4">
          <h2 className="h2 mb-2">Goals needing attention</h2>
          {neglected.length ? (
            <ul className="space-y-2 text-sm">
              {neglected.map((n) => (
                <li key={n.goal.id}>
                  <div className="font-medium leading-snug">{n.goal.title}</div>
                  <div className="text-xs text-warn">
                    {Number.isFinite(n.idleDays) ? `No activity for ${n.idleDays} days` : "No activity yet"}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Every goal has moved in the last {settings.neglectDays} days.</p>
          )}
        </div>

        <div className="card p-4">
          <h2 className="h2 mb-2">Energy patterns</h2>
          {lowDays.length || highDays.length ? (
            <ul className="space-y-1 text-sm">
              {lowDays.map((p) => (
                <li key={p.dow}>{DOW_NAMES[p.dow]}s are usually low. Keep them light.</li>
              ))}
              {highDays.map((p) => (
                <li key={p.dow}>{DOW_NAMES[p.dow]}s are usually high. Good for L items.</li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Patterns appear after a couple of weeks of morning check-ins.</p>
          )}
          <div className="mt-3 flex gap-1">
            {[1, 2, 3, 4, 5, 6, 0].map((dow) => {
              const p = pattern[dow];
              const tone =
                p.avg === null ? "bg-line" : p.avg < 0.75 ? "bg-warn" : p.avg >= 1.5 ? "bg-accent" : "bg-muted";
              return (
                <div key={dow} className="flex-1 text-center">
                  <div className={`mx-auto h-2 rounded-full ${tone}`} />
                  <div className="mt-1 text-[10px] text-muted">{DOW_NAMES[dow][0]}</div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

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
        pool={pool.map(toBoardItem)}
        quotas={quotas.map((q) => ({
          id: q.id,
          name: q.name,
          target: q.timesPerWeek ?? 0,
          placed: placedCounts[q.id] ?? 0,
        }))}
      />

      <section className="card p-5">
        <h2 className="h2 mb-3">Done last week ({doneLastWeek.length})</h2>
        {doneLastWeek.length ? (
          <ul className="flex flex-wrap gap-2">
            {doneLastWeek.map((i) => (
              <li key={i.id} className="rounded-full bg-bg px-3 py-1 text-sm">
                <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: i.area.color }} />
                {i.title}
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Nothing marked done last week.</Empty>
        )}
      </section>
    </div>
  );
}
