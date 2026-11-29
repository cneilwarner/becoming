import { prisma } from "@/lib/db";
import { todayStr } from "@/lib/dates";
import { getNotesProvider } from "@/lib/services/notes";
import { getSyllabusExtractor, SAMPLE_SYLLABUS } from "@/lib/services/syllabus";
import { TriageCard } from "@/components/TriageCard";
import { GranolaImport, PasteNotes, SyllabusUpload, AcceptAll } from "@/components/CaptureForms";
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
        {items.length > 1 && <AcceptAll />}
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <section className="space-y-3">
          {items.length ? (
            <div className="card divide-y divide-line">
              {items.map((i) => (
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
                    source: i.source,
                  }}
                  areas={areas.map((a) => ({ id: a.id, name: a.name, goalId: areaGoal[a.id] }))}
                />
              ))}
            </div>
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
