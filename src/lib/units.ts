import type { Units } from './profile'

export const UNITS_KEY = 'ss-units'
export const unitsKey = (uid: string) => `${UNITS_KEY}:${uid}`

/** The user's units: last choice, else imperial for US English, else metric. */
export function startUnits(uid: string): Units {
  try {
    const u = localStorage.getItem(unitsKey(uid)) ?? localStorage.getItem(UNITS_KEY)
    if (u === 'metric' || u === 'imperial') return u
  } catch {
    // Storage blocked: fall through.
  }
  return navigator.language === 'en-US' ? 'imperial' : 'metric'
}
