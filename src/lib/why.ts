import { V182_ON } from './flags.ts'
import { equipmentBullets, injuryName, list, TRAINED_TESTS, type Plan, type PlanInputs, type PlanSession } from './plan.ts'

/**
 * "Why this plan fits you": four short sections in a fixed order (recent attempts, limiters, injuries, climbing profile),
 * plus equipment when the plan swapped for it. Uses the backend's structured `plan.why` when it is sent; otherwise computes
 * the same from the plan. Pure and node-tested. A section is dropped only when it has neither text nor a button.
 */
export interface WhySection {
  key: 'summary' | 'attempts' | 'limiters' | 'secondary' | 'injuries' | 'profile' | 'equipment'
  title: string
  text: string
  /** A ghost button: a route, or the Edit injuries sheet. */
  cta?: { label: string; to: string }
  bullets?: string[]
}

const MAX_NAMES = 3
const lower = (s: string) => s.trim().toLowerCase()
const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))]
const MAX_ADDED = 4
const few = (xs: string[], max = MAX_NAMES) => list(xs.slice(0, max))

const AREA_WORDS: Record<string, string> = { general: 'pulling', max: 'finger strength', power: 'power', power_endurance: 'power endurance', tension: 'core tension', board: 'board strength' }

/** Exercise names of a week's sessions (training blocks only), lowercase. */
const blockNames = (sessions: PlanSession[] | undefined): Set<string> => new Set((sessions ?? []).flatMap((s) => (s.blocks ?? []).map((b) => lower(b.name))).filter(Boolean))

/** What the injuries took out and what stands in: names in the healed plan but not in this one, and the other way round. */
export function swapsFromDiff(plan: Plan): { from: string[]; to: string[] } {
  const healed = plan.without_injuries?.sessions
  if (!Array.isArray(healed) || healed.length === 0) return { from: [], to: [] }
  const now = blockNames(plan.sessions)
  const was = blockNames(healed)
  return { from: [...was].filter((n) => !now.has(n)), to: [...now].filter((n) => !was.has(n)) }
}

export function whySections(plan: Plan, inputs?: PlanInputs | null, v182 = V182_ON): WhySection[] {
  const out: WhySection[] = []
  const why = plan.why ?? null

  // v1.83: an LLM plan opens with its coach summary (an older `summary` counts only on an LLM plan; rule plans show none, as before).
  const summary = (plan.coach_summary?.trim() || (plan.text_source === 'llm' ? plan.summary?.trim() : '')) || ''
  if (summary) out.push({ key: 'summary', title: 'Your plan', text: summary })

  // a) Recent attempts.
  if (plan.focus.length > 0) {
    const cats = plan.focus.map((f) => f.category.toLowerCase())
    const drills = plan.focus.filter((f) => plan.sessions.some((s) => s.title.toLowerCase().includes(f.category.toLowerCase()))).map((f) => f.category.toLowerCase())
    const about = list(plan.focus.map((f) => `${f.category.toLowerCase()} (${f.count})`))
    out.push({
      key: 'attempts',
      title: 'Your recent attempts',
      text: `Most coaching tips from your last 30 days of attempts were about ${about}. ${drills.length ? `Your sessions have ${list(drills)} drills for that.` : `That points the plan at ${list(cats)}.`}`,
      cta: { label: 'Add attempts', to: '/groups/new' },
    })
  } else {
    out.push({ key: 'attempts', title: 'Your recent attempts', text: "You haven't uploaded any videos recently. Once you do, we'll tailor the plan to improve your technique.", cta: { label: 'Upload video', to: '/groups/new' } })
  }

  // b) Limiters.
  const rows = plan.strength ?? []
  const trained = rows.filter((g) => TRAINED_TESTS.includes(g.test))
  // v1.82: the second focus is its own, smaller section; without the flag it is ignored.
  const second = v182 ? (why?.limiters ?? []).find((l) => l.secondary) : undefined
  const primaries = (why?.limiters ?? []).filter((l) => !l.secondary)
  const written = uniq(primaries.map((l) => l.text?.trim() ?? '').filter(Boolean)) // v1.83: the LLM's own lines
  if (written.length > 0) {
    out.push({ key: 'limiters', title: 'Your limiters', text: written.join(' ') })
  } else if (primaries.length > 0) {
    const names = uniq(primaries.map((l) => lower(l.label || AREA_WORDS[l.area] || l.area)))
    const added = uniq(primaries.flatMap((l) => (l.added ?? []).map(lower)))
    out.push({ key: 'limiters', title: 'Your limiters', text: `Your physical limiters are ${list(names)}${added.length ? `, so we've added ${few(added, MAX_ADDED)} to the plan` : ', so the plan trains them'}.` })
  } else if (trained.length > 0) {
    const gaps = trained.filter((g) => g.gap).length
    out.push({
      key: 'limiters',
      title: 'Your limiters',
      text: gaps > 0
        ? `${gaps === trained.length ? (gaps === 1 ? 'Your test is' : 'Your tests are') : `${gaps} of your ${trained.length} tests ${gaps === 1 ? 'is' : 'are'}`} below the target for your grade, so the plan trains ${gaps === 1 ? 'it' : 'them'}.`
        : 'Your strength matches your grade, so the plan balances it.',
    })
  } else if (rows.length > 0) {
    out.push({ key: 'limiters', title: 'Your limiters', text: 'Your tests show your level but do not change the plan. Add a weighted pull-up or max hang and the plan will train your weak spots.', cta: { label: 'Add strength data', to: '/account/strength' } })
  } else {
    out.push({ key: 'limiters', title: 'Your limiters', text: 'Add your strength tests in your profile and the plan will use them.', cta: { label: 'Add strength data', to: '/account/strength' } })
  }

  if (second?.text?.trim()) {
    out.push({ key: 'secondary', title: 'Second focus', text: second.text.trim() })
  } else if (second) {
    const name = lower(second.label || AREA_WORDS[second.area] || second.area)
    out.push({ key: 'secondary', title: 'Second focus', text: `${name.charAt(0).toUpperCase()}${name.slice(1)} is close behind, so about one session in three works on it${second.added?.length ? `: ${few(second.added.map(lower), MAX_ADDED)}` : ''}.` })
  }

  // c) Injuries (current ones only: a past injury counts as no injury).
  const current = (inputs?.profile?.injuries ?? []).filter((i) => i && i.status !== 'past')
  const injuryNames = why?.injuries && why.injuries.length > 0 ? uniq(why.injuries.map((i) => lower(i.title))) : uniq(current.map(injuryName).filter((x): x is string => !!x))
  const edit = { label: 'Edit injuries', to: '/recovery?edit=1' }
  if (injuryNames.length > 0 || current.length > 0) {
    const swaps = why?.swaps && why.swaps.length > 0 ? { from: uniq(why.swaps.map((x) => lower(x.from))), to: uniq(why.swaps.map((x) => (x.to ? lower(x.to) : ''))) } : swapsFromDiff(plan)
    const who = injuryNames.length ? list(injuryNames) : ''
    const due = who ? `Due to your ${who} injuries` : 'Due to your injuries'
    out.push({
      key: 'injuries',
      title: 'Your injuries',
      text:
        swaps.from.length > 0 && swaps.to.length > 0
          ? `${due}, we've replaced ${few(swaps.from)} exercises with ${few(swaps.to)}. Remember, the fastest way to progress is to not get reinjured!`
          : swaps.from.length > 0
            ? `${due}, we've dropped ${few(swaps.from)} exercises. Remember, the fastest way to progress is to not get reinjured!`
            : `Your plan avoids some exercises and lowers the intensity so your ${who || 'injuries'} can heal.`,
      cta: edit,
    })
  } else {
    out.push({ key: 'injuries', title: 'Your injuries', text: 'The first rule of climbing progress is to not get injured. A rest day sets you back one day. An injury can set you back months.', cta: edit })
  }

  // d) Climbing profile (below the injuries).
  const grade = inputs?.profile?.max_grade
  const n = plan.sessions.filter((s) => s.kind !== 'rest').length
  const days = `${n} training day${n === 1 ? '' : 's'}`
  out.push({ key: 'profile', title: 'Your climbing profile', text: grade ? `The plan is built for ${grade}. This week has ${days}.` : `This week has ${days}.`, cta: { label: 'Edit climbing profile', to: '/account/about' } })

  // Equipment swaps, when the plan has them (as before).
  const note = plan.equipment_note?.trim() || null
  const gear = equipmentBullets(plan.excluded, note)
  if (note || gear.length) out.push({ key: 'equipment', title: 'Your equipment', text: note ?? 'Swapped for the equipment you have:', ...(gear.length ? { bullets: gear } : {}), cta: { label: 'Edit what you can use', to: '/account/about' } })
  return out.filter((s) => s.text || s.cta)
}
