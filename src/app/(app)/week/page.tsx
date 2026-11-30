import { redirect } from "next/navigation";

// The week planner is now the Plan page.
export default function WeekPage() {
  redirect("/plan");
}
