import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/planner";
import { saveSettings } from "@/app/actions";
import { DOW_NAMES, fmtShort } from "@/lib/dates";
import { getCalendarProvider, CALENDAR_LABEL } from "@/lib/services/calendar";
import { getNotesProvider } from "@/lib/services/notes";
import { getSyllabusExtractor } from "@/lib/services/syllabus";
import { ArchiveAreaButton } from "@/components/ArchiveAreaButton";

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-muted">{hint}</span>}
    </label>
  );
}

export default async function SettingsPage() {
  const s = await getSettings();
  const areas = await prisma.area.findMany({ orderBy: { sortOrder: "asc" } });
  const connections = [
    { name: `Google Calendar: ${CALENDAR_LABEL.personal} + ${CALENDAR_LABEL.work}`, provider: getCalendarProvider().name, note: "Read-only. Real sync comes after v1." },
    { name: "Granola meeting notes", provider: getNotesProvider().name, note: "Paste-notes fallback works today." },
    { name: "Syllabus extraction", provider: getSyllabusExtractor().name, note: "Manual entry is always available." },
  ];

  return (
    <div className="space-y-6">
      <header>
        <div className="text-sm text-muted">Settings</div>
        <h1 className="h1">Hours, budgets &amp; connections</h1>
      </header>

      <form action={saveSettings} className="space-y-6">
        <section className="card grid gap-4 p-5 sm:grid-cols-3">
          <h2 className="h2 sm:col-span-3">Working hours</h2>
          <Field label="Day job starts"><input type="time" name="workStart" defaultValue={s.workStart} className="input" /></Field>
          <Field label="Day job ends"><input type="time" name="workEnd" defaultValue={s.workEnd} className="input" /></Field>
          <fieldset>
            <span className="label">Work days</span>
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                <label key={d} className="inline-flex items-center gap-1 text-sm">
                  <input type="checkbox" name="workDays" value={d} defaultChecked={s.workDays.includes(d)} className="accent-[var(--accent)]" />
                  {DOW_NAMES[d]}
                </label>
              ))}
            </div>
          </fieldset>
          <Field label="Sunday prep from"><input type="time" name="sundayPrepStart" defaultValue={s.sundayPrepStart} className="input" /></Field>
          <Field label="Sunday prep until" hint="Small day-job items fit here without an overload flag."><input type="time" name="sundayPrepEnd" defaultValue={s.sundayPrepEnd} className="input" /></Field>
          <div />
          <Field label="Hard stop for work & school"><input type="time" name="hardStop" defaultValue={s.hardStop} className="input" /></Field>
          <Field label="PT / stretching until"><input type="time" name="windDownEnd" defaultValue={s.windDownEnd} className="input" /></Field>
        </section>

        <section className="card grid gap-4 p-5 sm:grid-cols-4">
          <h2 className="h2 sm:col-span-4">Daily budget</h2>
          <Field label="S points"><input type="number" name="pointsS" defaultValue={s.pointsS} className="input" /></Field>
          <Field label="M points"><input type="number" name="pointsM" defaultValue={s.pointsM} className="input" /></Field>
          <Field label="L points"><input type="number" name="pointsL" defaultValue={s.pointsL} className="input" /></Field>
          <div />
          <Field label="Weekday budget" hint="Default 6 = one L plus smalls, or two M plus smalls."><input type="number" name="weekdayBudget" defaultValue={s.weekdayBudget} className="input" /></Field>
          <Field label="Weekend budget"><input type="number" name="weekendBudget" defaultValue={s.weekendBudget} className="input" /></Field>
          <Field label="Meeting hours per point" hint="Every N hours of calendar blocks removes 1 point."><input type="number" step="0.5" name="meetingHoursPerPt" defaultValue={s.meetingHoursPerPt} className="input" /></Field>
          <Field label="Meeting-heavy day at" hint="Hours. An L item on such a day triggers a collision warning."><input type="number" step="0.5" name="heavyMeetingHours" defaultValue={s.heavyMeetingHours} className="input" /></Field>
          <Field label="Low-energy budget factor"><input type="number" step="0.1" min="0" max="1" name="lowEnergyFactor" defaultValue={s.lowEnergyFactor} className="input" /></Field>
          <Field label="Goal neglect alert after (days)"><input type="number" name="neglectDays" defaultValue={s.neglectDays} className="input" /></Field>
        </section>
        <button className="btn-primary">Save settings</button>
      </form>

      <section className="card p-5">
        <h2 className="h2 mb-3">Connections</h2>
        <ul className="divide-y divide-line">
          {connections.map((c) => (
            <li key={c.name} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span className="font-medium">{c.name}</span>
              <span className="text-xs text-muted">{c.provider} · {c.note}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card p-5">
        <h2 className="h2 mb-3">Areas</h2>
        <ul className="divide-y divide-line">
          {areas.map((a) => (
            <li key={a.id} className="flex items-center gap-3 py-2 text-sm">
              <span className="h-3 w-3 rounded-full" style={{ background: a.color }} />
              <span className={`flex-1 ${a.archivedAt ? "text-muted line-through" : ""}`}>
                {a.name}
                {a.isWork && <span className="ml-2 text-xs text-muted">day job</span>}
                {a.deadline && <span className="ml-2 text-xs text-muted">temporary, ends {fmtShort(a.deadline)}</span>}
              </span>
              <ArchiveAreaButton id={a.id} archived={!!a.archivedAt} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
