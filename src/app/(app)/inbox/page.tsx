import { prisma } from "@/lib/db";
import { todayStr } from "@/lib/dates";
import { getNotesProvider } from "@/lib/services/notes";
import { getSyllabusExtractor, SAMPLE_SYLLABUS } from "@/lib/services/syllabus";
import { TriageCard } from "@/components/TriageCard";
import { GranolaImport, PasteNotes, SyllabusUpload, AcceptAll, DropAll } from "@/components/CaptureForms";
import { Empty } from "@/components/bits";
import { areaGoalIds } from "@/lib/areaGoals";

export default async function InboxPage() {
  const [items, areas, goals] = await Promise.all([
    prisma.item.findMany({ where: { status: "inbox" }, include: { area: true }, orderBy: [{ createdAt: "desc" }] }),
    prisma.area.findMany({ where: { archivedAt: null }, orderBy: { sortOrder: "asc" } }),
    prisma.goal.findMany({ select: { id: true, short: true } }),
  ]);
  const areaGoal = areaGoalIds(areas, goals);
  const today = todayStr();
  const areaOpts = areas.map((a) => ({ id: a.id, name: a.name, goalId: areaGoal[a.id] }));
  // Group by area in the usual area order, so anything outside the day job stands out.
  const groups = [...new Map(items.map((i) => [i.areaId, i.area])).values()]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((area) => ({ area, items: items.filter((i) => i.areaId === area.id) }));
  const [y, m] = today.split("-").map(Number);
  // Fall semester runs into December, so only roll to next year at the very end of the year.
  const defaultYear = m === 12 && Number(today.slice(8)) > 20 ? y + 1 : y;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-sm text-muted">Triage inbox</div>
          <h1 className="h1">{items.length ? `${items.length} to triage` : "Inbox clear"}</h1>
        </div>
        {groups.length > 1 && <AcceptAll label={`Keep all ${items.length}`} />}
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <section className="space-y-3">
          {items.length ? (
            groups.map(({ area, items: rows }) => (
              <div key={area.id} className="card overflow-hidden">
                <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: area.color }} />
                  <h2 className="text-sm font-semibold">{area.name}</h2>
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
                      item={{
                        id: i.id,
                        title: i.title,
                        notes: i.notes,
                        size: i.size,
                        deadline: i.deadline,
                        horizon: i.horizon,
                        areaId: i.areaId,
                        goalId: i.goalId,
                      }}
                      areas={areaOpts}
                      color={area.color}
                      today={today}
                    />
                  ))}
                </div>
              </div>
            ))
          ) : (
            <Empty>Nothing waiting. New meeting action items and syllabus deadlines land here.</Empty>
          )}
        </section>

        <aside className="space-y-4">
          <GranolaImport providerName={getNotesProvider().name} />
          <PasteNotes areas={areas.map((a) => ({ id: a.id, name: a.name }))} />
          <SyllabusUpload extractorName={getSyllabusExtractor().name} defaultYear={defaultYear} sample={SAMPLE_SYLLABUS} />
        </aside>
      </div>
    </div>
  );
}
