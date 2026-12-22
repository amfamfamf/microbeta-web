import { Link } from 'react-router-dom'
import {
  changeDir,
  changeText,
  legendTypes,
  SESSION_TYPES,
  weekTypeLoad,
  loadVsPeak,
  phaseName,
  retestRows,
  typeLegend,
  testValueText,
  weekLoad,
  weekNote,
} from '../lib/block'
import type { PlanWeek } from '../lib/plan'
import { useScrollFade } from '../lib/useScrollFade'
import { V182_ON } from '../lib/flags'
import { TESTS } from '../lib/profile'

/** Height in px of the tallest bar; the percent label sits right above each bar. */
const BAR_MAX_PX = 112

/**
 * The block on the Plan page (a 9-week cycle since v1.63) as ONE card: "Week 3 of 9 · Train", a stacked bar chart (one bar per
 * week, height = the week's planned load, colours = the share of each area), the legend and a caption; and the retest card.
 * Pure view code; the page owns the data.
 */
export function BlockChart({ weeks, current, selected, onSelect }: { weeks: PlanWeek[]; current: number; selected: number; onSelect: (w: number) => void }) {
  const sel = weeks.find((w) => w.week === selected) ?? weeks[0]
  const loads = weeks.map(weekLoad)
  const changes = loadVsPeak(weeks)
  const max = Math.max(0.0001, ...loads.map((l) => l.total))
  const chartRef = useScrollFade<HTMLDivElement>(current) // 9 columns of 44 px do not fit a phone: scroll, with the current week centred
  const types = typeLegend(weeks) // v1.65: by session type; empty on an older API: stack by area as before
  return (
    <section className="card block-card" aria-label={`Your ${weeks.length}-week block`}>
      <h2 className="block-title">
        Week {sel.week} of {weeks.length} · {phaseName(sel)}
      </h2>
      {weekNote(sel) && <p className="block-lighter">{weekNote(sel)}</p>}
      {/* ONE scroller holds the bars and the legend, so they move together (the legend sits directly under the bars). */}
      <div ref={chartRef} className="block-scroll scroll-fade">
      <div className="block-scroll-in">
      <div className="block-chart" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(44px, 1fr))` }} role="group" aria-label="Weeks, tap one to see it">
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
              <span className="block-bar-slot">
                <span className={'block-delta ' + (pct === null ? 'none' : changeDir(pct))} aria-hidden="true">{pct === null ? '–' : changeText(pct)}</span>
                <span className="block-bar" style={{ height: `${Math.max(4, Math.round((l.total / max) * BAR_MAX_PX))}px` }}>
                  {bt ? (
                    SESSION_TYPES.map((t) => (bt[t.key] > 0 ? <span key={t.key} className={`bseg bseg-${t.key}`} style={{ flexGrow: bt[t.key] }} /> : null))
                  ) : (
                    <span className="bseg bseg-total" style={{ flexGrow: 1 }} />
                  )}
                </span>
              </span>
              <span className="block-wk">W{w.week}</span>
            </button>
          )
        })}
      </div>
      <ul className="block-legend" aria-label="Legend">
        {legendTypes(types.length ? types : SESSION_TYPES).map((a) => (
          <li key={a.key}>
            <span className={`lg-dot bseg-${a.key}`} aria-hidden="true" />
            {a.label}
          </li>
        ))}
      </ul>
      </div>
      </div>
    </section>
  )
}

/** The retest opens the Edit strength data page (the same screen as the profile's "Edit strength data" button). */
const RETEST_PATH = '/account/strength'
/** The edge (max hang) or rung (campus) a stored test was done on, mm; undefined = the default. */
const sizeOf = (key: string, tests: Record<string, number | string | null> | null | undefined): number | undefined => {
  const v = key === 'finger_1rm_added_kg' ? tests?.finger_edge_mm : key === 'campus_level' ? tests?.campus_rung_mm : undefined
  return typeof v === 'number' ? v : undefined
}
const testLabel = (key: string) => TESTS.find((t) => t.key === key)?.label ?? key

/**
 * Week 9 (v1.82): the week 8 test feeds this week. Results in: "Retest in: new grade V7". Not yet: the prompt, with a link to Edit strength data.
 */
export function RetestIn({ data }: { data: { entered: boolean; grade: string | null } }) {
  return (
    <section className="card retest-card" aria-labelledby="pl-retest-in">
      <h2 id="pl-retest-in" className="block-title">
        Retest in
      </h2>
      {data.entered ? (
        <p>{data.grade ? <>New grade <strong>{data.grade}</strong></> : 'Your week 8 numbers are in.'}</p>
      ) : (
        <>
          <p>Enter your week 8 test results: this week’s targets then follow your new numbers.</p>
          <Link className="btn wide" to={RETEST_PATH}>
            Enter your new numbers
          </Link>
        </>
      )}
    </section>
  )
}

/** The retest week (week 8; read from `retest`): "Retest your strength" opens Edit strength data; after saving, before vs after per test. */
export function RetestCard({
  tests,
  before,
  after,
  gradeBefore,
  gradeAfter,
  done,
  units,
  easyDays,
}: {
  tests: string[]
  before: Record<string, number | string | null> | null
  after: Record<string, number | string | null> | null
  gradeBefore: string | null
  gradeAfter: string | null
  done: boolean
  units: 'metric' | 'imperial'
  /** v1.82: the easy or rest days before the test (shown when the backend sends it and `V182_ON`). */
  easyDays?: number
}) {
  const rows = retestRows(tests, before, after)
  return (
    <section className="card retest-card" aria-labelledby="pl-retest">
      <h2 id="pl-retest" className="block-title">
        Retest your strength
      </h2>
      {!done ? (
        <>
          <p>{V182_ON && easyDays ? `Test after ${easyDays === 2 ? 'two' : easyDays} easy days, then enter your new numbers.` : 'Do the retest session, then enter your new numbers.'} We will show how far you came.</p>
          <Link className="btn wide" to={RETEST_PATH}>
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
          <Link className="link-btn" to={RETEST_PATH}>
            Edit your numbers
          </Link>
        </>
      )}
    </section>
  )
}
