import { useState } from 'react'
import { readHelper, showHelper, writeHelper } from '../lib/helperLine'

/** Counts the visit once per page load of this id (React StrictMode runs the initializer twice in dev). */
const counted = new Map<string, number>()

/** An instruction as one muted line: first 3 visits of the page, or until dismissed. */
export function HelperLine({ id, children }: { id: string; children: string }) {
  const [state] = useState(() => {
    const s = readHelper(id)
    const last = counted.get(id)
    if (last === undefined || Date.now() - last > 1500) {
      s.visits += 1
      writeHelper(id, s)
    }
    counted.set(id, Date.now())
    return s
  })
  const [gone, setGone] = useState(false)
  if (gone || !showHelper(state)) return null
  return (
    <p className="helper-line muted small">
      <span>{children}</span>
      <button
        type="button"
        className="helper-x"
        aria-label="Dismiss tip"
        onClick={() => {
          writeHelper(id, { ...state, dismissed: true })
          setGone(true)
        }}
      >
        ×
      </button>
    </p>
  )
}
