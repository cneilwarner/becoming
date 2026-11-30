import Link from "next/link";
import { prisma } from "@/lib/db";
import { addDays, fmtDay, fmtTime, minutesOf, todayStr } from "@/lib/dates";
import { buildDays, getSettings } from "@/lib/planner";
import { fmtHours, suggestMoves, type Size } from "@/lib/capacity";
import { CALENDAR_LABEL } from "@/lib/services/calendar";
import { CapacityBar, Empty, Warnings } from "@/components/bits";
import { ItemRow } from "@/components/ItemRow";
import { EnergyCheckin } from "@/components/EnergyCheckin";
import { SuggestedMoves } from "@/components/SuggestedMoves";
import { AnchorToggle, QuotaStatus } from "@/components/RoutineToggles";

export default async function TodayPage() {
  const today = todayStr();
  const settings = await getSettings();
  const days = await buildDays(Array.from({ length: 8 }, (_, i) => addDays(today, i)), today);
  const plan = days[0];
  const missedToday = await prisma.routineLog.findMany({ where: { day: today, status: "missed" } });
  const dueSoon = await prisma.item.findMany({
    where: {
      status: "active",
      deadline: { lte: addDays(today, 7) },
      OR: [{ scheduledDay: null }, { scheduledDay: { not: today } }],
    },
    include: { area: true },
    orderBy: { deadline: "asc" },
  });

  const active = plan.items.filter((i) => i.status === "active");
  const overBy = plan.capacity.used - plan.capacity.budget;
  const moves =
    plan.energy === "low" && overBy > 0
      ? suggestMoves(
          active.map((i) => ({ id: i.id, title: i.title, size: i.size as Size, minutes: i.minutes, points: i.points, isWork: i.area.isWork, deadline: i.deadline })),
          overBy,
          days.slice(1).map((d) => ({ day: d.day, remaining: d.capacity.remaining })),
          settings,
        )
      : [];

  const timed = plan.events.filter((e) => !e.allDay).sort((a, b) => minutesOf(a.start) - minutesOf(b.start));
  const allDay = plan.events.filter((e) => e.allDay);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-sm text-muted">Today</div>
          <h1 className="h1">{fmtDay(today)}</h1>
        </div>
        <EnergyCheckin current={plan.energy} />
      </header>

      {moves.length > 0 && <SuggestedMoves moves={moves.map((m) => ({ id: m.item.id, title: m.item.title, to: m.to }))} overBy={overBy} />}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <section className="space-y-6">
          <div className="card card-focus p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="h2">Today&apos;s items</h2>
              <div className="w-40">
                <CapacityBar used={plan.capacity.used} budget={plan.capacity.budget} />
              </div>
            </div>
            <p className="mb-3 text-xs text-muted">
              {fmtHours(plan.capacity.baseBudget)} awake
              {plan.capacity.meetingDeduction > 0 && ` − ${fmtHours(plan.capacity.meetingDeduction)} of meetings`}
              {plan.capacity.energyDeduction > 0 && ` − ${fmtHours(plan.capacity.energyDeduction)} for low energy`}
              {" "}= {fmtHours(plan.capacity.budget)} for to-dos.
            </p>
            {plan.items.length ? (
              <div className="divide-y divide-line">
                {plan.items.map((i) => (
                  <ItemRow key={i.id} item={i} />
                ))}
              </div>
            ) : (
              <Empty>
                Nothing scheduled for today. Pull something in from the <Link href="/plan" className="underline">week planner</Link>, or enjoy the space.
              </Empty>
            )}
            <div className="mt-3">
              <Warnings warnings={plan.warnings} />
            </div>
          </div>

          <div className="card p-5">
            <h2 className="h2 mb-3">Due in the next 7 days</h2>
            {dueSoon.length ? (
              <div className="divide-y divide-line">
                {dueSoon.map((i) => (
                  <ItemRow key={i.id} item={i} showDay />
                ))}
              </div>
            ) : (
              <Empty>No other deadlines this week.</Empty>
            )}
          </div>
        </section>

        <aside className="space-y-6">
          <div className="card card-tint p-5">
            <h2 className="h2 mb-1">Day shape</h2>
            <p className="mb-3 text-xs text-muted">Your calendar. Hard stop {fmtTime(settings.hardStop)}.</p>
            {allDay.length === 0 && timed.length === 0 && <Empty>No meetings today.</Empty>}
            {allDay.length > 0 && (
              <ul className="mb-3 space-y-1">
                {allDay.map((e) => (
                  <li key={e.id} className="flex items-start gap-3 text-sm">
                    <span className="w-16 shrink-0 pt-0.5 text-xs text-muted">All day</span>
                    <div className={`min-w-0 flex-1 rounded-md border-l-2 bg-bg px-2 py-1 ${e.calendar === "work" ? "border-accent" : "border-muted"}`}>
                      <div className="truncate">{e.title}</div>
                      <div className="text-[11px] text-muted">{CALENDAR_LABEL[e.calendar]}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <ol className="space-y-1.5">
              {timed.map((e) => (
                <li key={e.id} className="flex items-start gap-3 text-sm">
                  <span className="w-16 shrink-0 pt-0.5 text-xs tabular-nums text-muted">{fmtTime(e.start)}</span>
                  <div className={`min-w-0 flex-1 rounded-md border-l-2 bg-bg px-2 py-1 ${e.calendar === "work" ? "border-accent" : "border-muted"}`}>
                    <div className="truncate">{e.title}</div>
                    <div className="text-[11px] text-muted">
                      {CALENDAR_LABEL[e.calendar]} · until {fmtTime(e.end)}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="card p-5">
            <h2 className="h2 mb-1">Routines today</h2>
            <p className="mb-3 text-xs text-muted">Fit these in wherever they land. They count as done unless you tap one as skipped.</p>
            {plan.anchors.length > 0 && (
              <ul className="mb-4 space-y-1.5">
                {plan.anchors.map((a) => (
                  <li key={a.id} className="flex text-sm">
                    <AnchorToggle
                      routineId={a.id}
                      day={today}
                      label={a.name}
                      sub={`${a.durationMin} min`}
                      missed={missedToday.some((m) => m.routineId === a.id)}
                    />
                  </li>
                ))}
              </ul>
            )}
            <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Weekly, placed today</h3>
            {plan.quotas.length ? (
              <ul className="space-y-2">
                {plan.quotas.map((q) => (
                  <li key={q.id} className="flex items-center justify-between gap-2 text-sm">
                    <span>{q.routine.name}</span>
                    <QuotaStatus id={q.id} status={q.status} />
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>
                None placed today. Place exercise, cleaning and reading on the <Link href="/plan" className="underline">week planner</Link>.
              </Empty>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
