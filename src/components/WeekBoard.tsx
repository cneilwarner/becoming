"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { moveQuota, placeQuota, scheduleItem, setItemStatus } from "@/app/actions";
import { dowShort, fmtShort, fmtTime } from "@/lib/dates";
import type { Warning } from "@/lib/capacity";
import { CapacityBar, SizeBadge, Warnings } from "./bits";

export interface BoardItem {
  id: string;
  title: string;
  size: string;
  status: string;
  deadline: string | null;
  scheduledDay: string | null;
  rolledFrom: string | null;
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

function ItemChip({ item, days, today }: { item: BoardItem; days: string[]; today: string }) {
  const [pending, start] = useTransition();
  const done = item.status === "done";
  const overdue = !done && !!item.deadline && item.deadline < today;
  const late = !done && !!item.deadline && !!item.scheduledDay && item.scheduledDay > item.deadline;
  return (
    <div
      draggable={!done}
      onDragStart={(e) => setDrag(e, { kind: "item", id: item.id })}
      className={`group rounded-lg border border-line bg-panel px-2 py-1.5 text-sm shadow-sm ${
        done ? "opacity-50" : "cursor-grab active:cursor-grabbing"
      } ${pending ? "opacity-40" : ""}`}
      style={{ borderLeft: `3px solid ${item.area.color}` }}
      title={item.area.name}
    >
      <div className="flex items-start gap-1.5">
        {item.scheduledDay && (
          <input
            type="checkbox"
            className="mt-1 h-3.5 w-3.5 shrink-0 accent-[var(--accent)]"
            checked={done}
            onChange={() => start(() => setItemStatus(item.id, done ? "active" : "done"))}
            aria-label={`Mark ${item.title} ${done ? "not done" : "done"}`}
          />
        )}
        <Link href={`/items/${item.id}`} className={`min-w-0 flex-1 leading-snug hover:underline ${done ? "line-through" : ""}`}>
          {item.title}
        </Link>
        <SizeBadge size={item.size} />
      </div>
      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-muted">
        {item.rolledFrom && !done && <span className="whitespace-nowrap text-warn">↻ from {dowShort(item.rolledFrom)}</span>}
        {item.deadline && (
          <span className={`whitespace-nowrap ${overdue || late ? "font-medium text-danger" : ""}`}>
            {overdue ? "overdue · " : "due "}
            {fmtShort(item.deadline)}
          </span>
        )}
        {/* Keyboard / touch fallback for drag and drop; shown on hover or focus. */}
        <select
          aria-label={`Move ${item.title}`}
          className="ml-auto hidden max-w-full rounded border border-line bg-transparent text-[11px] text-muted focus:inline-block group-hover:inline-block"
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
  );
}

export function WeekBoard({
  days,
  pool,
  quotas,
  today,
}: {
  today: string;
  days: BoardDay[];
  pool: BoardItem[];
  quotas: { id: string; name: string; target: number; placed: number }[];
}) {
  const [over, setOver] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const dayKeys = days.map((d) => d.day);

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
    <section className={`grid gap-4 xl:grid-cols-[260px_1fr] ${pending ? "cursor-progress" : ""}`}>
      <div className="space-y-4">
        <div
          {...dropProps("pool", null)}
          className={`card card-tint p-3 transition ${over === "pool" ? "ring-2 ring-accent" : ""}`}
        >
          <h2 className="h2 mb-1">To place</h2>
          <p className="mb-2 text-xs text-muted">Drag onto a day. Last week&apos;s unfinished items land here too.</p>
          <div className="max-h-[520px] space-y-1.5 overflow-y-auto pr-1">
            {pool.length ? (
              pool.map((i) => <ItemChip key={i.id} item={i} days={dayKeys} today={today} />)
            ) : (
              <p className="py-4 text-center text-sm text-muted">All placed.</p>
            )}
          </div>
        </div>

        <div className="card p-3">
          <h2 className="h2 mb-1">Weekly routines</h2>
          <p className="mb-2 text-xs text-muted">Drag a session onto a day. Swap by dragging between days.</p>
          <ul className="space-y-1.5">
            {quotas.map((q) => {
              const left = Math.max(0, q.target - q.placed);
              return (
                <li key={q.id}>
                  <div
                    draggable
                    onDragStart={(e) => setDrag(e, { kind: "routine", id: q.id })}
                    className="flex cursor-grab items-center justify-between rounded-lg border border-dashed border-accent/50 bg-accent-soft px-2 py-1.5 text-sm"
                  >
                    <span className="truncate">{q.name}</span>
                    <span className={`shrink-0 text-xs ${left ? "text-accent" : "text-muted"}`}>
                      {q.placed}/{q.target}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7">
        {days.map((d) => (
          <div
            key={d.day}
            {...dropProps(d.day, d.day)}
            className={`card flex min-h-[260px] flex-col p-3 transition ${over === d.day ? "ring-2 ring-accent" : ""} ${
              d.isToday ? "card-focus" : ""
            } ${d.isPast ? "opacity-70" : ""}`}
          >
            <div className="mb-2 flex items-baseline justify-between">
              <div className="font-semibold">
                {dowShort(d.day)} <span className="font-normal text-muted">{fmtShort(d.day)}</span>
              </div>
              {d.energy && <span className="text-[11px] text-muted">energy {d.energy}</span>}
            </div>
            <CapacityBar used={d.used} budget={d.budget} />
            {d.meetingHours > 0 && <div className="mt-1 text-[11px] text-muted">{d.meetingHours.toFixed(1)}h of events</div>}

            {d.events.length > 0 && (
              <ul className="mt-2 space-y-1">
                {d.events.map((e) => (
                  <li
                    key={e.id}
                    title={e.allDay ? e.title : `${e.title}, ${fmtTime(e.start)} to ${fmtTime(e.end)}`}
                    className={`border-l-2 pl-1.5 text-[11px] leading-snug ${e.work ? "border-accent" : "border-muted"}`}
                  >
                    <span className="mr-1 tabular-nums text-muted">{e.allDay ? "All day" : fmtTime(e.start)}</span>
                    <span className="line-clamp-2 break-words">{e.title}</span>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-2 flex-1 space-y-1.5">
              {d.items.map((i) => (
                <ItemChip key={i.id} item={i} days={dayKeys} today={today} />
              ))}
              {d.quotas.map((q) => (
                <div
                  key={q.id}
                  draggable
                  onDragStart={(e) => setDrag(e, { kind: "quota", id: q.id })}
                  className={`flex cursor-grab items-center justify-between rounded-lg border border-dashed px-2 py-1 text-xs ${
                    q.status === "missed" ? "border-line text-muted line-through" : "border-accent/50 bg-accent-soft text-accent"
                  }`}
                >
                  <span className="truncate">{q.name}</span>
                  <button
                    aria-label={`Remove ${q.name}`}
                    className="ml-1 text-muted hover:text-ink"
                    onClick={() => start(() => moveQuota(q.id, null))}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <div className="mt-2">
              <Warnings warnings={d.warnings} />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
