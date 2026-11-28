"use client";

import { useTransition } from "react";
import { deleteMilestone, toggleMilestone } from "@/app/actions";

export function MilestoneRow({ id, title, quarter, done, current }: { id: string; title: string; quarter: string; done: boolean; current: boolean }) {
  const [pending, start] = useTransition();
  return (
    <li className={`group flex items-center gap-2 text-sm ${pending ? "opacity-50" : ""}`}>
      <input type="checkbox" checked={done} onChange={() => start(() => toggleMilestone(id))} className="h-4 w-4 accent-[var(--accent)]" />
      <span className={`flex-1 ${done ? "text-muted line-through" : ""}`}>{title}</span>
      <span className={`rounded px-1.5 py-0.5 text-[11px] ${current ? "bg-accent-soft text-accent" : "bg-bg text-muted"}`}>{quarter}</span>
      <button aria-label="Delete milestone" className="text-muted opacity-0 group-hover:opacity-100" onClick={() => start(() => deleteMilestone(id))}>
        ×
      </button>
    </li>
  );
}
