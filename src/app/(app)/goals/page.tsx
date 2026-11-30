import { todayStr } from "@/lib/dates";
import {
  ASSUMPTIONS,
  GOAL_PLANS,
  currentMilestone,
  currentPhase,
  fmtMonthYear,
  mapPct,
  mapTicks,
} from "@/lib/goalPlan";
import { ScienceToggle } from "@/components/ScienceToggle";

export default function GoalsPage() {
  const today = todayStr();
  const todayPct = mapPct(today);
  const ticks = mapTicks();

  return (
    <div id="goals" className="goals gl-science">
      <header className="gl-head">
        <div>
          <h1 className="gl-h1">Three goals to 2028</h1>
          <p className="gl-lede">Where you are, who you&apos;re becoming, and the next step on each goal small enough to take this week.</p>
        </div>
        <ScienceToggle target="goals" />
      </header>

      <section className="card-focus gl-focus" aria-label="This week">
        <h2>This week, one step on each goal</h2>
        <p className="gl-sub">Each step has a when and a where, so it doesn&apos;t wait for a free moment.</p>
        <p className="gl-sci">
          <b>Implementation intentions.</b> &ldquo;If situation X, then I do Y&rdquo; plans roughly double follow-through on hard-to-start
          actions (Gollwitzer &amp; Sheeran, 2006, meta-analysis of 94 studies, d &asymp; .65).
        </p>
        {GOAL_PLANS.map((g) => {
          const m = g.milestones[currentMilestone(g, today)];
          return (
            <div key={g.slug} className="gl-step">
              <div className="gl-g">{g.name}</div>
              <div className="gl-what">{m.step ?? m.title}</div>
              <div className="gl-cue">
                {g.cue.when} <em>{g.cue.then}</em>
              </div>
            </div>
          );
        })}
      </section>

      <section className="gl-map">
        <h2 className="gl-h2">The road map</h2>
        <p className="gl-secsub">December 2026 to December 2028, all three goals on one calendar. Highlighted: the phase you&apos;re in now.</p>
        <div className="gl-scroll">
          <div className="gl-board">
            <div className="gl-axis">
              <div />
              <div className="gl-t">
                {ticks.map((t) => (
                  <span key={t.month} className={t.year ? "yr" : ""} style={{ left: `${mapPct(t.month)}%` }}>
                    {t.label}
                  </span>
                ))}
              </div>
            </div>
            {GOAL_PLANS.map((g) => {
              const cur = currentPhase(g, today);
              return (
                <div key={g.slug} className={`gl-lane${g.deadlines ? " has-dl" : ""}`}>
                  <div className="gl-name">{g.name}</div>
                  <div className="gl-track">
                    {ticks.map((t) => (
                      <div key={t.month} className="gl-grid" style={{ left: `${mapPct(t.month)}%` }} />
                    ))}
                    {g.phases.map((p, i) => {
                      const a = mapPct(p.from);
                      const b = mapPct(p.to);
                      return (
                        <div
                          key={p.label}
                          className={`gl-ph${i === cur ? " now" : ""}${p.end ? " end" : ""}`}
                          style={{ left: `calc(${a}% + 2px)`, width: `calc(${b - a}% - 4px)` }}
                          title={p.label}
                        >
                          {p.label}
                        </div>
                      );
                    })}
                    {g.deadlines?.map((d) => (
                      <div key={d.day} className="gl-dl" style={{ left: `${mapPct(d.day)}%` }}>
                        <span>{d.label}</span>
                      </div>
                    ))}
                    <div className="gl-today" style={{ left: `${todayPct}%` }} title="Today" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <p className="gl-note">
          Fall 2027 is the crowded season: PhD applications are due while the novel&apos;s full draft is meant to land. Applications have a hard
          deadline and the novel doesn&apos;t, so the novel is the one that slides if something has to.
        </p>
        <p className="gl-sci">
          <b>Proximal subgoals.</b> Breaking a distant goal into near, specific steps raised persistence and self-efficacy far more than the
          distant goal alone (Bandura &amp; Schunk, 1981). Each goal is drawn as phases of 2 to 6 months, so there&apos;s always a near finish line.
        </p>
      </section>

      {GOAL_PLANS.map((g) => {
        const cur = currentMilestone(g, today);
        const [first, ...rest] = g.science;
        return (
          <section key={g.slug} className="gl-goal">
            <div className="gl-who">
              <h3>{g.title}</h3>
              <p className="gl-idl">Who you&apos;re becoming</p>
              <p className="gl-id">{g.identity}</p>
              <div className="gl-floor">
                <div className="k">Keep it alive</div>
                <div className="v">{g.floor}</div>
              </div>
              {rest.map((s) => (
                <p key={s.name} className="gl-sci">
                  <b>{s.name}</b> {s.text}
                </p>
              ))}
            </div>
            <div>
              <div className="gl-contrast">
                <div>
                  <div className="k">Now</div>
                  <p>
                    <span className="gl-guess" title="My guess. Correct me.">{g.nowGuess}</span> {g.nowKnown}
                  </p>
                </div>
                <div className="end">
                  <div className="k">December 2028</div>
                  <p>{g.end}</p>
                </div>
              </div>
              <ol className="gl-path">
                {g.milestones.map((m, i) => (
                  <li key={m.title} className={`${i === cur ? "cur" : ""}${i < cur ? " past" : ""}${m.end ? " end" : ""}`}>
                    <span className="d">{fmtMonthYear(m.month)}</span>
                    <div className="m">
                      {m.title}
                      {m.hard && <small className="hard">{m.hard}</small>}
                      {m.note && <small>{m.note}</small>}
                    </div>
                  </li>
                ))}
              </ol>
              <div className="gl-woop">
                <div>
                  <div className="k">What&apos;s most likely to get in the way</div>
                  <p>{g.obstacle}</p>
                </div>
                <div className="plan">
                  <div className="k">Your plan for it</div>
                  <p>{g.plan}</p>
                </div>
              </div>
              {first && (
                <p className="gl-sci">
                  <b>{first.name}</b> {first.text}
                </p>
              )}
            </div>
          </section>
        );
      })}

      <section className="gl-assume">
        <h2>What I guessed about where you are</h2>
        <p>Marked in amber above. Tell Claude what&apos;s wrong and the dates move with it.</p>
        <ul>
          {ASSUMPTIONS.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
        <div className="gl-refs">
          Sources for the paths: Columbia Psychology postbac research requirements; APA/CGS April 15 offer resolution; Sean Ellis&apos;s 40%
          product-market-fit survey; QueryTracker and agent guidance on sci-fi debut length.
        </div>
      </section>
    </div>
  );
}
