"use client";

import { useState, useTransition } from "react";
import { saveItem, setItemStatus } from "@/app/actions";
import { fmtShort } from "@/lib/dates";
import { SourceTag } from "./bits";

const NEXT_SIZE: Record<string, string> = { S: "M", M: "L", L: "S" };

/**
 * One line per incoming item: everything is pre-filled from the source, so the
 * usual action is a single tap on Keep or Drop. Tags are tapped only to correct them.
 * Horizon is worked out from the due date when the item is kept.
 */
export function TriageCard({
  item,
  areas,
}: {
  item: { id: string; title: string; notes: string | null; size: string; deadline: string | null; horizon: string; areaId: string; goalId: string | null; source: string };
  areas: { id: string; name: string; goalId?: string }[];
}) {
  const [pending, start] = useTransition();
  const [size, setSize] = useState(item.size);
  const [deadline, setDeadline] = useState(item.deadline ?? "");
  const [editingDate, setEditingDate] = useState(false);
  const [areaId, setAreaId] = useState(item.areaId);
  // Origin Social and Columbia items get their area's goal. Moving an item to another area swaps the goal too.
  const areaGoal = areas.find((a) => a.id === areaId)?.goalId;
  const goalId = (areaId === item.areaId ? (item.goalId ?? areaGoal) : areaGoal) ?? "";
  const context = (item.notes ?? "").split("\n")[0].replace(/^From meeting:\s*/, "");
  const chip = "rounded-full border border-line bg-bg px-2.5 py-0.5 text-xs hover:border-accent";

  return (
    <form action={(fd) => start(() => saveItem(fd))} className={`flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 ${pending ? "opacity-40" : ""}`}>
      <input type="hidden" name="id" value={item.id} />
      <input type="hidden" name="status" value="active" />
      <input type="hidden" name="notes" value={item.notes ?? ""} />
      <input type="hidden" name="goalId" value={goalId} />
      <input type="hidden" name="size" value={size} />
      <input type="hidden" name="deadline" value={deadline} />
      {/* With a due date the horizon is recomputed on save; without one, keep the source's guess. */}
      {!deadline && <input type="hidden" name="horizon" value={item.horizon} />}

      <div className="min-w-0 flex-1 basis-72">
        <input
          name="title"
          defaultValue={item.title}
          aria-label="Title"
          className="w-full rounded bg-transparent px-1 py-0.5 font-medium outline-none focus:bg-bg"
        />
        {context && (
          <div className="truncate px-1 text-xs text-muted" title={item.notes ?? ""}>
            {context}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <SourceTag source={item.source} />
        <select name="areaId" value={areaId} onChange={(e) => setAreaId(e.target.value)} aria-label="Area" className={`${chip} cursor-pointer appearance-none`}>
          {areas.map((a) => (
            <option key={a.id} value={a.id}>{a.name}</option>
          ))}
        </select>
        <button type="button" className={`${chip} w-8 font-medium`} title="Size: tap to change" onClick={() => setSize(NEXT_SIZE[size] ?? "M")}>
          {size}
        </button>
        {editingDate ? (
          <input
            type="date"
            autoFocus
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
            onBlur={() => setEditingDate(false)}
            aria-label="Due date"
            className={chip}
          />
        ) : (
          <button type="button" className={`${chip} ${deadline ? "" : "text-muted"}`} onClick={() => setEditingDate(true)}>
            {deadline ? `due ${fmtShort(deadline)}` : "+ date"}
          </button>
        )}
      </div>

      <div className="ml-auto flex gap-1.5">
        <button className="btn-primary px-3 py-1 text-sm" disabled={pending}>Keep</button>
        <button type="button" className="btn px-3 py-1 text-sm" disabled={pending} onClick={() => start(() => setItemStatus(item.id, "dismissed"))}>
          Drop
        </button>
      </div>
    </form>
  );
}
