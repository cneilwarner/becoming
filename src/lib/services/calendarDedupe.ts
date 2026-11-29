import { minutesOf } from "../dates";
import type { CalendarEvent } from "./calendar";

/**
 * Drops work-calendar blocks that mirror a personal event. Neil blocks time on his
 * work calendar ("Busy", "Class", "Teatime") so nobody books over personal plans;
 * showing both doubles every such event and inflates the day's meeting load.
 * A timed work event is hidden when it overlaps a personal timed event on the same
 * day by at least half of the shorter event's length.
 */
export function hideMirroredWorkBlocks(events: CalendarEvent[]): CalendarEvent[] {
  const personal = events.filter((e) => e.calendar !== "work" && !e.allDay);
  return events.filter((w) => {
    if (w.calendar !== "work" || w.allDay) return true;
    const ws = minutesOf(w.start);
    const we = minutesOf(w.end);
    return !personal.some((p) => {
      if (p.day !== w.day) return false;
      const ps = minutesOf(p.start);
      const pe = minutesOf(p.end);
      const overlap = Math.min(we, pe) - Math.max(ws, ps);
      const shorter = Math.min(we - ws, pe - ps);
      return overlap > 0 && overlap * 2 >= shorter;
    });
  });
}
