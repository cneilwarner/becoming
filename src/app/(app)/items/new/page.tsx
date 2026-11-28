import { prisma } from "@/lib/db";
import { ItemForm } from "@/components/ItemForm";

export default async function NewItemPage({ searchParams }: { searchParams: Promise<{ area?: string }> }) {
  const { area } = await searchParams;
  const [areas, goals] = await Promise.all([
    prisma.area.findMany({ where: { archivedAt: null }, orderBy: { sortOrder: "asc" } }),
    prisma.goal.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);
  const areaId = areas.find((a) => a.slug === area)?.id ?? areas.find((a) => a.slug === "life")?.id ?? areas[0].id;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="h1">New item</h1>
      <ItemForm
        item={{ title: "", notes: null, areaId, size: "M", deadline: null, scheduledDay: null, horizon: "month", goalId: null, status: "active" }}
        areas={areas}
        goals={goals}
        back={area === "columbia" ? "/inbox" : "/week"}
      />
    </div>
  );
}
