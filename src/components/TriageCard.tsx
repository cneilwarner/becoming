"use client";

import { useTransition } from "react";
import { saveItem, setItemStatus } from "@/app/actions";
import { HORIZONS, HORIZON_LABEL } from "@/lib/horizon";
import { SourceTag } from "./bits";

export function TriageCard({
  item,
  areas,
  goals,
}: {
  item: { id: string; title: string; notes: string | null; size: string; deadline: string | null; horizon: string; areaId: string; goalId: string | null; source: string };
  areas: { id: string; name: string }[];
  goals: { id: string; title: string }[];
}) {
  const [pending, start] = useTransition();
  return (
    <form
      action={(fd) => start(() => saveItem(fd))}
      className={`card space-y-3 p-4 ${pending ? "opacity-50" : ""}`}
    >
      <input type="hidden" name="id" value={item.id} />
      <input type="hidden" name="status" value="active" />
      <input type="hidden" name="notes" value={item.notes ?? ""} />
      <div className="flex items-center gap-2">
        <input name="title" defaultValue={item.title} className="input font-medium" aria-label="Title" />
        <SourceTag source={item.source} />
      </div>
      {item.notes && <p className="text-xs text-muted">{item.notes}</p>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <label>
          <span className="label">Area</span>
          <select name="areaId" defaultValue={item.areaId} className="input">
            {areas.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="label">Size</span>
          <select name="size" defaultValue={item.size} className="input">
            <option>S</option>
            <option>M</option>
            <option>L</option>
          </select>
        </label>
        <label>
          <span className="label">Deadline</span>
          <input type="date" name="deadline" defaultValue={item.deadline ?? ""} className="input" />
        </label>
        <label>
          <span className="label">Horizon</span>
          <select name="horizon" defaultValue={item.horizon} className="input">
            {HORIZONS.map((h) => (
              <option key={h} value={h}>{HORIZON_LABEL[h]}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="label">Goal</span>
          <select name="goalId" defaultValue={item.goalId ?? ""} className="input">
            <option value="">None</option>
            {goals.map((g) => (
              <option key={g.id} value={g.id}>{g.title.slice(0, 40)}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex gap-2">
        <button className="btn-primary" disabled={pending}>Accept</button>
        <button
          type="button"
          className="btn"
          disabled={pending}
          onClick={() => start(() => setItemStatus(item.id, "dismissed"))}
        >
          Dismiss
        </button>
      </div>
    </form>
  );
}
