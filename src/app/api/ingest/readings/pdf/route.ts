// Upload a reading's PDF: PUT ?key=<reading key>&part=0&of=1 with the raw PDF bytes as the body
// (Content-Type: application/pdf). Vercel caps a request at ~4.5 MB, so a bigger file is split
// into pieces of at most 4 MB and sent in order, part=0..of-1. Part 0 replaces any earlier PDF.

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { ingestDenied } from "@/lib/ingestAuth";
import { PART_LIMIT, blobConfigured, deleteParts, savePart } from "@/lib/services/readingFiles";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function PUT(req: Request) {
  const denied = ingestDenied(req);
  if (denied) return denied;
  if (!blobConfigured()) {
    return Response.json({ error: "no Blob store: BLOB_READ_WRITE_TOKEN is not set in Vercel" }, { status: 503 });
  }
  const q = new URL(req.url).searchParams;
  const key = q.get("key") ?? "";
  const part = Number(q.get("part") ?? "0");
  const of = Number(q.get("of") ?? "1");
  if (!Number.isInteger(part) || !Number.isInteger(of) || of < 1 || of > 50 || part < 0 || part >= of) {
    return Response.json({ error: "part and of must be whole numbers with 0 <= part < of <= 50" }, { status: 400 });
  }
  const reading = await prisma.reading.findUnique({ where: { key } });
  if (!reading) return Response.json({ error: `no reading with key ${key}; POST it first` }, { status: 404 });

  const bytes = await req.arrayBuffer();
  if (!bytes.byteLength) return Response.json({ error: "empty body" }, { status: 400 });
  if (bytes.byteLength > PART_LIMIT) return Response.json({ error: `part is over ${PART_LIMIT} bytes; split it` }, { status: 413 });
  if (part === 0 && Buffer.from(bytes.slice(0, 5)).toString("latin1") !== "%PDF-") {
    return Response.json({ error: "not a PDF (part 0 must start with %PDF-)" }, { status: 400 });
  }
  if (part > 0 && reading.pdfParts.length !== part) {
    return Response.json({ error: `expected part ${reading.pdfParts.length}, got ${part}; start again from part 0` }, { status: 409 });
  }

  const pathname = await savePart(key, part, bytes);
  const complete = part === of - 1;
  if (part === 0) {
    await deleteParts(reading.pdfParts);
    await prisma.reading.update({ where: { key }, data: { pdfParts: [pathname], pdfSize: bytes.byteLength, pdfReady: complete } });
  } else {
    await prisma.reading.update({
      where: { key },
      data: { pdfParts: { push: pathname }, pdfSize: (reading.pdfSize ?? 0) + bytes.byteLength, pdfReady: complete },
    });
  }
  if (complete) revalidatePath("/", "layout");
  return Response.json({ key, part, of, complete });
}
