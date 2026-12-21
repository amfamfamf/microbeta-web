import { useEffect, useState } from 'react'

const R = 19
const C = 2 * Math.PI * R

/** A 44 px progress ring: the area's grade inside, its progress as the accent fill on the --border track. */
export function AreaRing({ grade, fill, label }: { grade: string; fill: number; label: string }) {
  const [f, setF] = useState(0)
  useEffect(() => {
    const id = requestAnimationFrame(() => setF(fill))
    return () => cancelAnimationFrame(id)
  }, [fill])
  const text = grade.startsWith('below') ? '<' + grade.slice(6) : grade
  return (
    <span className="area-ring" role="img" aria-label={`${label}: ${grade.startsWith('below') ? 'Below ' + grade.slice(6) : grade}`}>
      <svg viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <circle cx="22" cy="22" r={R} fill="none" strokeWidth="4" className="ring-track" />
        <circle cx="22" cy="22" r={R} fill="none" strokeWidth="4" strokeLinecap="round" className="ring-fill" strokeDasharray={C} strokeDashoffset={C * (1 - Math.max(0, Math.min(1, f)))} transform="rotate(-90 22 22)" />
      </svg>
      <span className="ring-text" aria-hidden="true">{text}</span>
    </span>
  )
}
