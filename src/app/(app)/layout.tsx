import { Nav } from "@/components/Nav";
import { AutoRefresh } from "@/components/AutoRefresh";
import { TZ, todayStr } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { runMaintenance } from "@/lib/planner";
import { devBypass } from "@/auth";
import { signOutAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await runMaintenance();
  const triageCount = await prisma.item.count({ where: { status: "inbox" } });
  return (
    <div className="min-h-screen">
      <AutoRefresh day={todayStr()} tz={TZ} />
      <header className="relative border-b border-line">
        <Nav triageCount={triageCount} />
        <div className="absolute top-1/2 right-5 hidden -translate-y-1/2 text-xs text-muted md:block">
          {devBypass ? (
            <span>Dev mode</span>
          ) : (
            <form action={signOutAction}>
              <button className="hover:text-ink">Sign out</button>
            </form>
          )}
        </div>
      </header>
      <main className="min-w-0">
        <div className="mx-auto max-w-[1120px] px-4 py-8 md:px-8 md:py-11">{children}</div>
      </main>
    </div>
  );
}
