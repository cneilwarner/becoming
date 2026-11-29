import { prisma } from "@/lib/db";
import { todayStr } from "@/lib/dates";
import { areaGoalIds } from "@/lib/areaGoals";
import { TriageCard } from "./TriageCard";
import { AcceptAll, DropAll } from "./CaptureForms";

/**
 * New items from Granola and syllabus imports, grouped by area, shown at the top
 * of the week planner. Renders nothing when there is nothing to triage.
 */
export async function TriageSection() {
  const [items, areas, goals] = await Promise.all([
    prisma.item.findMany({ where: { status: "inbox" }, include: { area: true }, orderBy: [{ createdAt: "desc" }] }),
    prisma.area.findMany({ where: { archivedAt: null }, orderBy: { sortOrder: "asc" } }),
    prisma.goal.findMany({ select: { id: true, short: true } }),
  ]);
  if (!items.length) return null;
  const today = todayStr();
  const areaGoal = areaGoalIds(areas, goals);
  const areaOpts = areas.map((a) => ({ id: a.id, name: a.name, goalId: areaGoal[a.id] }));
  // Group by area in the usual area order, so anything outside the day job stands out.
  const groups = [...new Map(items.map((i) => [i.areaId, i.area])).values()]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((area) => ({ area, items: items.filter((i) => i.areaId === area.id) }));

  return (
    <section id="triage" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="h2">New to triage · {items.length}</h2>
          <p className="text-xs text-muted">From your meetings and syllabus. Keep what&apos;s yours, then plan it into the week below.</p>
        </div>
        {groups.length > 1 && <AcceptAll label={`Keep all ${items.length}`} />}
      </div>
      {/* One list, grouped by area, so uneven groups never leave gaps. */}
      <div className="card overflow-hidden">
        {groups.map(({ area, items: rows }, gi) => (
          <div key={area.id} className={gi ? "border-t border-line" : ""}>
            <div className="flex items-center gap-2 bg-bg/40 px-4 py-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: area.color }} />
              <h3 className="text-sm font-semibold">{area.name}</h3>
              <span className="text-sm text-muted">{rows.length}</span>
              {rows.length > 1 && (
                <span className="ml-auto flex gap-1">
                  <DropAll areaId={area.id} label="Drop all" />
                  <AcceptAll areaId={area.id} label={`Keep all ${rows.length}`} />
                </span>
              )}
            </div>
            <div className="divide-y divide-line">
              {rows.map((i) => (
                <TriageCard
                  key={i.id}
                  item={{ id: i.id, title: i.title, notes: i.notes, size: i.size, deadline: i.deadline, horizon: i.horizon, areaId: i.areaId, goalId: i.goalId }}
                  areas={areaOpts}
                  today={today}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
