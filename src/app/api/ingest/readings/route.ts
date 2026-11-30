// The readings library, filled in by Claude once a semester: Neil hands Claude the course PDFs,
// Claude matches each to its syllabus reading task, writes an abstract, stars the ones that match
// his research interests, and sends it all here. PDFs go to ./pdf. Bearer INGEST_TOKEN, as for Granola.
//
//   GET                       reading tasks (to match PDFs against) and the readings already stored
//   POST {"readings":[...]}   create or update readings by key
//   DELETE ?key=...           remove a reading and its PDF

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { ingestDenied } from "@/lib/ingestAuth";
import { blobConfigured, blobEnvNames, deleteParts } from "@/lib/services/readingFiles";
import { courseFromNotes, isReadingTask } from "@/lib/readings";

export const dynamic = "force-dynamic";

const ReadingKey = z.string().regex(/^[a-z0-9][a-z0-9-]{1,79}$/, "lowercase letters, digits and dashes");

const Body = z.object({
  readings: z
    .array(
      z.object({
        key: ReadingKey,
        itemId: z.string().min(1).max(100).nullish(),
        title: z.string().min(1).max(400),
        authors: z.string().max(400).nullish(),
        year: z.number().int().min(1800).max(2100).nullish(),
        course: z.string().max(200).nullish(),
        journal: z.string().max(200).nullish(),
        role: z.enum(["required", "recommended"]).nullish(),
        abstract: z.string().max(4000).nullish(),
        // Omit to leave as is; null to clear.
        star: z.object({ theme: z.string().min(1).max(120), reason: z.string().max(400).optional() }).nullish(),
        pages: z.number().int().min(1).max(5000).nullish(),
      }),
    )
    .max(200),
});

export async function GET(req: Request) {
  const denied = ingestDenied(req);
  if (denied) return denied;
  const [items, readings] = await Promise.all([
    prisma.item.findMany({
      where: { status: { not: "dismissed" } },
      select: { id: true, title: true, deadline: true, status: true, notes: true, sourceRef: true },
      orderBy: { deadline: "asc" },
    }),
    prisma.reading.findMany({ orderBy: { createdAt: "asc" } }),
  ]);
  const byItem = new Map(readings.filter((r) => r.itemId).map((r) => [r.itemId!, r]));
  const summary = (r: (typeof readings)[number]) => ({
    key: r.key,
    itemId: r.itemId,
    title: r.title,
    authors: r.authors,
    year: r.year,
    hasAbstract: !!r.abstract,
    starTheme: r.starTheme,
    hasPdf: r.pdfReady,
  });
  return Response.json({
    blobConfigured: blobConfigured(),
    ...(!blobConfigured() && { blobEnv: blobEnvNames() }),
    tasks: items
      .filter((i) => isReadingTask(i) || byItem.has(i.id))
      .map((i) => ({
        itemId: i.id,
        title: i.title,
        deadline: i.deadline,
        status: i.status,
        course: courseFromNotes(i.notes),
        reading: byItem.has(i.id) ? summary(byItem.get(i.id)!) : null,
      })),
    readings: readings.map(summary),
  });
}

export async function POST(req: Request) {
  const denied = ingestDenied(req);
  if (denied) return denied;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "bad request", issues: parsed.error.issues }, { status: 400 });

  const results: { key: string; result: "created" | "updated" | "error"; error?: string }[] = [];
  for (const r of parsed.data.readings) {
    if (r.itemId) {
      const item = await prisma.item.findUnique({ where: { id: r.itemId }, select: { id: true } });
      if (!item) {
        results.push({ key: r.key, result: "error", error: `no item ${r.itemId}` });
        continue;
      }
      const holder = await prisma.reading.findUnique({ where: { itemId: r.itemId }, select: { key: true } });
      if (holder && holder.key !== r.key) {
        results.push({ key: r.key, result: "error", error: `item already linked to reading ${holder.key}` });
        continue;
      }
    }
    const existing = await prisma.reading.findUnique({ where: { key: r.key }, select: { id: true, starRemoved: true } });
    const data = {
      title: r.title.trim(),
      ...(r.itemId !== undefined && { itemId: r.itemId }),
      ...(r.authors !== undefined && { authors: r.authors }),
      ...(r.year !== undefined && { year: r.year }),
      ...(r.course !== undefined && { course: r.course }),
      ...(r.journal !== undefined && { journal: r.journal }),
      ...(r.role !== undefined && { role: r.role }),
      ...(r.abstract !== undefined && { abstract: r.abstract }),
      ...(r.pages !== undefined && { pages: r.pages }),
      ...(r.star !== undefined && !existing?.starRemoved && { starTheme: r.star?.theme ?? null, starReason: r.star?.reason ?? null }),
    };
    if (existing) {
      await prisma.reading.update({ where: { key: r.key }, data });
      results.push({ key: r.key, result: "updated" });
    } else {
      await prisma.reading.create({ data: { key: r.key, ...data } });
      results.push({ key: r.key, result: "created" });
    }
  }
  if (results.some((r) => r.result !== "error")) revalidatePath("/", "layout");
  return Response.json({ results });
}

export async function DELETE(req: Request) {
  const denied = ingestDenied(req);
  if (denied) return denied;
  const key = new URL(req.url).searchParams.get("key") ?? "";
  const reading = await prisma.reading.findUnique({ where: { key } });
  if (!reading) return Response.json({ error: "not found" }, { status: 404 });
  await deleteParts(reading.pdfParts);
  await prisma.reading.delete({ where: { key } });
  revalidatePath("/", "layout");
  return Response.json({ deleted: key });
}
