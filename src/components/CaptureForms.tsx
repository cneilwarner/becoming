"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { acceptAllInbox, importFromGranola, importPastedNotes, importSyllabus } from "@/app/actions";
import { dropAllInArea, keepAllInArea } from "@/app/triageActions";

export function AcceptAll({ areaId, label = "Keep all" }: { areaId?: string; label?: string }) {
  const [pending, start] = useTransition();
  return (
    <button className={areaId ? "rounded-md px-2 py-0.5 text-xs text-accent hover:bg-accent-soft" : "btn"} disabled={pending} onClick={() => start(() => (areaId ? keepAllInArea(areaId) : acceptAllInbox()))}>
      {label}
    </button>
  );
}

export function DropAll({ areaId, label }: { areaId: string; label: string }) {
  const [pending, start] = useTransition();
  return (
    <button className="rounded-md px-2 py-0.5 text-xs text-muted hover:bg-bg hover:text-danger" disabled={pending} onClick={() => start(() => dropAllInArea(areaId))}>
      {label}
    </button>
  );
}

export function GranolaImport({ providerName }: { providerName: string }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="card p-4">
      <h2 className="h2 mb-1">Meeting action items</h2>
      <p className="mb-3 text-xs text-muted">Source: {providerName}. Only items assigned to you are pulled in, and repeats are skipped.</p>
      <button
        className="btn-primary"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await importFromGranola();
            setMsg(r.created ? `${r.created} new item${r.created > 1 ? "s" : ""} from ${r.meetings} meetings.` : "Nothing new since last check.");
          })
        }
      >
        Check recent meetings
      </button>
      {msg && <p className="mt-2 text-xs text-muted">{msg}</p>}
    </div>
  );
}

export function PasteNotes({ areas }: { areas: { id: string; name: string }[] }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="card space-y-2 p-4"
      action={(fd) =>
        start(async () => {
          const r = await importPastedNotes(fd);
          setMsg(r.created ? `${r.created} action item${r.created > 1 ? "s" : ""} found.` : "No action items found. Lines like \"Neil to…\", \"TODO:\" or \"- [ ]\" are picked up.");
        })
      }
    >
      <h2 className="h2">Paste meeting notes</h2>
      <input name="title" className="input" placeholder="Meeting name (optional)" />
      <select name="areaId" className="input" defaultValue={areas.find((a) => a.name === "Origin Social")?.id}>
        {areas.map((a) => (
          <option key={a.id} value={a.id}>{a.name}</option>
        ))}
      </select>
      <textarea name="notes" rows={5} className="input" placeholder={"Action items:\n- Neil to send the deck by Friday"} />
      <button className="btn" disabled={pending}>Find action items</button>
      {msg && <p className="text-xs text-muted">{msg}</p>}
    </form>
  );
}

export function SyllabusUpload({ extractorName, defaultYear, sample }: { extractorName: string; defaultYear: number; sample: string }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  return (
    <form
      className="card space-y-2 p-4"
      action={(fd) =>
        start(async () => {
          const r = await importSyllabus(fd);
          setMsg(
            (r.note ? r.note + " " : "") +
              (r.created ? `${r.created} deadline${r.created > 1 ? "s" : ""} extracted. Check the sizes.` : "No dated assignments found."),
          );
        })
      }
    >
      <h2 className="h2">Columbia syllabus</h2>
      <p className="text-xs text-muted">Extractor: {extractorName}. Upload the PDF or paste the schedule section.</p>
      <div className="grid grid-cols-[1fr_90px] gap-2">
        <input name="course" className="input" placeholder="Class name" />
        <input name="year" type="number" className="input" defaultValue={defaultYear} aria-label="Semester year" />
      </div>
      <input name="file" type="file" accept="application/pdf" className="block w-full text-xs text-muted file:mr-2 file:rounded-md file:border file:border-line file:bg-panel file:px-2 file:py-1 file:text-ink" />
      <textarea name="text" rows={4} className="input" placeholder="…or paste the schedule here" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="flex gap-2">
        <button className="btn" disabled={pending}>Extract deadlines</button>
        <button type="button" className="text-xs text-muted underline" onClick={() => setText(sample)}>
          Use a sample
        </button>
        <Link href="/items/new?area=columbia" className="ml-auto self-center text-xs text-muted underline">
          Add one by hand
        </Link>
      </div>
      {msg && <p className="text-xs text-muted">{msg}</p>}
    </form>
  );
}
