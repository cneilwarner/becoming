import Link from "next/link";
import { prisma } from "@/lib/db";
import { fmtShort, todayStr } from "@/lib/dates";
import { byline } from "@/lib/readings";

type Row = Awaited<ReturnType<typeof load>>[number];

function load() {
  return prisma.reading.findMany({
    include: { item: { select: { deadline: true, status: true } } },
    orderBy: [{ item: { deadline: "asc" } }, { title: "asc" }],
  });
}

export default async function ReadingsPage() {
  const today = todayStr();
  const readings = await load();
  const isDone = (r: Row) => r.item?.status === "done";
  const deep = readings.filter((r) => r.starTheme && !isDone(r));
  const courses = new Map<string, Row[]>();
  for (const r of readings) {
    const c = r.course?.trim() || "Other";
    courses.set(c, [...(courses.get(c) ?? []), r]);
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <header>
        <div className="text-sm text-muted">Readings</div>
        <h1 className="h1">Library</h1>
      </header>

      {readings.length === 0 && (
        <div className="card p-6 text-muted">
          No readings yet. At the start of a semester, give Claude the course PDFs and it fills this in.
        </div>
      )}

      {deep.length > 0 && (
        <section className="card card-focus rounded-xl p-6">
          <h2 className="h2">Worth a deep read</h2>
          <ul className="mt-4 space-y-5">
            {deep.map((r) => (
              <li key={r.id}>
                <Link href={`/readings/${r.id}`} className="group block">
                  <div className="font-serif text-2xl leading-snug group-hover:underline">
                    <span className="mr-2 text-accent" aria-hidden>★</span>
                    {r.title}
                  </div>
                  <div className="mt-1 text-sm text-muted">
                    {r.starTheme}
                    {r.item?.deadline && <> · due {fmtShort(r.item.deadline)}</>}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {[...courses.entries()].map(([course, rows]) => (
        <section key={course}>
          <h2 className="h2">{course}</h2>
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {rows.map((r) => {
              const by = byline(r);
              const due = r.item?.deadline;
              return (
                <li key={r.id}>
                  <Link href={`/readings/${r.id}`} className={`flex items-baseline gap-3 py-3 hover:text-accent ${isDone(r) ? "opacity-55" : ""}`}>
                    <span className="w-4 shrink-0 text-accent" aria-label={r.starTheme ? "Worth a deep read" : undefined}>
                      {r.starTheme ? "★" : ""}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="font-medium">{r.title}</span>
                      {by && <span className="ml-2 text-sm text-muted">{by}</span>}
                    </span>
                    <span className="shrink-0 text-sm text-muted">
                      {isDone(r) ? "read" : due ? (due < today ? `was due ${fmtShort(due)}` : `due ${fmtShort(due)}`) : ""}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
