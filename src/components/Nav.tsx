"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Today" },
  { href: "/plan", label: "Plan" },
  { href: "/readings", label: "Readings" },
  { href: "/goals", label: "Goals" },
  { href: "/routines", label: "Routines" },
  { href: "/settings", label: "Settings" },
];

export function Nav({ triageCount }: { triageCount: number }) {
  const path = usePathname();
  return (
    <nav className="flex justify-start gap-6 overflow-x-auto px-5 py-4 text-[15px] md:justify-center md:gap-7">
      {LINKS.map((l) => {
        const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`relative shrink-0 py-1 whitespace-nowrap ${
              active ? "font-bold text-ink shadow-[inset_0_-2px_0_var(--ink)]" : "font-medium text-muted hover:text-ink"
            }`}
          >
            {l.label}
            {l.href === "/plan" && triageCount > 0 && (
              <span className="ml-1.5 align-[1px] text-xs font-semibold text-accent" aria-label={`${triageCount} in triage`}>
                {triageCount}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
