"use client";

import { useState, useTransition } from "react";
import { deleteRoutine, saveRoutine } from "@/app/actions";
import { DOW_NAMES } from "@/lib/dates";

interface RoutineFormValue {
  id: string;
  name: string;
  kind: string;
  startTime: string | null;
  durationMin: number;
  days: number[];
  timesPerWeek: number | null;
  areaId: string | null;
}

export function RoutineForm({ routine, areas }: { routine?: RoutineFormValue; areas: { id: string; name: string }[] }) {
  const [kind, setKind] = useState(routine?.kind ?? "anchor");
  const [pending, start] = useTransition();
  const [key, setKey] = useState(0);
  return (
    <form
      key={key}
      action={(fd) =>
        start(async () => {
          await saveRoutine(fd);
          if (!routine) setKey((k) => k + 1);
        })
      }
      className="grid gap-3 sm:grid-cols-6"
    >
      {routine && <input type="hidden" name="id" value={routine.id} />}
      <label className="sm:col-span-2">
        <span className="label">Name</span>
        <input name="name" required defaultValue={routine?.name} className="input" />
      </label>
      <label>
        <span className="label">Type</span>
        <select name="kind" value={kind} onChange={(e) => setKind(e.target.value)} className="input">
          <option value="anchor">Fixed anchor</option>
          <option value="quota">Weekly quota</option>
        </select>
      </label>
      {kind === "anchor" ? (
        <label>
          <span className="label">Time</span>
          <input type="time" name="startTime" defaultValue={routine?.startTime ?? "07:00"} className="input" />
        </label>
      ) : (
        <label>
          <span className="label">Times / week</span>
          <input type="number" min={1} max={14} name="timesPerWeek" defaultValue={routine?.timesPerWeek ?? 2} className="input" />
        </label>
      )}
      <label>
        <span className="label">Minutes</span>
        <input type="number" min={5} step={5} name="durationMin" defaultValue={routine?.durationMin ?? 30} className="input" />
      </label>
      <label>
        <span className="label">Area</span>
        <select name="areaId" defaultValue={routine?.areaId ?? ""} className="input">
          <option value="">None</option>
          {areas.map((a) => (
            <option key={a.id} value={a.id}>{a.name}</option>
          ))}
        </select>
      </label>
      {kind === "anchor" && (
        <fieldset className="flex flex-wrap gap-2 sm:col-span-6">
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <label key={d} className="inline-flex items-center gap-1 text-sm">
              <input type="checkbox" name="days" value={d} defaultChecked={routine ? routine.days.includes(d) : true} className="accent-[var(--accent)]" />
              {DOW_NAMES[d]}
            </label>
          ))}
        </fieldset>
      )}
      <div className="flex gap-2 sm:col-span-6">
        <button className="btn-primary" disabled={pending}>{routine ? "Save" : "Add routine"}</button>
        {routine && (
          <button type="button" className="btn" disabled={pending} onClick={() => start(() => deleteRoutine(routine.id))}>
            Remove
          </button>
        )}
      </div>
    </form>
  );
}
