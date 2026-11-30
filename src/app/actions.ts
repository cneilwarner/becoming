"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireOwner, signIn, signOut } from "@/auth";
import { addDays, todayStr, weekStart } from "@/lib/dates";
import { parseQuickAdd } from "@/lib/quickadd";
import { horizonForDeadline, promotedHorizon, type Horizon } from "@/lib/horizon";
import { extractActionItems, getNotesProvider } from "@/lib/services/notes";
import { getSyllabusExtractor } from "@/lib/services/syllabus";
import { areaGoalIds } from "@/lib/areaGoals";

function refresh() {
  revalidatePath("/", "layout");
}

function str(fd: FormData, key: string): string | null {
  const v = fd.get(key);
  return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
}

const SIZES = ["XS", "S", "M", "L"];

async function areaIdFor(slug: string | null): Promise<string> {
  const area =
    (slug && (await prisma.area.findUnique({ where: { slug } }))) ||
    (await prisma.area.findUnique({ where: { slug: "life" } })) ||
    (await prisma.area.findFirst());
  if (!area) throw new Error("No areas configured");
  return area.id;
}

function initialHorizon(deadline: string | null, scheduledDay: string | null, fallback: Horizon = "later"): Horizon {
  const today = todayStr();
  if (scheduledDay) return horizonForDeadline(scheduledDay, today);
  if (deadline) return horizonForDeadline(deadline, today);
  return fallback;
}

/** Natural-language deadline phrase ("Friday", "Dec 12") relative to a reference day. */
function parseDeadlineHint(hint: string | null, refDay: string): string | null {
  if (!hint) return null;
  return parseQuickAdd(`x by ${hint}`, refDay).deadline;
}

// ---------- Items ----------

export async function quickAdd(text: string) {
  await requireOwner();
  const today = todayStr();
  const p = parseQuickAdd(text, today);
  if (!p.title) return { ok: false as const, error: "Nothing to add" };
  const goal = p.goalShort ? await prisma.goal.findFirst({ where: { short: p.goalShort } }) : null;
  const areaId = await areaIdFor(p.areaSlug);
  // A new repeating to-do with no date is due one repeat from today, so it shows up in a week.
  if (p.repeatDays && !p.deadline && !p.scheduledDay) p.deadline = addDays(today, p.repeatDays);
  // GUESS: quick-add items are already decided by the user, so they skip triage.
  const item = await prisma.item.create({
    data: {
      title: p.title,
      size: p.size,
      minutes: p.minutes,
      repeatDays: p.repeatDays,
      areaId,
      scheduledDay: p.scheduledDay,
      deadline: p.deadline,
      horizon: initialHorizon(p.deadline, p.scheduledDay, "month"),
      goalId: goal?.id ?? (await areaGoalMap())[areaId] ?? null,
      source: "manual",
      status: "active",
    },
    include: { area: true },
  });
  refresh();
  return { ok: true as const, summary: `${item.title} · ${item.size} · ${item.area.name}${item.scheduledDay ? ` · ${item.scheduledDay}` : ""}${item.deadline ? ` · due ${item.deadline}` : ""}` };
}

export async function saveItem(fd: FormData) {
  await requireOwner();
  const id = str(fd, "id");
  const title = str(fd, "title");
  if (!title) return;
  const deadline = str(fd, "deadline");
  const scheduledDay = str(fd, "scheduledDay");
  const size = SIZES.includes(str(fd, "size") ?? "") ? str(fd, "size")! : "S";
  const hours = Number(str(fd, "hours"));
  const repeat = Number(str(fd, "repeatDays"));
  let horizon = (str(fd, "horizon") as Horizon) ?? initialHorizon(deadline, scheduledDay);
  horizon = promotedHorizon(horizon, deadline, todayStr());
  const data = {
    title,
    notes: str(fd, "notes"),
    areaId: str(fd, "areaId") ?? (await areaIdFor(null)),
    deadline,
    scheduledDay,
    size,
    minutes: size === "L" && hours > 0 ? Math.round(hours * 60) : null,
    repeatDays: repeat > 0 ? Math.round(repeat) : null,
    horizon,
    goalId: str(fd, "goalId"),
  };
  const status = str(fd, "status");
  if (id) {
    await prisma.item.update({
      where: { id },
      data: { ...data, ...(status ? { status, completedAt: status === "done" ? new Date() : null } : {}) },
    });
  } else {
    await prisma.item.create({ data: { ...data, source: "manual", status: status ?? "active" } });
  }
  refresh();
  const back = str(fd, "back");
  if (back && back.startsWith("/")) redirect(back);
}

export async function scheduleItem(id: string, day: string | null) {
  await requireOwner();
  const item = await prisma.item.findUniqueOrThrow({ where: { id } });
  const horizon = day ? promotedHorizon(item.horizon as Horizon, day, todayStr()) : item.horizon;
  await prisma.item.update({ where: { id }, data: { scheduledDay: day, horizon, rolledFrom: null } });
  refresh();
}

export async function setItemStatus(id: string, status: "active" | "done" | "dismissed" | "inbox") {
  await requireOwner();
  const item = await prisma.item.update({
    where: { id },
    data: { status, completedAt: status === "done" ? new Date() : null },
  });
  if (status === "done") await queueNextRepeat(item);
  // Dropping a split item drops its unfinished pieces on other days too.
  if (status === "dismissed") await prisma.item.updateMany({ where: { partOf: id, status: "active" }, data: { status } });
  refresh();
}

/**
 * A repeating to-do, once done, queues the next one: due the set number of days
 * after the day it was done, waiting for a day like any other to-do. Unticking
 * the done one takes the queued one back out.
 */
async function queueNextRepeat(item: { id: string; title: string; notes: string | null; areaId: string; size: string; minutes: number | null; repeatDays: number | null; goalId: string | null; partOf: string | null }) {
  const root = item.partOf ? await prisma.item.findUnique({ where: { id: item.partOf } }) : item;
  if (!root?.repeatDays) return;
  const ref = `repeat:${root.id}`;
  if (await prisma.item.findFirst({ where: { sourceRef: ref, status: { in: ["active", "inbox"] } } })) return;
  const deadline = addDays(todayStr(), root.repeatDays);
  await prisma.item.create({
    data: {
      title: root.title,
      notes: root.notes,
      areaId: root.areaId,
      size: root.size,
      minutes: root.minutes,
      repeatDays: root.repeatDays,
      deadline,
      horizon: horizonForDeadline(deadline, todayStr()),
      goalId: root.goalId,
      source: "repeat",
      sourceRef: ref,
      status: "active",
    },
  });
}

export async function deleteItem(id: string) {
  await requireOwner();
  await prisma.item.delete({ where: { id } });
  refresh();
}

/** Apply the low-energy suggestions from Today. */
export async function applyMoves(moves: { id: string; to: string | null }[]) {
  await requireOwner();
  for (const m of moves) await prisma.item.update({ where: { id: m.id }, data: { scheduledDay: m.to } });
  refresh();
}

// ---------- Triage sources ----------

export async function importFromGranola() {
  await requireOwner();
  const provider = getNotesProvider();
  const meetings = await provider.listRecentMeetings();
  let created = 0;
  for (const m of meetings) {
    const areaId = await areaIdFor(m.areaSlug);
    for (const p of extractActionItems(m.text, m.id)) {
      const exists = await prisma.item.findFirst({ where: { source: "granola", sourceRef: p.sourceRef } });
      if (exists) continue;
      const deadline = parseDeadlineHint(p.deadlineHint, m.date);
      await prisma.item.create({
        data: {
          title: p.title,
          size: p.size,
          areaId,
          deadline,
          horizon: initialHorizon(deadline, null, "month"),
          source: "granola",
          sourceRef: p.sourceRef,
          notes: `From meeting: ${m.title} (${m.date})`,
          status: "inbox",
        },
      });
      created++;
    }
  }
  refresh();
  return { created, meetings: meetings.length };
}

export async function importPastedNotes(fd: FormData) {
  await requireOwner();
  const text = str(fd, "notes");
  if (!text) return { created: 0 };
  const title = str(fd, "title") ?? "Pasted notes";
  const areaId = str(fd, "areaId") ?? (await areaIdFor(null));
  const ref = `paste-${Date.now()}`;
  const today = todayStr();
  const proposals = extractActionItems(text, ref);
  for (const p of proposals) {
    const deadline = parseDeadlineHint(p.deadlineHint, today);
    await prisma.item.create({
      data: {
        title: p.title,
        size: p.size,
        areaId,
        deadline,
        horizon: initialHorizon(deadline, null, "month"),
        source: "granola",
        sourceRef: p.sourceRef,
        notes: `From meeting: ${title} (${today})`,
        status: "inbox",
      },
    });
  }
  refresh();
  return { created: proposals.length };
}

async function pdfText(file: File): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
  const { text } = await extractText(pdf, { mergePages: false });
  return (Array.isArray(text) ? text : [text]).join("\n");
}

export async function importSyllabus(fd: FormData) {
  await requireOwner();
  const year = Number(str(fd, "year")) || Number(todayStr().slice(0, 4));
  const course = str(fd, "course") ?? "Columbia class";
  let text = str(fd, "text") ?? "";
  const file = fd.get("file");
  let fileNote = "";
  if (file instanceof File && file.size > 0) {
    try {
      text = `${text}\n${await pdfText(file)}`;
    } catch {
      fileNote = "Couldn't read text from that PDF. Paste the schedule section instead.";
    }
  }
  const ref = `syllabus-${Date.now()}`;
  const found = await getSyllabusExtractor().extract(text, { year, refPrefix: ref });
  const areaId = await areaIdFor("columbia");
  for (const d of found) {
    await prisma.item.create({
      data: {
        title: d.title,
        size: d.size,
        deadline: d.deadline,
        horizon: initialHorizon(d.deadline, null),
        areaId,
        source: "syllabus",
        sourceRef: d.sourceRef,
        notes: `${course} syllabus: "${d.line}"`,
        status: "inbox",
      },
    });
  }
  refresh();
  return { created: found.length, note: fileNote };
}

/** areaId -> goalId for areas that always serve one goal (Origin Social, Columbia). */
async function areaGoalMap(): Promise<Record<string, string>> {
  const [areas, goals] = await Promise.all([prisma.area.findMany(), prisma.goal.findMany({ select: { id: true, short: true } })]);
  return areaGoalIds(areas, goals);
}

export async function acceptAllInbox() {
  await requireOwner();
  for (const [areaId, goalId] of Object.entries(await areaGoalMap())) {
    await prisma.item.updateMany({ where: { status: "inbox", areaId, goalId: null }, data: { goalId } });
  }
  await prisma.item.updateMany({ where: { status: "inbox" }, data: { status: "active" } });
  refresh();
}

// ---------- Energy & routines ----------

export async function checkIn(level: "low" | "okay" | "high") {
  await requireOwner();
  const day = todayStr();
  await prisma.energyCheckin.upsert({ where: { day }, update: { level }, create: { day, level } });
  refresh();
}

/** Anchors are kept by default; this toggles a day to missed and back. */
export async function toggleAnchorMissed(routineId: string, day: string) {
  await requireOwner();
  const existing = await prisma.routineLog.findUnique({ where: { routineId_day: { routineId, day } } });
  if (existing?.status === "missed") await prisma.routineLog.delete({ where: { id: existing.id } });
  else
    await prisma.routineLog.upsert({
      where: { routineId_day: { routineId, day } },
      update: { status: "missed" },
      create: { routineId, day, status: "missed" },
    });
  refresh();
}

/** Ticks a routine off for the day, or unticks it. */
export async function toggleRoutineKept(routineId: string, day: string) {
  await requireOwner();
  const existing = await prisma.routineLog.findUnique({ where: { routineId_day: { routineId, day } } });
  if (existing?.status === "kept") await prisma.routineLog.delete({ where: { id: existing.id } });
  else
    await prisma.routineLog.upsert({
      where: { routineId_day: { routineId, day } },
      update: { status: "kept" },
      create: { routineId, day, status: "kept" },
    });
  refresh();
}

export async function placeQuota(routineId: string, day: string) {
  await requireOwner();
  await prisma.quotaPlacement.create({ data: { routineId, day, weekStart: weekStart(day) } });
  refresh();
}

export async function moveQuota(id: string, day: string | null) {
  await requireOwner();
  // *Many so a double click (the second call finds nothing) is harmless instead of a crash.
  if (!day) await prisma.quotaPlacement.deleteMany({ where: { id } });
  else await prisma.quotaPlacement.updateMany({ where: { id }, data: { day, weekStart: weekStart(day) } });
  refresh();
}

export async function setQuotaStatus(id: string, status: "planned" | "kept" | "missed") {
  await requireOwner();
  await prisma.quotaPlacement.updateMany({ where: { id }, data: { status } });
  refresh();
}

export async function saveRoutine(fd: FormData) {
  await requireOwner();
  const id = str(fd, "id");
  const kind = str(fd, "kind") === "quota" ? "quota" : "anchor";
  const days = fd.getAll("days").map(Number).filter((n) => n >= 0 && n <= 6);
  const data = {
    name: str(fd, "name") ?? "Routine",
    kind,
    startTime: kind === "anchor" ? str(fd, "startTime") : null,
    durationMin: Number(str(fd, "durationMin")) || 30,
    days: kind === "anchor" ? days : [0, 1, 2, 3, 4, 5, 6],
    timesPerWeek: kind === "quota" ? Number(str(fd, "timesPerWeek")) || 1 : null,
    areaId: str(fd, "areaId"),
  };
  if (id) await prisma.routine.update({ where: { id }, data });
  else await prisma.routine.create({ data: { ...data, sortOrder: 100 } });
  refresh();
}

export async function deleteRoutine(id: string) {
  await requireOwner();
  await prisma.routine.update({ where: { id }, data: { active: false } });
  refresh();
}

// ---------- Goals ----------

export async function saveGoal(fd: FormData) {
  await requireOwner();
  const id = str(fd, "id");
  const title = str(fd, "title");
  if (!id || !title) return;
  await prisma.goal.update({ where: { id }, data: { title, short: str(fd, "short") ?? undefined } });
  refresh();
}

export async function addMilestone(fd: FormData) {
  await requireOwner();
  const goalId = str(fd, "goalId");
  const title = str(fd, "title");
  const quarter = str(fd, "quarter");
  if (!goalId || !title || !quarter) return;
  await prisma.milestone.create({ data: { goalId, title, quarter } });
  refresh();
}

export async function toggleMilestone(id: string) {
  await requireOwner();
  const m = await prisma.milestone.findUniqueOrThrow({ where: { id } });
  await prisma.milestone.update({ where: { id }, data: { doneAt: m.doneAt ? null : new Date() } });
  refresh();
}

export async function deleteMilestone(id: string) {
  await requireOwner();
  await prisma.milestone.delete({ where: { id } });
  refresh();
}

// ---------- Settings & areas ----------

export async function saveSettings(fd: FormData) {
  await requireOwner();
  const num = (k: string) => {
    const raw = str(fd, k);
    const v = Number(raw);
    return raw !== null && Number.isFinite(v) ? v : undefined;
  };
  await prisma.settings.update({
    where: { id: 1 },
    data: {
      workStart: str(fd, "workStart") ?? undefined,
      workEnd: str(fd, "workEnd") ?? undefined,
      workDays: fd.getAll("workDays").map(Number),
      sundayPrepStart: str(fd, "sundayPrepStart") ?? undefined,
      sundayPrepEnd: str(fd, "sundayPrepEnd") ?? undefined,
      hardStop: str(fd, "hardStop") ?? undefined,
      windDownEnd: str(fd, "windDownEnd") ?? undefined,
      wakingHours: num("wakingHours"),
      workHours: num("workHours"),
      heavyMeetingHours: num("heavyMeetingHours"),
      lowEnergyFactor: num("lowEnergyFactor"),
      neglectDays: num("neglectDays"),
    },
  });
  refresh();
}

export async function setAreaArchived(id: string, archived: boolean) {
  await requireOwner();
  await prisma.area.update({ where: { id }, data: { archivedAt: archived ? new Date() : null } });
  refresh();
}

// ---------- Auth ----------

export async function signInWithGoogle() {
  await signIn("google", { redirectTo: "/" });
}

export async function signOutAction() {
  await signOut({ redirectTo: "/signin" });
}
