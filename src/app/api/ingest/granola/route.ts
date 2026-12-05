// Receives meeting to-dos pushed by the daily Claude sync (Granola -> Triage).
// Protected by a shared secret: Authorization: Bearer <INGEST_TOKEN>.

import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { todayStr } from "@/lib/dates";
import { horizonForDeadline } from "@/lib/horizon";
import { guessSize } from "@/lib/services/notes";
import { areaGoalIds } from "@/lib/areaGoals";
import { MEETING_DEADLINE_AREAS, meetingDateFromNotes, meetingWeekDeadline } from "@/lib/meetingDeadline";

export const dynamic = "force-dynamic";

/** Meetings in this area are never imported. */
const SKIP_AREA = "origin-social";

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Body = z.object({
  meetings: z
    .array(
      z.object({
        id: z.string().min(1).max(200),
        title: z.string().min(1).max(300),
        date: Day,
        area: z.string().max(100).optional(),
        url: z.string().url().max(500).optional(),
        items: z
          .array(
            z.object({
              title: z.string().min(1).max(300),
              deadline: Day.nullish(),
              size: z.enum(["XS", "S", "M", "L"]).nullish(),
              note: z.string().max(2000).nullish(),
            }),
          )
          .max(50),
      }),
    )
    .max(100),
});

/** "ok", or why the request was refused. Never reveals the token itself. */
function checkAuth(req: Request): "ok" | "no_header" | "mismatch" {
  const token = (process.env.INGEST_TOKEN ?? "").trim();
  const raw = req.headers.get("authorization");
  if (!raw || !raw.trim()) return "no_header";
  const given = raw.trim().replace(/^(Bearer\s+)+/i, "").trim();
  if (token.length < 24) return "mismatch";
  const a = Buffer.from(given);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b) ? "ok" : "mismatch";
}

function unauthorized(req: Request): Response | null {
  const r = checkAuth(req);
  if (r === "ok") return null;
  const hint = r === "no_header" ? "no Authorization header arrived" : "Authorization header does not match INGEST_TOKEN";
  return Response.json({ error: "unauthorized", reason: r, hint }, { status: 401 });
}

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
}

/** Meeting ids already imported in the last N days (default 30), so a sync can skip them. */
export async function GET(req: Request) {
  if (!process.env.INGEST_TOKEN) return Response.json({ error: "INGEST_TOKEN is not set" }, { status: 503 });
  const denied = unauthorized(req);
  if (denied) return denied;
  const days = Math.min(365, Math.max(1, Number(new URL(req.url).searchParams.get("days")) || 30));
  const rows = await prisma.item.findMany({
    where: { source: "granola", sourceRef: { startsWith: "granola:" }, createdAt: { gte: new Date(Date.now() - days * 86400000) } },
    select: { sourceRef: true },
  });
  const ids = [...new Set(rows.map((r) => r.sourceRef!.split(":")[1]))];
  // version: which commit is live, so a deploy can be confirmed from outside.
  return Response.json({ meetingIds: ids, version: process.env.VERCEL_GIT_COMMIT_SHA ?? null });
}

export async function POST(req: Request) {
  if (!process.env.INGEST_TOKEN) return Response.json({ error: "INGEST_TOKEN is not set" }, { status: 503 });
  const denied = unauthorized(req);
  if (denied) return denied;

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "bad request", issues: parsed.error.issues }, { status: 400 });

  const areas = await prisma.area.findMany({ where: { archivedAt: null } });
  const fallback = areas.find((a) => a.slug === "life") ?? areas[0];
  if (!fallback) return Response.json({ error: "no areas configured" }, { status: 500 });
  const today = todayStr();
  const areaGoal = areaGoalIds(areas, await prisma.goal.findMany({ select: { id: true, short: true } }));

  let created = 0;
  let skipped = 0;
  for (const m of parsed.data.meetings) {
    // Origin Social meeting to-dos go to Neil's product log, not Becoming (Neil, 2026-12-04).
    if (m.area === SKIP_AREA) {
      skipped += m.items.length;
      continue;
    }
    const area = areas.find((a) => a.slug === m.area) ?? fallback;
    for (const it of m.items) {
      const sourceRef = `granola:${m.id}:${slugify(it.title)}`;
      const exists = await prisma.item.findFirst({ where: { source: "granola", sourceRef } });
      if (exists) {
        skipped++;
        continue;
      }
      // Work to-dos without a date are tentatively due the week of the meeting, so they don't drift into "later".
      const deadline = it.deadline ?? (MEETING_DEADLINE_AREAS.includes(area.slug) ? meetingWeekDeadline(m.date, today) : null);
      const notes = [`From meeting: ${m.title} (${m.date})`, it.note ?? null, m.url ?? null].filter(Boolean).join("\n");
      await prisma.item.create({
        data: {
          title: it.title,
          size: it.size ?? guessSize(it.title),
          areaId: area.id,
          goalId: areaGoal[area.id] ?? null,
          deadline,
          horizon: deadline ? horizonForDeadline(deadline, today) : "month",
          source: "granola",
          sourceRef,
          notes,
          status: "inbox",
        },
      });
      created++;
    }
  }
  if (created) {
    revalidatePath("/", "layout");
  }
  return Response.json({ created, skipped });
}

/**
 * Dismiss untriaged items from one source (e.g. a bad syllabus import): DELETE ?source=syllabus
 * Narrow it to some meetings with &meetings=<granola id>,<granola id> (and &since=YYYY-MM-DD for items
 * imported on or after that day). Items Neil already placed on a day are left alone in that case.
 */
export async function DELETE(req: Request) {
  if (!process.env.INGEST_TOKEN) return Response.json({ error: "INGEST_TOKEN is not set" }, { status: 503 });
  const denied = unauthorized(req);
  if (denied) return denied;
  const source = new URL(req.url).searchParams.get("source");
  if (!source || !["syllabus", "granola"].includes(source)) return Response.json({ error: "source must be syllabus or granola" }, { status: 400 });
  const params = new URL(req.url).searchParams;
  const meetings = (params.get("meetings") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (meetings.length) {
    const since = params.get("since");
    if (since && !/^\d{4}-\d{2}-\d{2}$/.test(since)) return Response.json({ error: "since must be YYYY-MM-DD" }, { status: 400 });
    const items = await prisma.item.findMany({
      where: {
        status: "inbox",
        source,
        scheduledDay: null,
        weekOf: null,
        OR: meetings.map((id) => ({ sourceRef: { startsWith: `granola:${id}:` } })),
        ...(since ? { createdAt: { gte: new Date(`${since}T00:00:00Z`) } } : {}),
      },
      select: { id: true, title: true },
    });
    if (items.length) {
      await prisma.item.updateMany({ where: { id: { in: items.map((i) => i.id) } }, data: { status: "dismissed" } });
      revalidatePath("/", "layout");
    }
    return Response.json({ dismissed: items.length, titles: items.map((i) => i.title) });
  }
  const r = await prisma.item.updateMany({ where: { status: "inbox", source }, data: { status: "dismissed" } });
  if (r.count) revalidatePath("/", "layout");
  return Response.json({ dismissed: r.count });
}

const Patch = z.object({
  find: z.string().min(3).max(100),
  replace: z.string().max(100).optional(),
  deadline: Day.nullable().optional(),
  dismiss: z.literal(true).optional(),
  unplace: z.literal(true).optional(),
});

/**
 * Bulk fix across open items whose title contains `find` (case-insensitive, literal text):
 * {"find":" with Kassy","replace":""} edits titles; {"find":"Read Fazio","deadline":"2026-12-04"} sets the due date;
 * {"find":"...","dismiss":true} drops the matching items; {"find":"...","deadline":null} clears the due date;
 * {"find":"...","unplace":true} takes the items off their day and back to Triage.
 */
export async function PATCH(req: Request) {
  if (!process.env.INGEST_TOKEN) return Response.json({ error: "INGEST_TOKEN is not set" }, { status: 503 });
  const denied = unauthorized(req);
  if (denied) return denied;
  const parsed = Patch.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "bad request" }, { status: 400 });
  const { find, replace, deadline, dismiss, unplace } = parsed.data;
  const pattern = new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
  const items = await prisma.item.findMany({ where: { status: { in: ["inbox", "active"] }, title: { contains: find.trim(), mode: "insensitive" } } });
  const today = todayStr();
  const changed: string[] = [];
  for (const it of items) {
    const data: { title?: string; deadline?: string | null; horizon?: string; status?: string; scheduledDay?: null; rolledFrom?: null } = {};
    if (dismiss) data.status = "dismissed";
    if (unplace && it.scheduledDay) {
      data.scheduledDay = null;
      data.rolledFrom = null;
    }
    if (deadline === null && it.deadline) {
      data.deadline = null;
      data.horizon = "month";
    }
    if (replace !== undefined) {
      const title = it.title.replace(pattern, replace).replace(/\s{2,}/g, " ").trim();
      if (title && title !== it.title) data.title = title;
    }
    if (deadline && deadline !== it.deadline) {
      data.deadline = deadline;
      data.horizon = horizonForDeadline(deadline, today);
    }
    if (Object.keys(data).length) {
      await prisma.item.update({ where: { id: it.id }, data });
      changed.push(data.title ?? it.title);
    }
  }
  if (changed.length) revalidatePath("/", "layout");
  return Response.json({ changed });
}

/** One-off: give undated meeting to-dos in work areas the Friday of their meeting's week. PUT ?backfill=meeting-deadlines */
export async function PUT(req: Request) {
  if (!process.env.INGEST_TOKEN) return Response.json({ error: "INGEST_TOKEN is not set" }, { status: 503 });
  const denied = unauthorized(req);
  if (denied) return denied;
  if (new URL(req.url).searchParams.get("backfill") !== "meeting-deadlines") return Response.json({ error: "unknown backfill" }, { status: 400 });
  const today = todayStr();
  const items = await prisma.item.findMany({
    where: { status: { in: ["inbox", "active"] }, deadline: null, source: "granola", area: { slug: { in: MEETING_DEADLINE_AREAS } } },
  });
  const changed: string[] = [];
  for (const it of items) {
    const met = meetingDateFromNotes(it.notes);
    if (!met) continue;
    const deadline = meetingWeekDeadline(met, today);
    await prisma.item.update({ where: { id: it.id }, data: { deadline, horizon: horizonForDeadline(deadline, today) } });
    changed.push(`${it.title} -> ${deadline}`);
  }
  if (changed.length) revalidatePath("/", "layout");
  return Response.json({ changed });
}
