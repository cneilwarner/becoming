import Link from "next/link";
import { prisma } from "@/lib/db";
import { addDays, fmtDay, fmtTime, minutesOf, todayStr } from "@/lib/dates";
import { buildDays, getSettings } from "@/lib/planner";
import { suggestMoves, type Size } from "@/lib/capacity";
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
          active.map((i) => ({ id: i.id, title: i.title, size: i.size as Size, isWork: i.area.isWork, deadline: i.deadline })),
          overBy,
          days.slice(1).map((d) => ({ day: d.day, remaining: d.capacity.remaining })),
          settings,
        )
      : [];

  type Slot = { key: string; start: string; end?: string; label: string; kind: "anchor" | "event"; sub?: string; routineId?: string; calendar?: string };
  const slots: Slot[] = [
    ...plan.anchors
      .filter((a) => a.startTime)
      .map((a) => ({
        key: `a-${a.id}`,
        start: a.startTime!,
        end: undefined,
        label: a.name,
        kind: "anchor" as const,
        sub: `${a.durationMin} min`,
        routineId: a.id,
      })),
    ...plan.events.filter((e) => !e.allDay).map((e) => ({
      key: e.id,
      start: e.start,
      end: e.end,
      label: e.title,
      kind: "event" as const,
      sub: CALENDAR_LABEL[e.calendar],
      calendar: e.calendar,
    })),
  ].sort((a, b) => minutesOf(a.start) - minutesOf(b.start));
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
              Budget {plan.capacity.baseBudget} pt
              {plan.capacity.meetingDeduction > 0 && ` − ${plan.capacity.meetingDeduction} for ${plan.meetingHours.toFixed(1)}h of meetings`}
              {plan.capacity.energyDeduction > 0 && ` − ${plan.capacity.energyDeduction} for low energy`}
              {" "}= {plan.capacity.budget} pt.
            </p>
            {plan.items.length ? (
              <div className="divide-y divide-line">
                {plan.items.map((i) => (
                  <ItemRow key={i.id} item={i} />
                ))}
              </div>
            ) : (
              <Empty>
                Nothing scheduled for today. Pull something in from the <Link href="/week" className="underline">week planner</Link>, or enjoy the space.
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
            <p className="mb-3 text-xs text-muted">
              Anchors count as kept. Tap one only if you skipped it. Hard stop {fmtTime(settings.hardStop)}.
            </p>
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
              {slots.map((s) => (
                <li key={s.key} className="flex items-start gap-3 text-sm">
                  <span className="w-16 shrink-0 pt-0.5 text-xs tabular-nums text-muted">{fmtTime(s.start)}</span>
                  {s.kind === "anchor" ? (
                    <AnchorToggle
                      routineId={s.routineId!}
                      day={today}
                      label={s.label}
                      sub={s.sub}
                      missed={missedToday.some((m) => m.routineId === s.routineId)}
                    />
                  ) : (
                    <div className={`min-w-0 flex-1 rounded-md border-l-2 bg-bg px-2 py-1 ${s.calendar === "work" ? "border-accent" : "border-muted"}`}>
                      <div className="truncate">{s.label}</div>
                      <div className="text-[11px] text-muted">
                        {s.sub} · until {fmtTime(s.end!)}
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </div>

          <div className="card p-5">
            <h2 className="h2 mb-3">Weekly routines today</h2>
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
                None placed today. Place exercise, cleaning and reading on the <Link href="/week" className="underline">week planner</Link>.
              </Empty>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
