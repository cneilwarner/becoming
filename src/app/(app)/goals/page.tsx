import { prisma } from "@/lib/db";
import { quarterOf, todayStr, addDays } from "@/lib/dates";
import { getSettings, neglectedGoals } from "@/lib/planner";
import { MilestoneRow } from "@/components/MilestoneRow";
import { addMilestone, saveGoal } from "@/app/actions";
import { ItemRow } from "@/components/ItemRow";
import { onePerItem } from "@/lib/splitPieces";

export default async function GoalsPage() {
  const today = todayStr();
  const settings = await getSettings();
  const [rawGoals, neglected] = await Promise.all([
    prisma.goal.findMany({
      include: {
        milestones: { orderBy: { quarter: "asc" } },
        items: { where: { status: "active" }, include: { area: true }, orderBy: { deadline: { sort: "asc", nulls: "last" } } },
      },
      orderBy: { sortOrder: "asc" },
    }),
    neglectedGoals(today),
  ]);
  // A split item's pieces are one to-do here.
  const goals = rawGoals.map((g) => ({ ...g, items: onePerItem(g.items) }));
  const thisQ = quarterOf(today);
  const nextQ = quarterOf(addDays(today, 92));

  return (
    <div className="space-y-6">
      <header>
        <div className="text-sm text-muted">Trajectory · 2-year goals</div>
        <h1 className="h1">Goals &amp; milestones</h1>
        <p className="mt-1 text-sm text-muted">
          One or two milestones per goal each quarter. A goal with no activity for {settings.neglectDays} days shows up on the Sunday review.
          Tag items with a goal (or use +tag in quick-add) to keep them moving.
        </p>
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        {goals.map((g) => {
          const n = neglected.find((x) => x.goal.id === g.id);
          return (
            <section key={g.id} className="card space-y-4 p-5">
              <form action={saveGoal} className="space-y-1">
                <input type="hidden" name="id" value={g.id} />
                <textarea name="title" defaultValue={g.title} rows={2} className="w-full resize-none bg-transparent text-lg font-semibold leading-snug outline-none" />
                <div className="flex items-center gap-2 text-xs text-muted">
                  quick-add tag +<input name="short" defaultValue={g.short} className="w-24 rounded border border-line bg-transparent px-1" />
                  <button className="ml-auto text-accent underline">Save</button>
                </div>
              </form>
              {n && (
                <div className="rounded-md bg-warn-soft px-3 py-2 text-sm text-warn">
                  {Number.isFinite(n.idleDays) ? `No activity for ${n.idleDays} days.` : "No activity yet."} What&apos;s one small step this week?
                </div>
              )}
              <div>
                <h3 className="h2 mb-2">Milestones</h3>
                <ul className="space-y-1">
                  {g.milestones.map((m) => (
                    <MilestoneRow key={m.id} id={m.id} title={m.title} quarter={m.quarter} done={!!m.doneAt} current={m.quarter === thisQ} />
                  ))}
                </ul>
                <form action={addMilestone} className="mt-2 flex gap-2">
                  <input type="hidden" name="goalId" value={g.id} />
                  <input name="title" className="input" placeholder="Add a milestone" />
                  <select name="quarter" className="input w-28" defaultValue={thisQ}>
                    {[thisQ, nextQ].map((q) => (
                      <option key={q}>{q}</option>
                    ))}
                  </select>
                  <button className="btn">Add</button>
                </form>
              </div>
              <div>
                <h3 className="h2 mb-1">Active items ({g.items.length})</h3>
                <div className="divide-y divide-line">
                  {g.items.map((i) => (
                    <ItemRow key={i.id} item={i} />
                  ))}
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
