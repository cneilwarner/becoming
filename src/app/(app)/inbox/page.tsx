import { redirect } from "next/navigation";

// Triage now lives at the top of the week planner.
export default function InboxPage() {
  redirect("/plan#triage");
}
