import type { TestDef } from './profile.ts'

/**
 * `GET /strength/options` (public, static; contract v1.97): the tests with their label, unit, help and limits, and the areas in display
 * order. The web keeps its own built-in definitions (`ALL_TESTS` in `profile.ts`) as the safe fallback and as the source of the limits it
 * enforces; what it takes from the backend when the fetch works is the WORDS: each test's `label` and `help`. Pure and node-tested.
 */
export interface OptionTest {
  test: string
  label: string
  help: string
  area: string
}
export interface StrengthOptions {
  tests: Map<string, OptionTest>
  /** Area keys in the backend's display order (`areas[].order`). */
  areaOrder: string[]
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null
const text = (x: unknown): string => (typeof x === 'string' ? x.trim() : '')

/** Reads the response defensively: null when it has no usable `tests`. Entries without a key or a label are skipped. */
export function parseStrengthOptions(body: unknown): StrengthOptions | null {
  if (!isObj(body) || !Array.isArray(body.tests)) return null
  const tests = new Map<string, OptionTest>()
  for (const t of body.tests) {
    if (!isObj(t) || !text(t.test) || !text(t.label)) continue
    tests.set(text(t.test), { test: text(t.test), label: text(t.label), help: text(t.help), area: text(t.area) })
  }
  if (tests.size === 0) return null
  const areas = Array.isArray(body.areas) ? body.areas.filter(isObj).filter((a) => text(a.area)) : []
  const areaOrder = areas
    .map((a, i) => ({ area: text(a.area), order: typeof a.order === 'number' ? a.order : i + 1 }))
    .sort((a, b) => a.order - b.order)
    .map((a) => a.area)
  return { tests, areaOrder }
}

/** The built-in tests with the backend's label and help where it sent them. Keys, areas, kinds and limits stay the web's. */
export function withOptions(tests: TestDef[], o: StrengthOptions | null): TestDef[] {
  if (!o) return tests
  return tests.map((t) => {
    const b = o.tests.get(t.key)
    return b ? { ...t, label: b.label || t.label, how: b.help || t.how } : t
  })
}
