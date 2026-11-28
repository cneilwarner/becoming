"use client";

import { useTransition } from "react";
import { setQuotaStatus, toggleAnchorMissed } from "@/app/actions";

export function AnchorToggle({ routineId, day, label, sub, missed }: { routineId: string; day: string; label: string; sub?: string; missed: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button
      onClick={() => start(() => toggleAnchorMissed(routineId, day))}
      disabled={pending}
      title={missed ? "Marked as skipped. Tap to undo." : "Tap if you skipped this"}
      className={`min-w-0 flex-1 rounded-md border px-2 py-1 text-left ${
        missed ? "border-dashed border-line text-muted line-through" : "border-accent/30 bg-accent-soft"
      }`}
    >
      <div className="truncate">{label}</div>
      {sub && <div className="text-[11px] text-muted">{missed ? "skipped" : sub}</div>}
    </button>
  );
}

export function QuotaStatus({ id, status }: { id: string; status: string }) {
  const [pending, start] = useTransition();
  const next = status === "missed" ? "planned" : "missed";
  return (
    <button
      disabled={pending}
      onClick={() => start(() => setQuotaStatus(id, next))}
      className={`rounded-md px-2 py-0.5 text-xs ${status === "missed" ? "bg-warn-soft text-warn" : "bg-accent-soft text-accent"}`}
    >
      {status === "missed" ? "Skipped · undo" : "Planned · skip"}
    </button>
  );
}
