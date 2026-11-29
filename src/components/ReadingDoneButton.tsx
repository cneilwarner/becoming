"use client";

import { useTransition } from "react";
import { setReadingRead } from "@/app/readingActions";

/** Marks a paper read (and its reading task done, if it has one), right from the article screen. */
export function ReadingDoneButton({ readingId, read }: { readingId: string; read: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(() => setReadingRead(readingId, !read))}
      className={read ? "btn" : "btn-primary"}
    >
      {read ? "✓ Read · undo" : "Mark as read"}
    </button>
  );
}
