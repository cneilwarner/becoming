import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { ItemForm } from "@/components/ItemForm";
import { DeleteItemButton } from "@/components/DeleteItemButton";
import { fmtShort } from "@/lib/dates";

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [item, areas, goals] = await Promise.all([
    prisma.item.findUnique({ where: { id }, include: { reading: { select: { id: true, starTheme: true, pdfReady: true } } } }),
    prisma.area.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.goal.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);
  if (!item) notFound();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <header className="flex items-end justify-between">
        <div>
          <div className="text-sm text-muted">
            Item · from {item.source} · added {fmtShort(item.createdAt.toISOString().slice(0, 10))}
          </div>
          <h1 className="h1">{item.title}</h1>
        </div>
        <DeleteItemButton id={item.id} />
      </header>
      {item.reading && (
        <Link href={`/readings/${item.reading.id}`} className="card card-tint flex items-center justify-between gap-3 rounded-xl px-5 py-4 hover:border-accent">
          <span>
            {item.reading.starTheme && <span className="mr-1.5 text-accent">★</span>}
            <span className="font-medium">{item.reading.pdfReady ? "Open the reading" : "See the abstract"}</span>
            {item.reading.starTheme && <span className="ml-2 text-sm text-muted">Worth a deep read: {item.reading.starTheme}</span>}
          </span>
          <span className="text-accent" aria-hidden>→</span>
        </Link>
      )}
      <ItemForm item={item} areas={areas} goals={goals} back="/plan" />
    </div>
  );
}
