import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ErrorBox, Spinner } from '../components/Layout'
import { ResultView } from '../components/ResultView'
import { fetchJson } from '../lib/api'
import type { Fall, FeaturesJson, Ghost, ResultJson } from '../lib/types'

/**
 * Result view on a local fixture. `#/demo?empty=1` shows the no-cue state.
 * `#/demo?legacy=1` drops the v1.5 attempt and v1.8 fall-reason fields to check the path used by older results.
 * `#/demo?dyno=1` makes attempt 2 a missed dyno (v1.8) to check that label.
 * The demo has hand-made v1.11 ghosts on cues 1 and 2 (`#/demo?ghost=0` turns them off). Not model output.
 */
export function Demo() {
  const [params] = useSearchParams()
  const empty = params.get('empty') === '1'
  const legacy = params.get('legacy') === '1'
  const dyno = params.get('dyno') === '1'
  const ghosts = params.get('ghost') !== '0'
  const [data, setData] = useState<{ result: ResultJson; features: FeaturesJson } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const base = `${import.meta.env.BASE_URL}demo/`

  useEffect(() => {
    let cancelled = false
    Promise.all([
      fetchJson<ResultJson>(`${base}${empty ? 'result-empty.json' : 'result.json'}`, 'demo result'),
      fetchJson<FeaturesJson>(`${base}features.json`, 'demo overlay data'),
    ])
      .then(([result, features]) => {
        if (cancelled) return
        const r = legacy ? stripV15(result) : dyno ? asDyno(result) : result
        setData({ result: ghosts ? withDemoGhosts(r, features) : r, features })
      })
      .catch((e: Error) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [base, empty, legacy, dyno, ghosts])

  if (error) return <ErrorBox message={error} />
  if (!data) return <Spinner label="Loading demo…" />
  return (
    <div className="stack">
      <div className="banner info">
        Demo: a synthetic 6-second clip of a stick-figure climber with two attempts.{' '}
        {empty ? <Link to="/demo">Show the version with cues</Link> : <Link to="/demo?empty=1">Show the “no cue” version</Link>}{' · '}
        <Link to="/demo/tap">Try the tap-the-hold step</Link>
      </div>
      <ResultView result={data.result} features={data.features} videoUrl={`${base}video.mp4`} />
    </div>
  )
}

function stripV15(r: ResultJson): ResultJson {
  const top = r.attempts?.[r.cues[0]?.attempt ?? 0]
  const oldFall = (f: Fall | null): Fall | null => {
    if (!f) return f
    const { frame, drop_frame, time, confidence } = f
    return { frame, drop_frame, time, confidence, kind: f.kind === 'unclear' || f.kind === 'dyno' ? 'hand_off' : f.kind }
  }
  return {
    ...r,
    fall: oldFall(r.fall),
    attempts: undefined,
    cues: (top?.cues ?? r.cues).map((c) => ({ ...c, attempt: undefined, occurrences: undefined })),
  }
}

function asDyno(r: ResultJson): ResultJson {
  const atts = r.attempts?.map((a) =>
    a.index === 1 && a.fall
      ? {
          ...a,
          fall: {
            ...a.fall,
            kind: 'dyno' as const,
            kind_confidence: 0.66,
            kind_scores: { dyno: 0.66, short_reach: 0.38, foot_cut_then_off: 0.3, swing_off: 0.12, barn_door: 0.05, hand_off: 0.1 },
            evidence: [
              { kind: 'launch' as const, frame: a.fall.frame - 12, time: +(a.fall.time - 0.4).toFixed(2) },
              { kind: 'apex' as const, frame: a.fall.frame - 3, time: +(a.fall.time - 0.1).toFixed(2), extra: { apex_gap: 0.4 } },
            ],
            dyno: { cause: 'short' as const, apex_gap: 0.4, aim_err_deg: 6 },
          },
        }
      : a,
  )
  return { ...r, attempts: atts }
}

/**
 * Hand-made ghosts for the demo (contract v1.11 shape): the climber's own pose around a cue, moved along a smooth
 * ramp. Cue 1: the body rises up to 60 px ("Drive higher"). Cue 2: it shifts up and toward the wall ("Reach closer").
 */
function withDemoGhosts(r: ResultJson, f: FeaturesJson): ResultJson {
  const n = f.keypoints.length
  const make = (cueIndex: number, kind: string, label: string, dx: number, dy: number): Ghost | null => {
    const cue = r.cues[cueIndex]
    if (!cue) return null
    const start = Math.max(0, cue.frame - 20)
    const end = Math.min(n - 1, cue.frame + 15)
    const keypoints: Ghost['keypoints'] = []
    const cog: Ghost['cog'] = []
    for (let i = start; i <= end; i++) {
      const u = (i - start) / Math.max(1, end - start)
      const k = u * u * (3 - 2 * u) // smoothstep
      const kp = f.keypoints[i]
      keypoints.push(kp ? kp.map((p) => (p ? [+(p[0] + dx * k).toFixed(1), +(p[1] + dy * k).toFixed(1)] : null)) : null)
      const c = f.cog[i]
      cog.push(c ? [+(c[0] + dx * k).toFixed(1), +(c[1] + dy * k).toFixed(1)] : null)
    }
    return { cue_index: cueIndex, kind, label, start_frame: start, end_frame: end, keypoints, cog, confidence: 0.6 }
  }
  const ghosts = [make(0, 'dyno_drive', 'Drive higher', 0, -60), make(1, 'reach_closer', 'Reach closer', 24, -30)]
  return { ...r, ghosts: ghosts.filter((g): g is Ghost => g != null) }
}

