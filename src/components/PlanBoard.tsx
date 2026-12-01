"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { checkIn, quickAdd, setItemStatus, toggleRoutineKept } from "@/app/actions";
import { placeAllTriage, planItem, rebalanceWeek, removeFromWeek, restorePlan, restoreRemoved, type PlanTarget, type RemovedRows } from "@/app/planActions";
import type { PlanUndo } from "@/lib/splitPieces";
import { GROUPS, type Group } from "@/lib/planView";
import { fmtHours } from "@/lib/capacity";

export interface PlanTile {
  id: string;
  title: string;
  group: Group;
  note: string | null;
  warn: boolean;
  done: boolean;
  triage: boolean;
}

export interface PlanEvent {
  id: string;
  time: string;
  title: string;
  /** null for all-day events, which always show and never count toward a bar. */
  group: Group | null;
}

export interface PlanRow {
  key: string;
  /** Where a to-do dropped on this row goes; null when the row takes no drops. */
  target: PlanTarget | null;
  label: string;
  sub: string;
  today?: boolean;
  soft?: boolean;
  /** Later weeks: wider time column ("Tue 1p"). */
  wide?: boolean;
  /** Minutes booked per group, for the hours bar. Rows without it have no bar. */
  load?: Partial<Record<Group, number>>;
  /** Minutes booked past what the day can hold. */
  over?: number;
  events: PlanEvent[];
  tiles: PlanTile[];
  empty: string;
}

export interface TodayCard {
  day: string;
  /** "Sunday 29 Nov" */
  label: string;
  energy: string | null;
  tiles: PlanTile[];
  /** Daily basics (meals, PT) and repeating chores placed on today. */
  basics: { id: string; name: string; kind: "routine" | "item"; done: boolean }[];
  /** "5h free", or null once the stop has passed. */
  free: string | null;
  /** Minutes since midnight. */
  now: number;
  stop: number;
  nowLabel: string;
  stopLabel: string;
  /** "9pm" */
  hardStop: string;
  /** Timed meetings still ahead before the stop. */
  events: { id: string; title: string; start: number; end: number }[];
}

const BAR_ORDER: Group[] = ["work", "school", "vol", "life"];

export function PlanBoard(props: {
  today: TodayCard;
  weekSun: string;
  wakingMinutes: number;
  status: { fits: boolean; text: string };
  week: PlanRow[];
  triage: PlanTile[];
  ahead: PlanRow[];
}) {
  const { weekSun, wakingMinutes, status, triage } = props;
  const [filter, setFilter] = useState<Set<Group>>(new Set());
  // Moves made here show at once, until the page comes back with them saved.
  const [moved, setMoved] = useState<Record<string, string>>({});
  const [gone, setGone] = useState<Set<string>>(new Set());
  const [banner, setBanner] = useState<{ text: string; undo?: PlanUndo; removed?: RemovedRows } | null>(null);
  const [pending, start] = useTransition();
  const [over, setOver] = useState<string | null>(null);

  // Fresh data from the server already has the moves in it.
  const [seen, setSeen] = useState(props.week);
  if (seen !== props.week) {
    setSeen(props.week);
    setMoved({});
    setGone(new Set());
  }

  const shown = (g: Group | null) => g === null || filter.size === 0 || filter.has(g);
  const toggle = (g: Group) =>
    setFilter((f) => {
      const n = new Set(f);
      if (n.has(g)) n.delete(g);
      else n.add(g);
      return n;
    });

  // Every tile, wherever it started, so a moved one can be drawn in its new row.
  const all = [...props.week, ...props.ahead].flatMap((r) => r.tiles.map((t) => ({ t, row: r.key })));
  all.push(...triage.map((t) => ({ t, row: "triage" })));
  const tilesFor = (key: string) => all.filter(({ t, row }) => !gone.has(t.id) && (moved[t.id] ?? row) === key).map(({ t }) => t);

  const drop = (row: PlanRow, id: string) => {
    if (!row.target) return;
    const target = row.target;
    setMoved((m) => ({ ...m, [id]: row.key }));
    start(async () => {
      await planItem(id, target);
    });
  };

  const dismiss = (id: string) => {
    setGone((g) => new Set(g).add(id));
    start(async () => {
      await setItemStatus(id, "dismissed");
    });
  };

  // Done before it was ever sorted: tick it off straight from Triage.
  const [doneNow, setDoneNow] = useState<Set<string>>(new Set());
  const finish = (id: string) => {
    setDoneNow((d) => new Set(d).add(id));
    start(async () => {
      await setItemStatus(id, "done");
    });
  };

  const remove = (t: PlanTile) => {
    setGone((g) => new Set(g).add(t.id));
    start(async () => {
      const removed = await removeFromWeek(t.id);
      setBanner({ text: `Deleted ${t.title}.`, removed });
    });
  };

  const rebalance = () =>
    start(async () => {
      const r = await rebalanceWeek(weekSun);
      const left = r.leftOver ? ` ${r.leftOver} no longer ${r.leftOver > 1 ? "fit" : "fits"} and moved to No day yet.` : "";
      setBanner(r.changed ? { text: `Rebalanced the rest of the week.${left}`, undo: r.undo } : { text: "Nothing needed moving." });
    });

  const placeAll = () =>
    start(async () => {
      const r = await placeAllTriage(weekSun);
      const left = r.leftOver ? ` ${r.leftOver} didn't fit this week.` : "";
      setBanner({ text: `Kept ${r.kept}, put ${r.placed} on a day.${left}`, undo: r.undo });
    });

  const undo = (b: NonNullable<typeof banner>) =>
    start(async () => {
      if (b.undo) await restorePlan(b.undo);
      if (b.removed) await restoreRemoved(b.removed);
      setBanner(null);
    });

  const triageTiles = tilesFor("triage");

  return (
    <div className={`plan${pending ? " pl-busy" : ""}`}>
      <Today t={props.today} />

      <div className="pl-head">
        <div>
          <h1 className="pl-h">This week</h1>
          {status.text && (
            <div className="pl-status">
              {status.fits ? (
                <>
                  <b>Everything fits.</b> {status.text}
                </>
              ) : (
                <b className="pl-over">{status.text}</b>
              )}
            </div>
          )}
        </div>
        <div className="pl-acts">
          <button className="pl-btn" type="button" onClick={rebalance} disabled={pending}>
            Rebalance week
          </button>
          <AddTodo onAdded={(text) => setBanner({ text })} />
        </div>
      </div>

      {banner && (
        <div className="pl-banner" role="status">
          <span>{banner.text}</span>
          {(banner.undo || banner.removed) && (
            <button type="button" className="pl-link" onClick={() => undo(banner)}>
              Undo
            </button>
          )}
          <button type="button" className="pl-x" aria-label="Close" onClick={() => setBanner(null)}>
            &times;
          </button>
        </div>
      )}

      <div className="pl-key" role="group" aria-label="Show only">
        {GROUPS.map((g) => (
          <button
            key={g.key}
            type="button"
            aria-pressed={filter.has(g.key)}
            className={filter.has(g.key) ? "on" : filter.size ? "dim" : ""}
            style={{ ["--c" as string]: `var(--area-${g.key})` }}
            onClick={() => toggle(g.key)}
          >
            <i />
            {g.label}
          </button>
        ))}
      </div>

      <div className="pl-list">
        {props.week.map((r) => (
          <Row key={r.key} row={r} tiles={tilesFor(r.key)} onRemove={remove} {...{ shown, wakingMinutes, over, setOver, drop, filtering: filter.size > 0 }} />
        ))}
      </div>

      {triageTiles.length > 0 && (
        <div className="pl-triage" id="triage">
          <div className="pl-triage-hd">
            <span className="pl-dn">Triage</span>
            <span className="pl-hint">
              {triageTiles.length} to sort · drag onto a day or week, tick if done, or × to dismiss
            </span>
            <button className="pl-btn sm" type="button" onClick={placeAll} disabled={pending}>
              Place all {triageTiles.length}
            </button>
          </div>
          <div className="pl-tds">
            {triageTiles.filter((t) => shown(t.group)).map((t) => (
              <Tile key={t.id} t={doneNow.has(t.id) ? { ...t, done: true } : t} onDone={() => finish(t.id)} onDismiss={() => dismiss(t.id)} />
            ))}
          </div>
        </div>
      )}

      <div className="pl-sec2">
        <h2 className="pl-h">Coming up</h2>
        <div className="pl-list">
          {props.ahead.map((r) => (
            <Row key={r.key} row={r} tiles={tilesFor(r.key)} {...{ shown, wakingMinutes, over, setOver, drop, filtering: filter.size > 0 }} />
          ))}
        </div>
      </div>
    </div>
  );
}

function Row({
  row,
  tiles,
  shown,
  wakingMinutes,
  over,
  setOver,
  drop,
  filtering,
  onRemove,
}: {
  row: PlanRow;
  tiles: PlanTile[];
  shown: (g: Group | null) => boolean;
  wakingMinutes: number;
  over: string | null;
  setOver: (k: string | null) => void;
  drop: (row: PlanRow, id: string) => void;
  filtering: boolean;
  /** This week only: a quiet × on hover deletes the to-do. */
  onRemove?: (t: PlanTile) => void;
}) {
  const visible = tiles.filter((t) => shown(t.group));
  const cls = ["pl-row", row.today && "today", row.soft && "soft", row.wide && "wide", over === row.key && "drop"].filter(Boolean).join(" ");
  const dropProps = row.target
    ? {
        onDragOver: (e: React.DragEvent) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          if (over !== row.key) setOver(row.key);
        },
        onDragLeave: (e: React.DragEvent) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null);
        },
        onDrop: (e: React.DragEvent) => {
          e.preventDefault();
          setOver(null);
          const id = e.dataTransfer.getData("text/x-item");
          if (id) drop(row, id);
        },
      }
    : {};
  return (
    <div className={cls} {...dropProps}>
      <div className="pl-day">
        <span className="pl-dn">{row.label}</span>
        {row.sub && <span className="pl-dd">{row.sub}</span>}
        {row.load && (
          <div className={`pl-meter${row.over ? " over" : ""}`} title={hoursTitle(row.load)}>
            {BAR_ORDER.filter((g) => row.load![g] && shown(g)).map((g) => (
              <i key={g} style={{ width: `${Math.min(100, (row.load![g]! / wakingMinutes) * 100)}%`, background: `var(--area-${g})` }} />
            ))}
          </div>
        )}
        {!!row.over && <span className="pl-overnote">Over by {fmtHours(row.over)}</span>}
      </div>
      <div className="pl-evs">
        {row.events.filter((e) => shown(e.group)).map((e) => (
          <div key={e.id} className="pl-ev">
            <span className="pl-tm">{e.time}</span>
            <span className={`pl-en${e.group === null ? " quiet" : ""}`} title={e.title}>
              {e.title}
            </span>
          </div>
        ))}
      </div>
      <div className="pl-tds">
        {visible.map((t) => (
          <Tile key={t.id} t={t} onRemove={onRemove && (() => onRemove(t))} />
        ))}
        {!visible.length && !filtering && row.empty && <span className="pl-empty">{row.empty}</span>}
      </div>
    </div>
  );
}

function hoursTitle(load: Partial<Record<Group, number>>) {
  const total = Object.values(load).reduce((n, m) => n + (m ?? 0), 0);
  const h = Math.round((total / 60) * 10) / 10;
  return `${h}h booked`;
}

function Tile({ t, onDone, onDismiss, onRemove }: { t: PlanTile; onDone?: () => void; onDismiss?: () => void; onRemove?: () => void }) {
  return (
    <div
      className={`pl-todo${t.done ? " done" : ""}`}
      style={{ ["--c" as string]: `var(--area-${t.group})` }}
      draggable={!t.done}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/x-item", t.id);
        e.dataTransfer.effectAllowed = "move";
      }}
    >
      {onDone && (
        <input type="checkbox" checked={t.done} disabled={t.done} aria-label={`Done: ${t.title}`} onChange={onDone} />
      )}
      <Link href={`/items/${t.id}`} className="pl-nm" draggable={false}>
        {t.title}
      </Link>
      {t.note && <span className={`pl-note${t.warn ? " warn" : ""}`}>{t.note}</span>}
      {onDismiss && (
        <button className="pl-x" type="button" aria-label={`Dismiss ${t.title}`} onClick={onDismiss}>
          &times;
        </button>
      )}
      {onRemove && (
        <button className="pl-x pl-hx" type="button" aria-label={`Delete ${t.title}`} title="Delete" onClick={onRemove}>
          &times;
        </button>
      )}
    </div>
  );
}

function AddTodo({ onAdded }: { onAdded: (text: string) => void }) {
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  return (
    <form
      className="pl-add"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        start(async () => {
          const r = await quickAdd(text);
          onAdded(r.ok ? `Added: ${r.summary}` : r.error);
          if (r.ok) setText("");
        });
      }}
    >
      <span aria-hidden="true">+</span>
      <input
        type="text"
        placeholder="Add a to-do"
        aria-label="Add a to-do"
        value={text}
        disabled={pending}
        onChange={(e) => setText(e.target.value)}
      />
    </form>
  );
}

const ENERGY = [
  { key: "low", label: "Low" },
  { key: "okay", label: "Okay" },
  { key: "high", label: "High" },
] as const;

/** A calendar hold with no real name ("Busy"), shown quieter than meetings. */
const isBusy = (title: string) => /^\(?busy\)?$/i.test(title.trim());

/** "10–12", "9:45–10:30": clock times without a.m./p.m., which the strip already shows. */
function span2(a: number, b: number): string {
  const f = (m: number) => {
    const h = Math.floor(m / 60) % 12 || 12;
    const mm = m % 60;
    return mm ? `${h}:${String(mm).padStart(2, "0")}` : `${h}`;
  };
  return `${f(a)}–${f(b)}`;
}

/** The one light card: what's left of today, the to-dos, and the daily basics. */
function Today({ t }: { t: TodayCard }) {
  const [, start] = useTransition();
  // Ticks show at once; the page catches up when the server answers.
  const [ticked, setTicked] = useState<Record<string, boolean>>({});
  const [energy, setEnergy] = useState<string | null>(null);
  const [seen, setSeen] = useState(t);
  if (seen !== t) {
    setSeen(t);
    setTicked({});
    setEnergy(null);
  }
  const level = energy ?? t.energy;
  const span = Math.max(1, t.stop - t.now);
  const at = (m: number) => `${(Math.max(0, Math.min(span, m - t.now)) / span) * 100}%`;
  const tick = (id: string, done: boolean, save: () => Promise<void>) => {
    setTicked((m) => ({ ...m, [id]: !done }));
    start(save);
  };
  return (
    <section aria-label="Today">
      <div className="pl-head">
        <div>
          <h1 className="pl-h">Today</h1>
          <div className="pl-date">{t.label}</div>
        </div>
        <div className="pl-acts">
          <span className="pl-elab">Energy</span>
          <div className="pl-seg" role="group" aria-label="Energy">
            {ENERGY.map((l) => (
              <button
                key={l.key}
                type="button"
                aria-pressed={level === l.key}
                className={level === l.key ? "on" : ""}
                onClick={() => {
                  setEnergy(l.key);
                  start(async () => {
                    await checkIn(l.key);
                  });
                }}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="pl-tbox">
        {t.free ? (
          <>
            <h2 className="pl-cap">Rest of today · {t.free}</h2>
            <div className="pl-strip" aria-hidden="true">
              {t.events.map((e) => (
                <span key={e.id} className={`pl-block${isBusy(e.title) ? " busy" : ""}`} style={{ left: at(e.start), width: `calc(${at(e.end)} - ${at(e.start)})` }} />
              ))}
            </div>
            <div className="pl-axis">
              <span>now {t.nowLabel}</span>
              <span>{t.stopLabel} stop</span>
            </div>
            {t.events.length > 0 && (
              <ul className="pl-agenda">
                {t.events.map((e) => (
                  <li key={e.id} className={isBusy(e.title) ? "busy" : ""}>
                    <span className="pl-at">{span2(e.start, e.end)}</span>
                    <span>{e.title}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <h2 className="pl-cap">Past your {t.hardStop} stop</h2>
        )}

        <h2 className="pl-cap pl-gap">To do</h2>
        <div className="pl-ticks">
          {t.tiles.map((i) => {
            const done = ticked[i.id] ?? i.done;
            return (
              <div key={i.id} className={`pl-todo pl-tick${done ? " done" : ""}`} style={{ ["--c" as string]: `var(--area-${i.group})` }}>
                <input
                  type="checkbox"
                  checked={done}
                  aria-label={`Done: ${i.title}`}
                  onChange={() => tick(i.id, done, async () => void (await setItemStatus(i.id, done ? "active" : "done")))}
                />
                <Link href={`/items/${i.id}`} className="pl-nm">
                  {i.title}
                </Link>
                {i.note && !done && <span className={`pl-note${i.warn ? " warn" : ""}`}>{i.note}</span>}
              </div>
            );
          })}
          {!t.tiles.length && <span className="pl-empty">Nothing on today. Drag something onto today&apos;s row below.</span>}
        </div>

        {t.basics.length > 0 && (
          <div className="pl-rout">
            <span className="pl-cap">Basics</span>
            {t.basics.map((b) => {
              const on = ticked[b.id] ?? b.done;
              return (
                <label key={b.id}>
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() =>
                      tick(b.id, on, async () =>
                        b.kind === "routine" ? await toggleRoutineKept(b.id, t.day) : await setItemStatus(b.id, on ? "active" : "done"),
                      )
                    }
                  />
                  {b.name}
                </label>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
