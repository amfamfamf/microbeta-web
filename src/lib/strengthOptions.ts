import { PHASE_TESTS, type PhaseInfo, type PhaseTestKey, type TestDef } from './profile.ts'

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
  /** v1.99: the two phase tests (`kind: "phase"`) with their phases, steps and cue. */
  phaseTests: Map<string, PhaseInfo>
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
  const phaseTests = new Map<string, PhaseInfo>()
  for (const t of body.tests) {
    const list = t && isObj(t) ? (t.kind === 'level' ? t.levels : t.kind === 'phase' ? t.phases : null) : null
    if (!isObj(t) || !Array.isArray(list)) continue
    const key = text(t.test)
    if (key !== 'target_tap' && key !== 'calf_raise') continue
    const phases = list.filter(isObj).map((p) => ({ value: Number(p.value), name: text(p.name), description: text(p.description) })).filter((p) => Number.isInteger(p.value) && p.name)
    if (phases.length === 0) continue
    const base = PHASE_TESTS[key]
    phaseTests.set(key, {
      ...base,
      label: text(t.label) || base.label,
      help: text(t.help) || base.help,
      steps: Array.isArray(t.steps) ? t.steps.map(text).filter(Boolean) : base.steps,
      cue: text(t.cue) || base.cue,
      phases,
    })
  }
  const areas = Array.isArray(body.areas) ? body.areas.filter(isObj).filter((a) => text(a.area)) : []
  const areaOrder = areas
    .map((a, i) => ({ area: text(a.area), order: typeof a.order === 'number' ? a.order : i + 1 }))
    .sort((a, b) => a.order - b.order)
    .map((a) => a.area)
  return { tests, phaseTests, areaOrder }
}

/** The built-in tests with the backend's label and help where it sent them. Keys, areas, kinds and limits stay the web's. */
export function withOptions(tests: TestDef[], o: StrengthOptions | null): TestDef[] {
  if (!o) return tests
  return tests.map((t) => {
    const b = o.tests.get(t.key)
    // The web keeps its own name for the max hang ("Max hang"), whatever the backend calls it.
    return b ? { ...t, label: t.key === 'finger_1rm_added_kg' ? t.label : b.label || t.label, how: b.help || t.how } : t
  })
}

/** The words of one phase test: the backend's when the options came, else the built-in copy. */
export const phaseInfo = (key: PhaseTestKey, o: StrengthOptions | null): PhaseInfo => o?.phaseTests.get(key) ?? PHASE_TESTS[key]
