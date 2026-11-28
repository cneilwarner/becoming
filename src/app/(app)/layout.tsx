import { Nav } from "@/components/Nav";
import { QuickAdd } from "@/components/QuickAdd";
import { prisma } from "@/lib/db";
import { runMaintenance } from "@/lib/planner";
import { devBypass } from "@/auth";
import { signOutAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await runMaintenance();
  const inboxCount = await prisma.item.count({ where: { status: "inbox" } });
  return (
    <div className="min-h-screen md:flex">
      <aside className="border-b border-line bg-panel md:sticky md:top-0 md:h-screen md:w-56 md:shrink-0 md:border-b-0 md:border-r">
        <div className="flex items-center justify-between px-4 py-3 md:block md:px-5 md:py-6">
          <div className="text-lg font-semibold tracking-tight">Priorities</div>
          <form action={signOutAction} className="md:hidden">
            {!devBypass && <button className="text-xs text-muted">Sign out</button>}
          </form>
        </div>
        <Nav inboxCount={inboxCount} />
        <div className="hidden px-5 pt-6 text-xs text-muted md:block">
          {devBypass ? (
            <span>Dev mode: sign-in bypassed</span>
          ) : (
            <form action={signOutAction}>
              <button className="hover:text-ink">Sign out</button>
            </form>
          )}
        </div>
      </aside>
      <main className="min-w-0 flex-1">
        <div className="sticky top-0 z-20 border-b border-line bg-bg/90 px-4 py-3 backdrop-blur md:px-8">
          <QuickAdd />
        </div>
        <div className="mx-auto max-w-7xl px-4 py-6 md:px-8">{children}</div>
      </main>
    </div>
  );
}
