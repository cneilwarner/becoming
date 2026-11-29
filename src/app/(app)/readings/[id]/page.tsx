import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { fmtShort, todayStr } from "@/lib/dates";
import { byline } from "@/lib/readings";
import { ReadingDoneButton } from "@/components/ReadingDoneButton";

/**
 * Reader layout: the paper fills the screen and is the focal point. A narrow rail on the
 * left holds what you need before and while reading: title, why it's starred, the abstract.
 */
export default async function ReadingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await prisma.reading.findUnique({ where: { id }, include: { item: { select: { id: true, deadline: true, status: true } } } });
  if (!r) notFound();
  const today = todayStr();
  const by = byline(r);
  const pdf = r.pdfReady ? `/api/readings/${r.id}/pdf` : null;
  const done = r.item?.status === "done";
  const due = r.item?.deadline;
  const dueText = done ? null : due ? (due < today ? `Was due ${fmtShort(due)}` : due === today ? "Due today" : `Due ${fmtShort(due)}`) : null;

  return (
    <div className="grid gap-6 lg:grid-cols-[19rem_minmax(0,1fr)] lg:gap-8">
      <aside className="space-y-6 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:self-start lg:overflow-y-auto lg:pr-1">
        <Link href="/readings" className="text-sm text-muted hover:text-accent">
          ← Library
        </Link>

        <header className="space-y-2">
          <h1 className="font-serif text-[1.85rem] leading-[1.15] font-medium tracking-tight">{r.title}</h1>
          {by && <div className="text-[15px] text-ink/80">{by}</div>}
          <div className="text-sm text-muted">
            {[r.course, r.pages ? `${r.pages} pages` : null].filter(Boolean).join(" · ")}
          </div>
        </header>

        {(dueText || r.item) && (
          <div className="flex flex-wrap items-center gap-3">
            {r.item && <ReadingDoneButton itemId={r.item.id} done={done} />}
            {dueText && <span className={`text-sm ${due && due <= today ? "font-medium text-warn" : "text-muted"}`}>{dueText}</span>}
          </div>
        )}

        {r.starTheme && (
          <div className="card card-focus rounded-xl p-5">
            <div className="h2">Worth a deep read</div>
            <div className="mt-2 font-serif text-xl leading-snug">
              <span className="mr-1.5 text-accent" aria-hidden>
                ★
              </span>
              {r.starTheme}
            </div>
            {r.starReason && <p className="mt-2 text-sm leading-relaxed text-muted">{r.starReason}</p>}
          </div>
        )}

        <section>
          <div className="h2">Abstract</div>
          {r.abstract ? (
            <p className="mt-2 text-[15px] leading-relaxed text-ink/85">{r.abstract}</p>
          ) : (
            <p className="mt-2 text-sm text-muted">No abstract yet.</p>
          )}
        </section>

        {pdf && (
          <a href={pdf} target="_blank" rel="noreferrer" className="inline-block text-sm text-muted hover:text-accent">
            Open in a new tab ↗
          </a>
        )}
      </aside>

      {pdf ? (
        // The fragment hides the browser viewer's thumbnail panel and fits pages to the width.
        <iframe
          src={`${pdf}#navpanes=0&view=FitH`}
          title={`PDF: ${r.title}`}
          className="h-[85vh] w-full rounded-lg bg-[#525659] shadow-sm lg:sticky lg:top-6 lg:h-[calc(100vh-3rem)]"
        />
      ) : (
        <div className="card flex min-h-[40vh] items-center justify-center p-6 text-center text-muted">
          The PDF hasn&apos;t been added yet.
        </div>
      )}
    </div>
  );
}
