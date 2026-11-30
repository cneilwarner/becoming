import { saveItem } from "@/app/actions";
import { HORIZONS, HORIZON_LABEL } from "@/lib/horizon";

export interface ItemFormValue {
  id?: string;
  title: string;
  notes: string | null;
  areaId: string;
  size: string;
  minutes?: number | null;
  repeatDays?: number | null;
  deadline: string | null;
  scheduledDay: string | null;
  horizon: string;
  goalId: string | null;
  status: string;
}

export function ItemForm({ item, areas, goals, back }: { item: ItemFormValue; areas: { id: string; name: string }[]; goals: { id: string; title: string }[]; back: string }) {
  return (
    <form action={saveItem} className="card grid gap-4 p-5 sm:grid-cols-3">
      {item.id && <input type="hidden" name="id" value={item.id} />}
      <input type="hidden" name="back" value={back} />
      <label className="sm:col-span-3">
        <span className="label">Title</span>
        <input name="title" required defaultValue={item.title} className="input text-base" autoFocus={!item.id} />
      </label>
      <label>
        <span className="label">Area</span>
        <select name="areaId" defaultValue={item.areaId} className="input">
          {areas.map((a) => (
            <option key={a.id} value={a.id}>{a.name}</option>
          ))}
        </select>
      </label>
      <label>
        <span className="label">Size</span>
        <select name="size" defaultValue={item.size} className="input">
          <option value="XS">XS · about 30 minutes</option>
          <option value="S">S · 1 to 2 hours</option>
          <option value="M">M · about 4 hours</option>
          <option value="L">L · longer (set hours)</option>
        </select>
      </label>
      <label>
        <span className="label">Hours, for L</span>
        <input type="number" name="hours" min="0" step="0.5" defaultValue={item.minutes ? item.minutes / 60 : ""} placeholder="8" className="input" />
      </label>
      <label>
        <span className="label">Repeats every (days)</span>
        <input type="number" name="repeatDays" min="0" step="1" defaultValue={item.repeatDays ?? ""} placeholder="Doesn't repeat" className="input" />
      </label>
      <label>
        <span className="label">Status</span>
        <select name="status" defaultValue={item.status} className="input">
          <option value="inbox">In triage</option>
          <option value="active">Active</option>
          <option value="done">Done</option>
          <option value="dismissed">Dismissed</option>
        </select>
      </label>
      <label>
        <span className="label">Deadline</span>
        <input type="date" name="deadline" defaultValue={item.deadline ?? ""} className="input" />
      </label>
      <label>
        <span className="label">Scheduled day</span>
        <input type="date" name="scheduledDay" defaultValue={item.scheduledDay ?? ""} className="input" />
      </label>
      <label>
        <span className="label">Horizon</span>
        <select name="horizon" defaultValue={item.horizon} className="input">
          {HORIZONS.map((h) => (
            <option key={h} value={h}>{HORIZON_LABEL[h]}</option>
          ))}
        </select>
      </label>
      <label className="sm:col-span-3">
        <span className="label">Goal</span>
        <select name="goalId" defaultValue={item.goalId ?? ""} className="input">
          <option value="">None</option>
          {goals.map((g) => (
            <option key={g.id} value={g.id}>{g.title}</option>
          ))}
        </select>
      </label>
      <label className="sm:col-span-3">
        <span className="label">Notes</span>
        <textarea name="notes" rows={3} defaultValue={item.notes ?? ""} className="input" />
      </label>
      <div className="flex gap-2 sm:col-span-3">
        <button className="btn-primary">Save</button>
        <a href={back} className="btn">Cancel</a>
      </div>
    </form>
  );
}
