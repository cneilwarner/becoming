"use client";

import Link from "next/link";
import { useTransition } from "react";
import { setItemStatus } from "@/app/actions";
import { AreaDot, SizeBadge } from "./bits";
import { dowShort, fmtShort } from "@/lib/dates";

export interface ItemLite {
  id: string;
  title: string;
  size: string;
  status: string;
  deadline: string | null;
  scheduledDay: string | null;
  source: string;
  rolledFrom?: string | null;
  area: { name: string; color: string };
}

export function ItemRow({ item, showDay = false }: { item: ItemLite; showDay?: boolean }) {
  const [pending, start] = useTransition();
  const done = item.status === "done";
  return (
    <div className={`flex items-center gap-2.5 py-1.5 ${pending ? "opacity-50" : ""}`}>
      <input
        type="checkbox"
        className="h-4 w-4 shrink-0 accent-[var(--accent)]"
        checked={done}
        onChange={() => start(() => setItemStatus(item.id, done ? "active" : "done"))}
        aria-label={`Mark ${item.title} ${done ? "not done" : "done"}`}
      />
      <AreaDot color={item.area.color} title={item.area.name} />
      <Link href={`/items/${item.id}`} className={`min-w-0 flex-1 truncate text-sm hover:underline ${done ? "text-muted line-through" : ""}`}>
        {item.title}
      </Link>
      {item.rolledFrom && !done && <span className="shrink-0 text-xs text-warn">↻ from {dowShort(item.rolledFrom)}</span>}
      {showDay && item.scheduledDay && <span className="text-xs text-muted">{fmtShort(item.scheduledDay)}</span>}
      {item.deadline && <span className="shrink-0 text-xs text-muted">due {fmtShort(item.deadline)}</span>}
      <SizeBadge size={item.size} />
    </div>
  );
}
