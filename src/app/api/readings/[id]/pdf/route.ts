// Streams a reading's PDF to the signed-in owner, for the in-app viewer.

import { requireOwner } from "@/auth";
import { prisma } from "@/lib/db";
import { openPdf } from "@/lib/services/readingFiles";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireOwner();
  } catch {
    return new Response("Not signed in", { status: 401 });
  }
  const { id } = await params;
  const reading = await prisma.reading.findUnique({ where: { id } });
  if (!reading?.pdfReady || !reading.pdfParts.length) return new Response("No PDF", { status: 404 });
  const stream = await openPdf(reading.pdfParts);
  if (!stream) return new Response("PDF missing from storage", { status: 502 });
  const name = `${reading.key}.pdf`;
  return new Response(stream, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${name}"`,
      "Cache-Control": "private, max-age=3600",
    },
  });
}
