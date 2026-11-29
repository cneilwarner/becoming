"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Today" },
  { href: "/week", label: "Week & Sunday review" },
  { href: "/inbox", label: "Triage inbox" },
  { href: "/timeline", label: "Timeline" },
  { href: "/goals", label: "Goals" },
  { href: "/routines", label: "Routines" },
  { href: "/settings", label: "Settings" },
];

export function Nav({ inboxCount }: { inboxCount: number }) {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-col md:px-3 md:pb-0">
      {LINKS.map((l) => {
        const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            className={`flex shrink-0 items-center justify-between gap-2 rounded-md px-3 py-2 text-sm whitespace-nowrap ${
              active ? "bg-accent-soft font-medium text-accent" : "text-ink hover:bg-bg"
            }`}
          >
            {l.label}
            {l.href === "/inbox" && inboxCount > 0 && (
              <span className="rounded-full bg-accent px-2 text-xs font-semibold text-on-accent">{inboxCount}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
