"use client";

import { Children, useState, type ReactNode } from "react";

/** Shows the first few rows of a triage group and folds the rest behind "Show N more". */
export function TriageGroup({ children, visible = 4 }: { children: ReactNode; visible?: number }) {
  const [open, setOpen] = useState(false);
  const rows = Children.toArray(children);
  const hidden = rows.length - visible;
  // Folding only one row saves nothing, so fold only when at least two would hide.
  const fold = !open && hidden > 1;
  return (
    <div>
      {fold ? rows.slice(0, visible) : rows}
      {fold && (
        <button type="button" onClick={() => setOpen(true)} className="w-full px-5 py-1.5 text-left text-xs text-accent hover:bg-bg/40">
          Show {hidden} more
        </button>
      )}
    </div>
  );
}
