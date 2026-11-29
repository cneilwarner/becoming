import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { fmtShort } from "@/lib/dates";
import { byline } from "@/lib/readings";

export default async function ReadingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await prisma.reading.findUnique({ where: { id }, include: { item: { select: { id: true, deadline: true, status: true } } } });
  if (!r) notFound();
  const by = byline(r);
  const pdf = r.pdfReady ? `/api/readings/${r.id}/pdf` : null;
  const meta = [by, r.course, r.pages ? `${r.pages} pages` : null, r.item?.deadline ? `due ${fmtShort(r.item.deadline)}` : null].filter(Boolean);

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <Link href="/readings" className="text-sm text-muted hover:text-accent">← Library</Link>
        <h1 className="h1 max-w-4xl leading-tight">{r.title}</h1>
        {meta.length > 0 && <div className="text-sm text-muted">{meta.join(" · ")}</div>}
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        <aside className="space-y-4">
          {r.starTheme && (
            <div className="card card-focus rounded-xl p-5">
              <div className="h2">Worth a deep read</div>
              <div className="mt-2 font-serif text-xl leading-snug">
                <span className="mr-1.5 text-accent" aria-hidden>★</span>
                {r.starTheme}
              </div>
              {r.starReason && <p className="mt-2 text-sm text-muted">{r.starReason}</p>}
            </div>
          )}
          {r.abstract ? (
            <div>
              <div className="h2">Abstract</div>
              <p className="mt-2 text-[15px] leading-relaxed whitespace-pre-line">{r.abstract}</p>
            </div>
          ) : (
            <p className="text-sm text-muted">No abstract yet.</p>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            {pdf && (
              <a href={pdf} target="_blank" rel="noreferrer" className="btn">
                Open full screen
              </a>
            )}
            {r.item && (
              <Link href={`/items/${r.item.id}`} className="btn">
                {r.item.status === "done" ? "Task (done)" : "Task"}
              </Link>
            )}
          </div>
        </aside>

        {pdf ? (
          <iframe
            src={pdf}
            title={`PDF: ${r.title}`}
            className="h-[80vh] w-full rounded-md border border-line bg-panel lg:h-[calc(100vh-10rem)]"
          />
        ) : (
          <div className="card flex min-h-[40vh] items-center justify-center p-6 text-center text-muted">
            The PDF hasn&apos;t been added yet.
          </div>
        )}
      </div>
    </div>
  );
}
