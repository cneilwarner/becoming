"use client";

import { useTransition } from "react";
import { checkIn } from "@/app/actions";

const LEVELS = [
  { key: "low", label: "Low" },
  { key: "okay", label: "Okay" },
  { key: "high", label: "High" },
] as const;

export function EnergyCheckin({ current }: { current: string | null }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-muted">{current ? "Energy" : "How's your energy?"}</span>
      <div className="inline-flex overflow-hidden rounded-lg border border-line">
        {LEVELS.map((l) => (
          <button
            key={l.key}
            disabled={pending}
            onClick={() => start(() => checkIn(l.key))}
            className={`px-3 py-1.5 text-sm ${
              current === l.key ? "bg-accent text-on-accent" : "bg-panel hover:bg-bg"
            }`}
          >
            {l.label}
          </button>
        ))}
      </div>
    </div>
  );
}
