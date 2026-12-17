import { Link } from 'react-router-dom'
import {
  FELT_LABEL,
  isLighter,
  LIGHTER_NOTE,
  loadScale,
  phaseName,
  phaseSpans,
  retestRows,
  SPIKE_NOTE,
  testValueText,
  type Felt,
  type LoadWeek,
} from '../lib/block'
import type { PlanWeek } from '../lib/plan'
import { TESTS } from '../lib/profile'

/**
 * The 8-week block on the Plan page (contract v1.56): the week bar, the felt chips, the weekly load chart and the retest
 * card. Pure view code; the page owns the data.
 */

/** "Week 3 of 8 · Base", the 8-cell bar (tap a week to see it), and the phase labels under it. */
export function BlockBar({ weeks, current, selected, onSelect }: { weeks: PlanWeek[]; current: number; selected: number; onSelect: (w: number) => void }) {
  const sel = weeks.find((w) => w.week === selected) ?? weeks[0]
  const spans = phaseSpans(weeks)
  return (
    <section className="card block-bar" aria-label="Your 8-week block">
      <div className="block-head">
        <h2 className="block-title">
          Week {sel.week} of {weeks.length} · {phaseName(sel)}
        </h2>
        {sel.week !== current && (
          <button type="button" className="link-btn" onClick={() => onSelect(current)}>
            Back to this week
          </button>
        )}
      </div>
      <div className="block-cells" role="group" aria-label="Weeks">
        {weeks.map((w) => (
          <button
            key={w.week}
            type="button"
            className={`block-cell phase-${w.phase}` + (w.week === current ? ' now' : '')}
            aria-pressed={w.week === selected}
            aria-current={w.week === current ? 'date' : undefined}
            aria-label={`Week ${w.week}, ${w.label}${w.week === current ? ', this week' : ''}`}
            onClick={() => onSelect(w.week)}
          >
            {w.week}
          </button>
        ))}
      </div>
      <div className="block-spans" aria-hidden="true">
        {spans.map((s) => (
          <span key={s.from} style={{ gridColumn: `${s.from} / ${s.to + 1}` }}>
            {s.from === s.to ? phaseName(s) : `${phaseName(s)} W${s.from}–${s.to}`}
          </span>
        ))}
      </div>
      {isLighter(sel) && <p className="block-lighter">{LIGHTER_NOTE}</p>}
    </section>
  )
}

/** "How did it feel?" Easy / OK / Hard, shown once a session is marked done. */
export function FeltChips({ value, onPick }: { value: Felt | null; onPick: (f: Felt) => void }) {
  return (
    <div className="felt" role="group" aria-label="How did it feel?">
      <span className="felt-q">How did it feel?</span>
      <span className="felt-chips">
        {(Object.keys(FELT_LABEL) as Felt[]).map((f) => (
          <button key={f} type="button" className={'chip small' + (value === f ? ' on' : '')} aria-pressed={value === f} onClick={() => onPick(f)}>
            {FELT_LABEL[f]}
          </button>
        ))}
      </span>
    </div>
  )
}

/** Weekly load: a pair of bars per week (planned = outline, done = filled); a spike week is marked. The note is for the current week. */
export function LoadChart({ weeks, current }: { weeks: LoadWeek[]; current: number }) {
  if (weeks.length === 0) return null
  const bars = loadScale(weeks)
  const spikeNow = weeks.find((w) => w.week === current)?.spike === true
  const summary = weeks.map((w) => `Week ${w.week}: ${w.done} done, load ${w.load}${w.spike ? ', spike' : ''}`).join('. ')
  return (
    <section className="card load-card" aria-labelledby="pl-load">
      <h2 id="pl-load" className="block-title">
        Training load
      </h2>
      <div className="load-bars" role="img" aria-label={summary}>
        {bars.map((b) => (
          <div key={b.week} className={'load-col' + (b.week === current ? ' now' : '') + (b.spike ? ' spike' : '')}>
            <div className="load-stack">
              <span className="load-planned" style={{ height: `${Math.round(b.planned * 100)}%` }} />
              <span className="load-done" style={{ height: `${Math.round(b.load * 100)}%` }} />
            </div>
            <span className="load-wk">{b.week}</span>
          </div>
        ))}
      </div>
      <p className="muted small load-key">Outline: planned. Filled: done, adjusted for how it felt.</p>
      {spikeNow && <p className="load-spike">{SPIKE_NOTE}</p>}
    </section>
  )
}

const testLabel = (key: string) => TESTS.find((t) => t.key === key)?.label ?? key

/** Week 8: "Retest your strength" opens Profile → Strength; after saving, before vs after per test. */
export function RetestCard({
  tests,
  firstTest,
  before,
  after,
  gradeBefore,
  gradeAfter,
  done,
  units,
}: {
  tests: string[]
  firstTest: string
  before: Record<string, number | string | null> | null
  after: Record<string, number | string | null> | null
  gradeBefore: string | null
  gradeAfter: string | null
  done: boolean
  units: 'metric' | 'imperial'
}) {
  const rows = retestRows(tests, before, after)
  return (
    <section className="card retest-card" aria-labelledby="pl-retest">
      <h2 id="pl-retest" className="block-title">
        Retest your strength
      </h2>
      {!done ? (
        <>
          <p>Do the retest session, then enter your new numbers. We will show how far you came.</p>
          <Link className="btn wide" to={`/account?retest=${encodeURIComponent(firstTest)}`}>
            Enter your new numbers
          </Link>
        </>
      ) : (
        <>
          {gradeBefore && gradeAfter && (
            <p className="retest-grade">
              Estimated grade <strong>{gradeBefore}</strong> → <strong>{gradeAfter}</strong>
            </p>
          )}
          <ul className="retest-rows">
            {rows.map((r) => (
              <li key={r.key}>
                <span className="retest-name">{testLabel(r.key)}</span>
                <span className="retest-vals">
                  {testValueText(r.key, r.before, units)} → <strong>{testValueText(r.key, r.after, units)}</strong>
                </span>
              </li>
            ))}
          </ul>
          <Link className="link-btn" to={`/account?retest=${encodeURIComponent(firstTest)}`}>
            Edit your numbers
          </Link>
        </>
      )}
    </section>
  )
}
