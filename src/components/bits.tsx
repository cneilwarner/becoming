import { fmtHours, type Warning } from "@/lib/capacity";

export function SizeBadge({ size }: { size: string }) {
  const tone =
    size === "L" ? "bg-ink text-panel" : size === "M" ? "bg-line text-ink" : "border border-line text-muted";
  return (
    <span className={`inline-flex h-5 min-w-5 px-0.5 shrink-0 items-center justify-center rounded text-[11px] font-semibold ${tone}`}>
      {size}
    </span>
  );
}

export function AreaDot({ color, title }: { color: string; title?: string }) {
  return <span title={title} className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />;
}

export function SourceTag({ source }: { source: string }) {
  if (source === "manual") return null;
  return (
    <span className="rounded bg-bg px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted">
      {source}
    </span>
  );
}

export function CapacityBar({ used, budget }: { used: number; budget: number }) {
  const pct = budget > 0 ? Math.min(100, (used / budget) * 100) : used > 0 ? 100 : 0;
  const over = used > budget;
  return (
    <div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-line">
        <div
          className={`h-full rounded-full ${over ? "bg-warn" : "bg-accent"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className={`mt-1 text-[11px] ${over ? "font-medium text-warn" : "text-muted"}`}>
        {fmtHours(used)} of {fmtHours(budget)}
      </div>
    </div>
  );
}

export function Warnings({ warnings }: { warnings: Warning[] }) {
  if (!warnings.length) return null;
  return (
    <ul className="space-y-1">
      {warnings.map((w, i) => (
        <li key={i} className="rounded-md bg-warn-soft px-2 py-1 text-[11px] leading-snug text-warn">
          {w.message}
        </li>
      ))}
    </ul>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-lg border border-dashed border-line px-3 py-4 text-center text-sm text-muted">{children}</div>;
}
