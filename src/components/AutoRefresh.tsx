"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** How often an open page re-fetches its data while visible. */
const EVERY_MS = 5 * 60 * 1000;

function dayIn(tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

/** True while the user is typing in a field, so a refresh never interrupts them. */
function typing(): boolean {
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
}

/**
 * Keeps a page left open fresh, with no controls: re-fetches server data every few minutes
 * while visible, when the tab comes back into view, and as soon as the day rolls over.
 * Skips a refresh while typing or dragging, and catches up on the next check.
 */
export function AutoRefresh({ day, tz }: { day: string; tz: string }) {
  const router = useRouter();

  useEffect(() => {
    let last = Date.now();
    let dragging = false;

    const refresh = (force = false) => {
      if (document.visibilityState !== "visible") return;
      const rolled = dayIn(tz) !== day;
      if (!force && !rolled && Date.now() - last < EVERY_MS) return;
      if (dragging || typing()) return;
      last = Date.now();
      router.refresh();
    };

    // Coming back to the tab refreshes unless it was only away for a moment.
    const onVisible = () => refresh(Date.now() - last > 60 * 1000);
    const onDragStart = () => {
      dragging = true;
    };
    const onDragEnd = () => {
      dragging = false;
    };

    const tick = window.setInterval(() => refresh(), 30 * 1000);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    document.addEventListener("dragstart", onDragStart);
    document.addEventListener("dragend", onDragEnd);
    document.addEventListener("drop", onDragEnd);
    return () => {
      window.clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("dragstart", onDragStart);
      document.removeEventListener("dragend", onDragEnd);
      document.removeEventListener("drop", onDragEnd);
    };
  }, [router, day, tz]);

  return null;
}
