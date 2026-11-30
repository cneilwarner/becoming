"use client";

import { useTransition } from "react";
import { removeReadingStar } from "@/app/readingActions";

/** Takes the star off a paper that isn't worth a deep read. */
export function RemoveStarButton({ readingId }: { readingId: string }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} onClick={() => start(() => removeReadingStar(readingId))} className="mt-3 text-sm text-muted hover:text-accent">
      Not worth a deep read? Remove star
    </button>
  );
}
