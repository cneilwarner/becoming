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

export interface BoardKey {
  areas: { name: string; color: string }[];
  workCalendar: string;
  personalCalendar: string;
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
      className={`group rounded-lg border border-line bg-panel px-2.5 py-1.5 text-sm shadow-sm ${
        done ? "opacity-50" : "cursor-grab active:cursor-grabbing"
      } ${pending ? "opacity-40" : ""}`}
      style={{ borderLeft: `4px solid ${item.area.color}` }}
      title={item.area.name}
    >
      <div className="flex items-start gap-2">
        {item.scheduledDay && !inPool && (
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
      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-muted">
        {item.rolledFrom && !done && <span className="whitespace-nowrap text-warn">↻ from {dowShort(item.rolledFrom)}</span>}
        {showStart && (
          <span className={`whitespace-nowrap font-medium ${startNow ? "text-warn" : "text-ink"}`}>
            {startNow ? "start now" : `start by ${fmtShort(item.startBy!)}`}
          </span>
        )}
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

function Key({ legend }: { legend: BoardKey }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
      {legend.areas.map((a) => (
        <span key={a.name} className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-1 rounded-sm" style={{ background: a.color }} />
          {a.name}
        </span>
      ))}
      <span className="hidden h-3 w-px bg-line sm:inline-block" />
      <span className="flex items-center gap-1.5">
        <span className="inline-block h-3 w-0.5 bg-accent" />
        {legend.workCalendar} calendar
      </span>
      <span className="flex items-center gap-1.5">
        <span className="inline-block h-3 w-0.5 bg-muted" />
        {legend.personalCalendar} calendar
      </span>
      <span className="hidden h-3 w-px bg-line sm:inline-block" />
      <span>S / M / L = small, medium, large</span>
    </div>
  );
}

export function WeekBoard({
  days,
  pool,
  quotas,
  today,
  legend,
}: {
  days: BoardDay[];
  pool: BoardItem[];
  quotas: { id: string; name: string; target: number; placed: number }[];
  today: string;
  legend: BoardKey;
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
    <section className={`space-y-3 ${pending ? "cursor-progress" : ""}`}>
      <Key legend={legend} />
      <div className="grid items-start gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <div className="space-y-4 lg:sticky lg:top-4">
          <div
            {...dropProps("pool", null)}
            className={`card card-tint p-3 transition ${over === "pool" ? "ring-2 ring-accent" : ""}`}
          >
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <h2 className="h2">To place</h2>
              <Link href="/items/new" className="text-xs text-accent hover:underline">
                + New item
              </Link>
            </div>
            <p className="mb-2 text-xs text-muted">Ordered by when to start. Large items start two weeks before they&apos;re due. Drag onto a day.</p>
            <div className="max-h-[60vh] space-y-1.5 overflow-y-auto pr-1">
              {pool.length ? (
                pool.map((i) => <ItemChip key={i.id} item={i} days={dayKeys} today={today} inPool />)
              ) : (
                <p className="py-4 text-center text-sm text-muted">All placed.</p>
              )}
            </div>
          </div>

          <div className="card p-3">
            <h2 className="h2 mb-1">Weekly routines</h2>
            <p className="mb-2 text-xs text-muted">Drag a session onto a day.</p>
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

        <div className="space-y-3">
          {days.map((d) => (
            <div
              key={d.day}
              {...dropProps(d.day, d.day)}
              className={`card grid gap-x-5 gap-y-3 p-4 transition md:grid-cols-[120px_minmax(0,1fr)_minmax(0,1.2fr)] ${
                over === d.day ? "ring-2 ring-accent" : ""
              } ${d.isToday ? "card-focus" : ""} ${d.isPast ? "opacity-70" : ""}`}
            >
              <div>
                <div className="text-lg font-semibold leading-tight">{dowShort(d.day)}</div>
                <div className="mb-2 text-sm text-muted">{fmtShort(d.day)}</div>
                <CapacityBar used={d.used} budget={d.budget} />
                {d.meetingHours > 0 && <div className="mt-0.5 text-[11px] text-muted">{d.meetingHours.toFixed(1)}h of events</div>}
                {d.energy && <div className="text-[11px] text-muted">energy {d.energy}</div>}
              </div>

              <div>
                {d.events.length ? (
                  <ul className="space-y-1">
                    {d.events.map((e) => (
                      <li
                        key={e.id}
                        title={e.allDay ? e.title : `${e.title}, ${fmtTime(e.start)} to ${fmtTime(e.end)}`}
                        className={`flex gap-2 border-l-2 pl-2 text-sm leading-snug ${e.work ? "border-accent" : "border-muted"}`}
                      >
                        <span className="w-14 shrink-0 tabular-nums text-xs leading-5 text-muted">{e.allDay ? "All day" : fmtTime(e.start)}</span>
                        <span className="min-w-0">{e.title}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted">No events.</p>
                )}
              </div>

              <div className="min-h-[44px] space-y-1.5">
                {d.items.map((i) => (
                  <ItemChip key={i.id} item={i} days={dayKeys} today={today} />
                ))}
                {d.quotas.map((q) => (
                  <div
                    key={q.id}
                    draggable
                    onDragStart={(e) => setDrag(e, { kind: "quota", id: q.id })}
                    className={`flex cursor-grab items-center justify-between rounded-lg border border-dashed px-2.5 py-1 text-xs ${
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
                {!d.items.length && !d.quotas.length && (
                  <div className="rounded-lg border border-dashed border-line px-3 py-2.5 text-center text-xs text-muted">Drop items here</div>
                )}
                <Warnings warnings={d.warnings} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
