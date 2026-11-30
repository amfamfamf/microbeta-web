import { APP_WORD, progressPct, type AppState } from '../lib/status'

/**
 * Status symbol next to a name (My climbs tiles): a shape per state, never colour alone, plus the word for screen
 * readers. Uploading ↑, Analyzing pulse ring, Analyzed ✓, Failed ⚠.
 */
export function StatusMark({ state }: { state: AppState }) {
  return (
    <span className={`status-mark ${state}`} title={APP_WORD[state]}>
      {state === 'analyzing' ? <span className="pulse" aria-hidden /> : <span aria-hidden>{state === 'uploading' ? '↑' : state === 'analyzed' ? '✓' : '⚠'}</span>}
      <span className="sr-only">{APP_WORD[state]}</span>
    </span>
  )
}

/** The status pill (route page, job page): the same four words. */
export function StatusPill({ state }: { state: AppState }) {
  return (
    <span className={`pill ${state}`}>
      {(state === 'analyzing' || state === 'uploading') && <span className="pulse" aria-hidden />}
      {state === 'analyzed' && <span aria-hidden>✓ </span>}
      {APP_WORD[state]}
    </span>
  )
}

/**
 * Progress bar plus percentage, wherever a video shows Uploading or Analyzing. `pct` null = no number yet (v1.25
 * progress not reported): an indeterminate bar and the word alone.
 */
export function ProgressLine({ label, pct }: { label: 'Uploading' | 'Analyzing'; pct: number | null | undefined }) {
  const p = progressPct(pct)
  return (
    <div className="progress-line">
      <div
        className={'progress' + (p == null ? ' indeterminate' : '')}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={p ?? undefined}
      >
        <div className="progress-bar" style={p == null ? undefined : { width: `${p}%` }} />
      </div>
      <span className="progress-text small">
        {label}
        {p != null && ` ${p}%`}
      </span>
    </div>
  )
}
