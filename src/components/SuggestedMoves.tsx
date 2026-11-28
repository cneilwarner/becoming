"use client";

import { useTransition } from "react";
import { applyMoves } from "@/app/actions";
import { fmtDay } from "@/lib/dates";

export function SuggestedMoves({ moves, overBy }: { moves: { id: string; title: string; to: string | null }[]; overBy: number }) {
  const [pending, start] = useTransition();
  return (
    <div className="card border-warn/40 bg-warn-soft p-5">
      <h2 className="mb-1 font-semibold text-warn">Low-energy day: {overBy} pt over a smaller budget</h2>
      <p className="mb-3 text-sm">Here&apos;s what could move so today stays doable:</p>
      <ul className="mb-4 space-y-1 text-sm">
        {moves.map((m) => (
          <li key={m.id}>
            <span className="font-medium">{m.title}</span> →{" "}
            {m.to ? fmtDay(m.to) : "back to the unscheduled pool (no room before its deadline)"}
          </li>
        ))}
      </ul>
      <button className="btn-primary" disabled={pending} onClick={() => start(() => applyMoves(moves.map(({ id, to }) => ({ id, to }))))}>
        Move them
      </button>
    </div>
  );
}
