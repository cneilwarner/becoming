"use client";

import { useState, useTransition } from "react";
import { saveItem, setItemStatus } from "@/app/actions";
import { fmtShort } from "@/lib/dates";

const NEXT_SIZE: Record<string, string> = { S: "M", M: "L", L: "S" };

/**
 * One row per incoming item, shown under its area's heading. Only what matters
 * for deciding is visible: the title, its size and a due date if there is one.
 * Moving to another area and adding a date appear on hover. Where it came from
 * (e.g. the meeting) is in the row's tooltip.
 */
export function TriageCard({
  item,
  areas,
  today,
}: {
  item: { id: string; title: string; notes: string | null; size: string; deadline: string | null; horizon: string; areaId: string; goalId: string | null };
  areas: { id: string; name: string; goalId?: string }[];
  today: string;
}) {
  const [pending, start] = useTransition();
  const [title, setTitle] = useState(item.title);
  const [editingTitle, setEditingTitle] = useState(false);
  const [size, setSize] = useState(item.size);
  const [deadline, setDeadline] = useState(item.deadline ?? "");
  const [editingDate, setEditingDate] = useState(false);
  const [areaId, setAreaId] = useState(item.areaId);
  // Origin Social and Columbia items get their area's goal. Moving an item to another area swaps the goal too.
  const areaGoal = areas.find((a) => a.id === areaId)?.goalId;
  const goalId = (areaId === item.areaId ? (item.goalId ?? areaGoal) : areaGoal) ?? "";
  const overdue = !!deadline && deadline < today;
  const quiet = "rounded-md px-1.5 py-0.5 text-xs text-muted hover:bg-bg hover:text-ink";

  return (
    <form
      action={(fd) => start(() => saveItem(fd))}
      title={item.notes ?? undefined}
      className={`group flex items-center gap-3 py-1.5 pl-4 pr-2 hover:bg-bg/40 ${pending ? "opacity-40" : ""}`}
    >
      <input type="hidden" name="id" value={item.id} />
      <input type="hidden" name="status" value="active" />
      <input type="hidden" name="notes" value={item.notes ?? ""} />
      <input type="hidden" name="goalId" value={goalId} />
      <input type="hidden" name="title" value={title} />
      <input type="hidden" name="size" value={size} />
      <input type="hidden" name="deadline" value={deadline} />
      {/* With a due date the horizon is recomputed on save; without one, keep the source's guess. */}
      {!deadline && <input type="hidden" name="horizon" value={item.horizon} />}

      <div className="min-w-0 flex-1">
        {editingTitle ? (
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => setEditingTitle(false)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                setEditingTitle(false);
              }
            }}
            aria-label="Title"
            className="w-full rounded bg-bg px-1 py-0.5 outline-none"
          />
        ) : (
          <button type="button" onClick={() => setEditingTitle(true)} className="w-full px-1 text-left leading-snug">
            {title}
          </button>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <select
          name="areaId"
          value={areaId}
          onChange={(e) => setAreaId(e.target.value)}
          aria-label="Area"
          className={`${quiet} cursor-pointer appearance-none bg-transparent ${areaId !== item.areaId ? "" : "hidden focus:inline-block group-hover:inline-block"}`}
        >
          {areas.map((a) => (
            <option key={a.id} value={a.id}>{a.id === item.areaId ? "Move…" : a.name}</option>
          ))}
        </select>
        {editingDate ? (
          <input
            type="date"
            autoFocus
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
            onBlur={() => setEditingDate(false)}
            aria-label="Due date"
            className="rounded-md bg-bg px-1.5 py-0.5 text-xs"
          />
        ) : deadline ? (
          <button type="button" onClick={() => setEditingDate(true)} className={`rounded-md px-1.5 py-0.5 text-xs hover:bg-bg ${overdue ? "font-medium text-danger" : "text-muted"}`}>
            {overdue ? `overdue · ${fmtShort(deadline)}` : fmtShort(deadline)}
          </button>
        ) : (
          <button type="button" onClick={() => setEditingDate(true)} className={`${quiet} hidden focus:inline-block group-hover:inline-block`}>
            + date
          </button>
        )}
        <button
          type="button"
          title="Size: tap to change"
          onClick={() => setSize(NEXT_SIZE[size] ?? "M")}
          className="w-6 rounded-md border border-transparent py-0.5 text-center text-xs text-muted hover:border-accent hover:text-ink"
        >
          {size}
        </button>
      </div>

      {/* Keep / drop appear on hover, so the list reads as a list of titles. */}
      <div className="flex shrink-0 gap-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
        <button title="Keep" aria-label="Keep" disabled={pending} className="grid h-7 w-7 place-items-center rounded-md border border-line text-accent hover:bg-accent hover:text-on-accent">
          ✓
        </button>
        <button
          type="button"
          title="Drop"
          aria-label="Drop"
          disabled={pending}
          onClick={() => start(() => setItemStatus(item.id, "dismissed"))}
          className="grid h-7 w-7 place-items-center rounded-md border border-line text-muted hover:border-danger hover:text-danger"
        >
          ✕
        </button>
      </div>
    </form>
  );
}
