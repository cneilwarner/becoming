"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { moveQuota, placeQuota, scheduleItem, setItemStatus } from "@/app/actions";
import { autoPlaceWeek, rebalanceWeek, restoreDays, unplaceItems } from "@/app/planActions";
import { dowShort, fmtShort, fmtTime } from "@/lib/dates";
import type { Warning } from "@/lib/capacity";

export interface BoardItem {
  id: string;
  title: string;
  size: string;
  status: string;
  deadline: string | null;
  scheduledDay: string | null;
  rolledFrom: string | null;
  startBy: string | null;
  area: { name: string; color: string };
}

export interface BoardDay {
  day: string;
  isToday: boolean;
  isPast: boolean;
  items: BoardItem[];
  quotas: { id: string; name: string; status: string }[];
  meetingHours: number;
  events: { id: string; title: string; start: string; end: string; work: boolean; allDay: boolean }[];
  energy: string | null;
  used: number;
  budget: number;
  warnings: Warning[];
}

type Drag = { kind: "item" | "quota" | "routine"; id: string };

function readDrag(e: React.DragEvent): Drag | null {
  try {
    return JSON.parse(e.dataTransfer.getData("application/json"));
  } catch {
    return null;
  }
}

function setDrag(e: React.DragEvent, d: Drag) {
  e.dataTransfer.setData("application/json", JSON.stringify(d));
  e.dataTransfer.effectAllowed = "move";
}

/**
 * One task: a card tinted with its area's color so tasks are what the eye lands on,
 * with one line under the title for the area and the single date that matters.
 */
function ItemChip({ item, days, today, inPool }: { item: BoardItem; days: string[]; today: string; inPool?: boolean }) {
  const [pending, start] = useTransition();
  const done = item.status === "done";
  const overdue = !done && !!item.deadline && item.deadline < today;
  const late = !done && !!item.deadline && !!item.scheduledDay && item.scheduledDay > item.deadline;
  // In the pool, a large item shows when it has to be started, since that is what makes it urgent.
  const showStart = inPool && !overdue && item.size === "L" && !!item.startBy;
  const startNow = showStart && item.startBy! <= today;
  return (
    <div
      draggable={!done}
      onDragStart={(e) => setDrag(e, { kind: "item", id: item.id })}
      className={`group rounded-lg px-3 py-2 ${done ? "opacity-50" : "cursor-grab active:cursor-grabbing"} ${pending ? "opacity-40" : ""}`}
      style={{ background: `color-mix(in srgb, ${item.area.color} 30%, transparent)` }}
    >
      <div className="flex items-start gap-2">
        {item.scheduledDay && !inPool && (
          <input
            type="checkbox"
            className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent)]"
            checked={done}
            onChange={() => start(() => setItemStatus(item.id, done ? "active" : "done"))}
            aria-label={`Mark ${item.title} ${done ? "not done" : "done"}`}
          />
        )}
        <div className="min-w-0 flex-1">
          <Link href={`/items/${item.id}`} className={`font-medium leading-snug hover:underline ${done ? "line-through" : ""}`}>
            {item.title}
          </Link>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
            <span className="font-medium text-ink/80">{item.area.name}</span>
            {item.size === "L" && <span>· large</span>}
            {item.rolledFrom && !done && <span className="text-warn">· carried from {dowShort(item.rolledFrom)}</span>}
            {showStart ? (
              <span className={startNow ? "font-medium text-warn" : ""}>· {startNow ? "start now" : `start by ${fmtShort(item.startBy!)}`}</span>
            ) : (
              item.deadline && (
                <span className={overdue || late ? "font-medium text-danger" : ""}>
                  · {overdue ? "overdue" : "due"} {fmtShort(item.deadline)}
                </span>
              )
            )}
            {/* Keyboard / touch fallback for drag and drop; shown on hover or focus. */}
            <select
              aria-label={`Move ${item.title}`}
              className="ml-auto hidden rounded bg-transparent text-xs text-muted focus:inline-block group-hover:inline-block"
              value={item.scheduledDay && days.includes(item.scheduledDay) ? item.scheduledDay : ""}
              onChange={(e) => start(() => scheduleItem(item.id, e.target.value || null))}
            >
              <option value="">Not placed</option>
              {days.map((d) => (
                <option key={d} value={d}>
                  {dowShort(d)} {fmtShort(d)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}

export function WeekBoard({
  days,
  pool,
  quotas,
  today,
}: {
  days: BoardDay[];
  pool: BoardItem[];
  quotas: { id: string; name: string; target: number; placed: number }[];
  today: string;
}) {
  const [over, setOver] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // The last auto-place or rebalance, so it can be undone.
  const [undo, setUndo] = useState<{ msg: string; run?: () => Promise<unknown> } | null>(null);
  const dayKeys = days.map((d) => d.day);
  const lastDay = dayKeys[dayKeys.length - 1];
  // Due, overdue or due to start by the end of this week: these need a day now.
  const urgent = (i: BoardItem) => (!!i.deadline && i.deadline <= lastDay) || (!!i.startBy && i.startBy <= lastDay);
  const thisWeek = pool.filter(urgent);
  const later = pool.filter((i) => !urgent(i));

  function onDrop(e: React.DragEvent, target: string | null) {
    e.preventDefault();
    setOver(null);
    const d = readDrag(e);
    if (!d) return;
    start(async () => {
      if (d.kind === "item") await scheduleItem(d.id, target);
      else if (d.kind === "quota") await moveQuota(d.id, target);
      else if (d.kind === "routine" && target) await placeQuota(d.id, target);
    });
  }

  const dropProps = (key: string, target: string | null) => ({
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      setOver(key);
    },
    onDragLeave: () => setOver((o) => (o === key ? null : o)),
    onDrop: (e: React.DragEvent) => onDrop(e, target),
  });

  return (
    <section className={`grid items-start gap-6 lg:grid-cols-[320px_minmax(0,1fr)] ${pending ? "cursor-progress" : ""}`}>
      <div className="space-y-6 lg:sticky lg:top-4">
        <div {...dropProps("pool", null)} className={`card card-tint p-4 transition ${over === "pool" ? "ring-2 ring-accent" : ""}`}>
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="h2">Triage</h2>
            <Link href="/items/new" className="text-xs text-accent hover:underline">
              + New item
            </Link>
          </div>
          {thisWeek.length > 0 && (
            <button
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const { placed, leftOver } = await autoPlaceWeek(dayKeys[0]);
                  setUndo({
                    msg: `Placed ${placed.length}.${leftOver ? ` ${leftOver} didn't fit and ${leftOver > 1 ? "stay" : "stays"} here.` : ""}`,
                    run: placed.length ? () => unplaceItems(placed) : undefined,
                  });
                })
              }
              className="btn btn-primary mb-3 w-full justify-center"
            >
              Auto-place {thisWeek.length} for this week
            </button>
          )}
          {undo && (
            <div className="mb-3 flex items-center justify-between gap-2 rounded-lg bg-accent-soft px-3 py-2 text-sm">
              <span>{undo.msg}</span>
              <button
                disabled={pending}
                onClick={() => start(async () => {
                  await undo.run?.();
                  setUndo(null);
                })}
                className="font-medium text-accent hover:underline"
              >
                {undo.run ? "Undo" : "OK"}
              </button>
            </div>
          )}
          <div className="max-h-[65vh] space-y-4 overflow-y-auto pr-1">
            {pool.length ? (
              [
                { label: "Needs a slot this week", rows: thisWeek },
                { label: "Later", rows: later },
              ]
                .filter((g) => g.rows.length)
                .map((g) => (
                  <div key={g.label}>
                    <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                      {g.label} · {g.rows.length}
                    </h3>
                    <div className="space-y-1.5">
                      {g.rows.map((i) => (
                        <ItemChip key={i.id} item={i} days={dayKeys} today={today} inPool />
                      ))}
                    </div>
                  </div>
                ))
            ) : (
              <p className="py-4 text-center text-sm text-muted">All placed.</p>
            )}
          </div>
        </div>

        <div className="px-1">
          <h2 className="h2 mb-2">Weekly routines</h2>
          <ul className="space-y-1">
            {quotas.map((q) => {
              const left = Math.max(0, q.target - q.placed);
              return (
                <li
                  key={q.id}
                  draggable
                  onDragStart={(e) => setDrag(e, { kind: "routine", id: q.id })}
                  className="flex cursor-grab items-center justify-between rounded-md px-2 py-1 text-sm hover:bg-bg"
                >
                  <span className="truncate">{q.name}</span>
                  <span className={`shrink-0 text-xs ${left ? "text-accent" : "text-muted"}`}>
                    {q.placed} of {q.target}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <div className="card divide-y divide-line">
        {days.some((d) => !d.isPast && d.items.some((i) => i.status !== "done")) && (
          <div className="flex justify-end px-4 py-2">
            <button
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const { moves, leftOver } = await rebalanceWeek(dayKeys[0]);
                  setUndo({
                    msg: !moves.length
                      ? "Already balanced. Nothing moved."
                      : `Rebalanced.${leftOver ? ` ${leftOver} didn't fit and went back to Triage.` : ""}`,
                    run: moves.length ? () => restoreDays(moves) : undefined,
                  });
                })
              }
              className="btn text-sm"
            >
              Rebalance week
            </button>
          </div>
        )}
        {days.map((d) => {
          const full = d.used > d.budget;
          return (
            <div
              key={d.day}
              {...dropProps(d.day, d.day)}
              className={`grid gap-x-6 gap-y-2 p-4 transition md:grid-cols-[84px_minmax(0,0.8fr)_minmax(0,1.4fr)] ${
                over === d.day ? "bg-accent-soft" : ""
              } ${d.isToday ? "bg-accent-soft/40" : ""} ${d.isPast ? "opacity-60" : ""}`}
            >
              <div>
                <div className="font-serif text-2xl leading-none">{dowShort(d.day)}</div>
                <div className="mt-1 text-xs text-muted">{fmtShort(d.day)}</div>
                {full && <div className="mt-1 text-xs font-medium text-warn">Too full</div>}
              </div>

              <ul className="space-y-0.5 text-xs leading-5 text-muted">
                {d.events.length ? (
                  d.events.map((e) => (
                    <li key={e.id} title={e.allDay ? e.title : `${e.title}, ${fmtTime(e.start)} to ${fmtTime(e.end)}`} className="flex gap-2">
                      <span className="w-12 shrink-0 tabular-nums opacity-70">{e.allDay ? "All day" : fmtTime(e.start)}</span>
                      <span className="min-w-0">{e.title}</span>
                    </li>
                  ))
                ) : (
                  <li>No events</li>
                )}
              </ul>

              <div className="space-y-1.5">
                {d.items.map((i) => (
                  <ItemChip key={i.id} item={i} days={dayKeys} today={today} />
                ))}
                {d.quotas.map((q) => (
                  <div
                    key={q.id}
                    draggable
                    onDragStart={(e) => setDrag(e, { kind: "quota", id: q.id })}
                    className={`group flex cursor-grab items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-bg ${
                      q.status === "missed" ? "text-muted line-through" : "text-accent"
                    }`}
                  >
                    <span className="truncate">↻ {q.name}</span>
                    <button
                      aria-label={`Remove ${q.name}`}
                      className="ml-auto text-muted opacity-0 hover:text-ink focus:opacity-100 group-hover:opacity-100"
                      onClick={() => start(() => moveQuota(q.id, null))}
                    >
                      ×
                    </button>
                  </div>
                ))}
                {d.warnings.map((w, i) => (
                  <p key={i} className="px-2 text-xs text-warn">
                    {w.message}
                  </p>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
