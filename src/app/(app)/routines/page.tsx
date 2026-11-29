import { prisma } from "@/lib/db";
import { DOW_NAMES } from "@/lib/dates";
import { RoutineForm } from "@/components/RoutineForm";

export default async function RoutinesPage() {
  const [routines, areas] = await Promise.all([
    prisma.routine.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    prisma.area.findMany({ where: { archivedAt: null }, orderBy: { sortOrder: "asc" } }),
  ]);
  const anchors = routines.filter((r) => r.kind === "anchor");
  const quotas = routines.filter((r) => r.kind === "quota");
  const areaOpts = areas.map((a) => ({ id: a.id, name: a.name }));
  const toForm = (r: (typeof routines)[number]) => ({
    id: r.id,
    name: r.name,
    kind: r.kind,
    startTime: r.startTime,
    durationMin: r.durationMin,
    days: r.days,
    timesPerWeek: r.timesPerWeek,
    areaId: r.areaId,
  });

  return (
    <div className="space-y-6">
      <header>
        <div className="text-sm text-muted">Protected time comes first</div>
        <h1 className="h1">Routines</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Daily routines have no set time. They show on Today as a checklist to fit in wherever they land, and count as done unless you mark one skipped.
          Weekly routines get dragged onto days in the week planner and can be swapped freely.
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="h2">Daily routines</h2>
        <div className="card divide-y divide-line">
          {anchors.map((r) => (
            <details key={r.id} className="group px-4 py-3">
              <summary className="flex cursor-pointer list-none items-center gap-3 text-sm">
                <span className="flex-1 font-medium">{r.name}</span>
                <span className="text-xs text-muted">
                  {r.durationMin} min · {r.days.length === 7 ? "daily" : r.days.map((d) => DOW_NAMES[d]).join(" ")}
                </span>
                <span className="text-xs text-accent group-open:hidden">Edit</span>
              </summary>
              <div className="pt-3">
                <RoutineForm routine={toForm(r)} areas={areaOpts} />
              </div>
            </details>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="h2">Weekly routines</h2>
        <div className="card divide-y divide-line">
          {quotas.map((r) => (
            <details key={r.id} className="group px-4 py-3">
              <summary className="flex cursor-pointer list-none items-center gap-3 text-sm">
                <span className="flex-1 font-medium">{r.name}</span>
                <span className="text-xs text-muted">
                  {r.timesPerWeek}× a week · {r.durationMin} min
                </span>
                <span className="text-xs text-accent group-open:hidden">Edit</span>
              </summary>
              <div className="pt-3">
                <RoutineForm routine={toForm(r)} areas={areaOpts} />
              </div>
            </details>
          ))}
        </div>
      </section>

      <section className="card p-4">
        <h2 className="h2 mb-3">Add a routine</h2>
        <RoutineForm areas={areaOpts} />
      </section>
    </div>
  );
}
