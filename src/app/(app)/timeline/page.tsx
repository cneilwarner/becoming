import Link from "next/link";
import { prisma } from "@/lib/db";
import { addDays, fmtMonth, fmtShort, monthKey, quarterOf, todayStr } from "@/lib/dates";
import { SizeBadge } from "@/components/bits";

export default async function TimelinePage({ searchParams }: { searchParams: Promise<{ months?: string }> }) {
  const { months: m } = await searchParams;
  const months = m === "3" ? 3 : 6;
  const today = todayStr();
  const keys: string[] = [];
  const [y0, m0] = today.split("-").map(Number);
  for (let i = 0; i < months; i++) {
    const d = new Date(Date.UTC(y0, m0 - 1 + i, 1));
    keys.push(d.toISOString().slice(0, 7));
  }
  const end = `${keys[keys.length - 1]}-31`;

  const [items, areas, milestones, undated] = await Promise.all([
    prisma.item.findMany({
      where: { status: { in: ["active", "done"] }, deadline: { gte: addDays(today, -7), lte: end } },
      include: { area: true },
      orderBy: { deadline: "asc" },
    }),
    prisma.area.findMany({ where: { archivedAt: null }, orderBy: { sortOrder: "asc" } }),
    prisma.milestone.findMany({ include: { goal: true }, orderBy: { quarter: "asc" } }),
    prisma.item.count({ where: { status: "active", deadline: null } }),
  ]);
  const quarters = new Set(keys.map((k) => quarterOf(`${k}-01`)));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-sm text-muted">Timeline</div>
          <h1 className="h1">Next {months} months</h1>
        </div>
        <div className="flex gap-2">
          <Link className={months === 3 ? "btn-primary" : "btn"} href="/timeline?months=3">3 months</Link>
          <Link className={months === 6 ? "btn-primary" : "btn"} href="/timeline?months=6">6 months</Link>
        </div>
      </header>

      <div className="flex flex-wrap gap-3 text-xs text-muted">
        {areas.map((a) => (
          <span key={a.id} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: a.color }} />
            {a.name}
            {a.deadline && ` (ends ${fmtShort(a.deadline)})`}
          </span>
        ))}
      </div>

      <div className="overflow-x-auto pb-2">
        <div className="grid min-w-[900px] gap-3" style={{ gridTemplateColumns: `repeat(${months}, minmax(0, 1fr))` }}>
          {keys.map((k, idx) => {
            const monthItems = items.filter((i) => i.deadline && monthKey(i.deadline) === k);
            const areaEnds = areas.filter((a) => a.deadline && monthKey(a.deadline) === k);
            return (
              <div key={k} className={`card p-3 ${idx === 0 ? "card-focus" : ""}`}>
                <div className="mb-2 flex items-baseline justify-between">
                  <h2 className="font-semibold">{fmtMonth(k)}</h2>
                  <span className="text-xs text-muted">{monthItems.filter((i) => i.status === "active").length} due</span>
                </div>
                <ul className="space-y-1.5">
                  {areaEnds.map((a) => (
                    <li key={a.id} className="rounded-md px-2 py-1 text-xs font-medium text-white" style={{ background: a.color }}>
                      {fmtShort(a.deadline!)} · {a.name} hard deadline
                    </li>
                  ))}
                  {monthItems.map((i) => (
                    <li key={i.id} className={`flex items-start gap-2 rounded-md border-l-4 bg-bg px-2 py-1 text-sm ${i.status === "done" ? "opacity-50 line-through" : ""}`} style={{ borderColor: i.area.color }}>
                      <span className="w-12 shrink-0 text-xs tabular-nums text-muted">{fmtShort(i.deadline!)}</span>
                      <Link href={`/items/${i.id}`} className="min-w-0 flex-1 leading-snug hover:underline">{i.title}</Link>
                      <SizeBadge size={i.size} />
                    </li>
                  ))}
                  {!monthItems.length && !areaEnds.length && <li className="py-2 text-center text-xs text-muted">Open month</li>}
                </ul>
              </div>
            );
          })}
        </div>
      </div>

      <section className="card p-5">
        <h2 className="h2 mb-3">Milestones in this window</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {milestones
            .filter((ms) => quarters.has(ms.quarter))
            .map((ms) => (
              <li key={ms.id} className={`text-sm ${ms.doneAt ? "text-muted line-through" : ""}`}>
                <span className="mr-2 rounded bg-bg px-1.5 py-0.5 text-xs text-muted">{ms.quarter}</span>
                {ms.title} <span className="text-xs text-muted">· {ms.goal.short}</span>
              </li>
            ))}
        </ul>
      </section>
      <p className="text-xs text-muted">{undated} active items have no deadline and don&apos;t appear on the timeline.</p>
    </div>
  );
}
