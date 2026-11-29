"use client";

import { useTransition } from "react";
import { setItemStatus } from "@/app/actions";

/** Marks the reading's task done (or not), right from the article screen. */
export function ReadingDoneButton({ itemId, done }: { itemId: string; done: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(() => setItemStatus(itemId, done ? "active" : "done"))}
      className={done ? "btn" : "btn-primary"}
    >
      {done ? "✓ Read · undo" : "Mark as read"}
    </button>
  );
}
