import { Link } from 'react-router-dom'
import {
  changeIsHigh,
  changeText,
  LOAD_AREAS,
  loadVsPeak,
  phaseName,
  retestRows,
  typeLegend,
  weekTypeLoad,
  testValueText,
  weekLoad,
  weekNote,
  weekStartLabel,
} from '../lib/block'
import type { PlanWeek } from '../lib/plan'
import { useScrollFade } from '../lib/useScrollFade'
import { TESTS } from '../lib/profile'

const phaseSlug = (n: string) => n.toLowerCase().replace(/[^a-z]+/g, '-')

/**
 * The block on the Plan page (a 9-week cycle since v1.63) as ONE card: "Week 3 of 9 · Train", a stacked bar chart (one bar per
 * week, height = the week's planned load, colours = the share of each area), the legend and a caption; and the retest card.
 * Pure view code; the page owns the data.
 */
export function BlockChart({ weeks, startedOn, current, selected, onSelect }: { weeks: PlanWeek[]; startedOn?: string; current: number; selected: number; onSelect: (w: number) => void }) {
  const sel = weeks.find((w) => w.week === selected) ?? weeks[0]
  const loads = weeks.map(weekLoad)
  const changes = loadVsPeak(weeks)
  const max = Math.max(0.0001, ...loads.map((l) => l.total))
  const chartRef = useScrollFade<HTMLDivElement>(current) // 9 columns of 44 px do not fit a phone: scroll, with the current week centred
  const phaseSet = Array.from(new Set(weeks.map(phaseName)))
  const types = typeLegend(weeks) // v1.65: by session type; empty on an older API: stack by area as before
  const startLabel = weekStartLabel(startedOn, sel.week)
  return (
    <section className="card block-card" aria-label={`Your ${weeks.length}-week block`}>
      <div className="block-head">
        <div>
          <h2 className="block-title">
            Week {sel.week} of {weeks.length} · {phaseName(sel)}
          </h2>
          {startLabel && <p className="muted small block-when">Starts {startLabel}</p>}
        </div>
        {sel.week !== current && (
          <button type="button" className="link-btn" onClick={() => onSelect(current)}>
            Back to this week
          </button>
        )}
      </div>
      {weekNote(sel) && <p className="block-lighter">{weekNote(sel)}</p>}
      <div ref={chartRef} className="block-chart scroll-fade" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(44px, 1fr))` }} role="group" aria-label="Weeks, tap one to see it">
        {weeks.map((w, i) => {
          const pct = changes[i]
          const l = loads[i]
          const bt = types.length ? weekTypeLoad(w) : null
          return (
            <button
              key={w.week}
              type="button"
              className={'block-col' + (w.week === current ? ' now' : '') + (w.week === selected ? ' sel' : '')}
              aria-pressed={w.week === selected}
              aria-current={w.week === current ? 'date' : undefined}
              data-active={w.week === selected ? 'true' : undefined}
              aria-label={`Week ${w.week}, ${phaseName(w)}${pct === null ? '' : `, load ${changeText(pct)} on your highest earlier week`}${w.week === current ? ', this week' : ''}`}
              onClick={() => onSelect(w.week)}
            >
              <span className={`block-phase ph-${phaseSlug(phaseName(w))}`} aria-hidden="true" />
              <span className={'block-delta' + (pct === null ? ' none' : changeIsHigh(pct) ? ' high' : ' ok')}>{pct === null ? '–' : changeText(pct)}</span>
              <span className="block-bar-slot">
                <span className="block-bar" style={{ height: `${Math.max(4, Math.round((l.total / max) * 100))}%` }}>
                  {bt
                    ? types.map((t) => (bt[t.key] > 0 ? <span key={t.key} className={`bseg bseg-${t.key}`} style={{ flexGrow: bt[t.key] }} /> : null))
                    : l.areas
                      ? LOAD_AREAS.map((a) => (l.areas![a.key] > 0 ? <span key={a.key} className={`bseg bseg-${a.key}`} style={{ flexGrow: l.areas![a.key] }} /> : null))
                      : <span className="bseg bseg-technique" style={{ flexGrow: 1 }} />}
                </span>
              </span>
              <span className="block-wk">W{w.week}</span>
            </button>
          )
        })}
      </div>
      <p className="muted small block-explain">The percent above each bar is that week&apos;s load against your highest earlier week.</p>
      <ul className="block-legend block-legend-phase" aria-label="Week types">
        {phaseSet.map((n) => (
          <li key={n}>
            <span className={`lg-bar ph-${phaseSlug(n)}`} aria-hidden="true" />
            {n}
          </li>
        ))}
      </ul>
      <ul className="block-legend" aria-label={types.length ? 'Load by session type' : 'Load by area'}>
        {(types.length ? types : LOAD_AREAS).map((a) => (
          <li key={a.key}>
            <span className={`lg-dot bseg-${a.key}`} aria-hidden="true" />
            {a.label}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** The Profile page of the strength area that holds this test (back returns here). */
const retestPath = (key: string) => `/account/${TESTS.find((t) => t.key === key)?.area ?? ''}`.replace(/\/$/, '')
/** The edge (max hang) or rung (campus) a stored test was done on, mm; undefined = the default. */
const sizeOf = (key: string, tests: Record<string, number | string | null> | null | undefined): number | undefined => {
  const v = key === 'finger_1rm_added_kg' ? tests?.finger_edge_mm : key === 'campus_level' ? tests?.campus_rung_mm : undefined
  return typeof v === 'number' ? v : undefined
}
const testLabel = (key: string) => TESTS.find((t) => t.key === key)?.label ?? key

/** The retest week (week 8; read from `retest`): "Retest your strength" opens Profile → Strength; after saving, before vs after per test. */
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
          <Link className="btn wide" to={retestPath(firstTest)}>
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
                  {testValueText(r.key, r.before, units, sizeOf(r.key, before))} → <strong>{testValueText(r.key, r.after, units, sizeOf(r.key, after))}</strong>
                </span>
              </li>
            ))}
          </ul>
          <Link className="link-btn" to={retestPath(firstTest)}>
            Edit your numbers
          </Link>
        </>
      )}
    </section>
  )
}
