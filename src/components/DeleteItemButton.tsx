"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteItem } from "@/app/actions";

export function DeleteItemButton({ id }: { id: string }) {
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  if (!confirming) return <button className="btn" onClick={() => setConfirming(true)}>Delete</button>;
  return (
    <span className="flex items-center gap-2 text-sm">
      Delete for good?
      <button
        className="btn border-danger text-danger"
        disabled={pending}
        onClick={() => start(async () => { await deleteItem(id); router.push("/plan"); })}
      >
        Yes, delete
      </button>
      <button className="btn" onClick={() => setConfirming(false)}>No</button>
    </span>
  );
}
