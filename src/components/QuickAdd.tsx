"use client";

import { useState, useTransition } from "react";
import { quickAdd } from "@/app/actions";

export function QuickAdd() {
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        start(async () => {
          const r = await quickAdd(text);
          setMsg(r.ok ? `Added: ${r.summary}` : r.error);
          if (r.ok) setText("");
          setTimeout(() => setMsg(null), 4000);
        });
      }}
    >
      <input
        className="input flex-1"
        placeholder='Quick add, e.g. "help Sam move Sat M" or "draft ch. 5 +novel by Dec 15 L"'
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="Quick add"
      />
      <button className="btn-primary" disabled={pending}>
        Add
      </button>
      {msg && <span className="hidden max-w-xs truncate text-xs text-muted lg:inline">{msg}</span>}
    </form>
  );
}
