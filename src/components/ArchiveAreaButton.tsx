"use client";

import { useTransition } from "react";
import { setAreaArchived } from "@/app/actions";

export function ArchiveAreaButton({ id, archived = false }: { id: string; archived?: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button className="btn" disabled={pending} onClick={() => start(() => setAreaArchived(id, !archived))}>
      {archived ? "Restore" : "Archive"}
    </button>
  );
}
