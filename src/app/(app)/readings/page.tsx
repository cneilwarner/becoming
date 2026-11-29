import Link from "next/link";
import { prisma } from "@/lib/db";
import { fmtShort, todayStr } from "@/lib/dates";
import { cite, isRead, journalShort, shortTitle } from "@/lib/readings";

type Row = Awaited<ReturnType<typeof load>>[number];

function load() {
  return prisma.reading.findMany({ include: { item: { select: { deadline: true, status: true } } } });
}

const isDone = (r: Row) => isRead(r);
const sortKey = (r: Row) => `${(r.authors ?? r.title).toLowerCase()} ${r.year ?? ""}`;

function dueLabel(due: string, today: string): string {
  if (due < today) return `was due ${fmtShort(due)}`;
  if (due === today) return "due today";
  return `due ${fmtShort(due)}`;
}

/**
 * One place for the eye to land (the next reading due), then the starred papers as small
 * cards, then the whole library as a quiet, scannable list cited the way class cites them.
 */
const FILTERS = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "read", label: "Read" },
] as const;

export default async function ReadingsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show: showParam } = await searchParams;
  const show = FILTERS.some((f) => f.key === showParam) ? showParam! : "all";
  const today = todayStr();
  const readings = await load();
  const upcoming = readings
    .filter((r) => r.item?.deadline && !isDone(r))
    .sort((a, b) => a.item!.deadline!.localeCompare(b.item!.deadline!));
  const [next, ...later] = upcoming;
  const deep = readings.filter((r) => r.starTheme).sort((a, b) => Number(isDone(a)) - Number(isDone(b)) || sortKey(a).localeCompare(sortKey(b)));
  const all = [...readings]
    .filter((r) => show === "all" || (show === "read") === isDone(r))
    .sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
  const counts = { all: readings.length, read: readings.filter(isDone).length, unread: readings.filter((r) => !isDone(r)).length };
  const readCount = readings.filter(isDone).length;

  return (
    <div className="mx-auto max-w-5xl space-y-10">
      <header>
        <div className="text-sm text-muted">Readings</div>
        <h1 className="h1">Library</h1>
        {readings.length > 0 && (
          <div className="mt-1 text-sm text-muted">
            {readings.length} papers · {deep.length} starred{readCount ? ` · ${readCount} read` : ""}
          </div>
        )}
      </header>

      {readings.length === 0 && (
        <div className="card p-6 text-muted">
          No readings yet. At the start of a semester, give Claude the course PDFs and it fills this in.
        </div>
      )}

      {next && (
        <section className="card card-focus rounded-xl p-6 md:p-8">
          <div className="h2">Up next · {dueLabel(next.item!.deadline!, today)}</div>
          <Link href={`/readings/${next.id}`} className="group mt-3 block">
            <div className="font-serif text-3xl leading-tight group-hover:underline md:text-[2.1rem]">
              {next.starTheme && (
                <span className="mr-2 text-accent" aria-label="Worth a deep read">
                  ★
                </span>
              )}
              {shortTitle(next.title)}
            </div>
            <div className="mt-1.5 text-muted">
              {cite(next)}
              {next.pages ? ` · ${next.pages} pages` : ""}
            </div>
          </Link>
          {later.length > 0 && (
            <ul className="mt-6 space-y-2 border-t border-line pt-4 text-sm">
              {later.map((r) => (
                <li key={r.id}>
                  <Link href={`/readings/${r.id}`} className="flex items-baseline gap-3 hover:text-accent">
                    <span className="w-24 shrink-0 text-muted">{dueLabel(r.item!.deadline!, today).replace(/^due /, "")}</span>
                    <span className="min-w-0 truncate">
                      <span className="font-medium">{cite(r)}</span>
                      <span className="text-muted"> · {shortTitle(r.title)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {deep.length > 0 && (
        <section>
          <h2 className="h2">Worth a deep read</h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {deep.map((r) => (
              <li key={r.id}>
                <Link
                  href={`/readings/${r.id}`}
                  className={`card card-tint flex h-full flex-col rounded-lg p-4 transition hover:border-accent ${isDone(r) ? "opacity-55" : ""}`}
                >
                  <span className="font-serif text-lg leading-snug">
                    <span className="mr-1.5 text-accent" aria-hidden>
                      ★
                    </span>
                    {shortTitle(r.title)}
                  </span>
                  <span className="mt-auto pt-2 text-xs text-muted">{isDone(r) ? `${cite(r)} · read` : cite(r)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {readings.length > 0 && (
        <section>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="h2">All papers</h2>
            <nav className="flex gap-1.5" aria-label="Filter papers">
              {FILTERS.map((f) => (
                <Link
                  key={f.key}
                  href={f.key === "all" ? "/readings" : `/readings?show=${f.key}`}
                  scroll={false}
                  className={`rounded-full px-3 py-1 text-sm transition ${
                    show === f.key ? "bg-accent text-on-accent" : "border border-line text-muted hover:border-accent hover:text-accent"
                  }`}
                >
                  {f.label} <span className="opacity-70">{counts[f.key]}</span>
                </Link>
              ))}
            </nav>
          </div>
          {all.length === 0 ? (
            <p className="mt-4 text-sm text-muted">{show === "read" ? "Nothing marked read yet." : "Everything's read."}</p>
          ) : (
            <ul className="mt-3 divide-y divide-line border-y border-line">
              {all.map((r) => {
                const due = r.item?.deadline;
                const dueText = !isDone(r) && due ? dueLabel(due, today) : null;
                return (
                  <li key={r.id}>
                    <Link
                      href={`/readings/${r.id}`}
                      className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 py-3 hover:text-accent md:grid-cols-[13.5rem_minmax(0,1fr)_11rem_auto] md:items-baseline"
                    >
                      <span className="font-medium">
                        {cite(r)}
                        {r.starTheme && (
                          <span className="ml-1.5 text-accent" aria-label="Worth a deep read">
                            ★
                          </span>
                        )}
                      </span>
                      <span className="col-span-2 min-w-0 text-sm text-ink/80 md:col-span-1">{shortTitle(r.title)}</span>
                      <span className="col-span-2 min-w-0 truncate text-xs text-muted italic md:col-span-1" title={r.journal ?? undefined}>
                        {journalShort(r.journal) ?? ""}
                      </span>
                      <span className="col-start-2 row-start-1 text-right text-xs text-muted md:col-start-auto md:row-start-auto">
                        {dueText ?? ""}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
