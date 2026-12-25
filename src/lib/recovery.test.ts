/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  avoidLines,
  visibleInjuries,
  healedIds,
  shownInjuries,
  AVOID_PREVIEW,
  carryPhase,
  phaseMemos,
  readExtract,
  canAdvance,
  canGoBack,
  changesPlan,
  draftFromExtract,
  draftMissing,
  injuryBody,
  injuryPatch,
  isDone,
  daysToNextPhase,
  nextPhaseText,
  movedText,
  tapTarget,
  stepLabel,
  steps,
  phaseLength,
  phaseSpanDays,
  spanText,
  healLabel,
  healProgress,
  healTone,
  toggleCheck,
  viewOf,
  type Injury,
  type Phase,
  type PhaseMemo,
  type RecoveryPlanRow,
} from './recovery.ts'

const phase = (name: string, checks: number): Phase => ({
  name,
  weeks: 'Weeks 1–2',
  do: ['a', 'b'],
  avoid: ['c', 'd'],
  prevention: ['e', 'f'],
  checks: Array.from({ length: checks }, (_, i) => `check ${i}`),
})

const row = (phase_index: number, checks_done: number[][], extra: Partial<RecoveryPlanRow> = {}): RecoveryPlanRow => ({
  id: 'p1',
  injury_id: 'i1',
  plan: { title: 'Ankles', story: null, phases: [phase('Calm it down', 2), phase('Load it slowly', 3), phase('Back to climbing', 2)] },
  phase_index,
  checks_done,
  red_flag: false,
  red_flag_text: null,
  disclaimer: 'x',
  text_source: 'llm',
  created_at: '',
  updated_at: '',
  ...extra,
})

test('steps: phases then Done; before the index done, at it current, after it future', () => {
  assert.deepEqual(steps(row(1, [])).map((s) => `${s.name}:${s.state}`), [
    'Calm it down:done',
    'Load it slowly:current',
    'Back to climbing:future',
    'Done:future',
  ])
  assert.deepEqual(steps(row(3, [])).map((s) => s.state), ['done', 'done', 'done', 'current'])
  assert.equal(stepLabel(row(1, [])), 'Phase 2 of 3 · Load it slowly')
  assert.equal(stepLabel(row(3, [])), 'Done · Full climbing')
  assert.ok(isDone(row(3, [])))
  assert.ok(!isDone(row(2, [])))
})

test('canAdvance: any phase, ticked or not; not when done or red flag', () => {
  assert.equal(canAdvance(row(0, [[0], [], []])), true)
  assert.equal(canAdvance(row(0, [[1, 0], [], []])), true)
  assert.equal(canAdvance(row(0, [])), true) // missing checks_done
  assert.equal(canAdvance(row(3, [[0, 1], [0, 1, 2], [0, 1]])), false) // done
  assert.equal(canAdvance(row(0, [[0, 1]], { red_flag: true })), false)
  assert.equal(canGoBack(row(0, [])), false)
  assert.equal(canGoBack(row(3, [])), true)
})

test('toggleCheck: flips one index, keeps one sorted array per phase, drops indexes that do not exist', () => {
  assert.deepEqual(toggleCheck(row(1, [[0, 1], [2]]), 1, 0), [[0, 1], [0, 2], []])
  assert.deepEqual(toggleCheck(row(1, [[0, 1], [0, 2], []]), 1, 2), [[0, 1], [0], []])
  assert.deepEqual(toggleCheck(row(0, [[0, 7], [9]]), 0, 5), [[0], [], []])
})

test('viewOf: current phase by default; another phase or Done is read-only; red flag has no phases', () => {
  assert.deepEqual(viewOf(row(1, []), null), { kind: 'phase', index: 1, readOnly: false })
  assert.deepEqual(viewOf(row(1, []), 0), { kind: 'phase', index: 0, readOnly: true })
  assert.deepEqual(viewOf(row(1, []), 3), { kind: 'done', readOnly: true })
  assert.deepEqual(viewOf(row(3, []), null), { kind: 'done', readOnly: false })
  assert.deepEqual(viewOf(row(0, [], { red_flag: true, plan: { title: 't', story: null, phases: [] } }), null), { kind: 'red_flag' })
})

test('draftFromExtract: unknown values are not picked; the title is the body part, no area fallback', () => {
  const d = draftFromExtract('  both ankles hurt  ', { area: 'other', side: 'both', severity: 'moderate', status: null, title: 'Both ankles', movements: 'Landing', story: null })
  assert.equal(d.text, 'both ankles hurt')
  assert.equal(d.title, 'Both ankles')
  assert.equal(d.status, 'current')
  assert.deepEqual(draftMissing(d), [])
  assert.ok(!('area' in d))
  const none = draftFromExtract('ouch', { area: 'ankle', side: 'up' as never, severity: 'bad' as never, status: null, title: null })
  assert.equal(none.title, '')
  assert.equal(none.side, null)
  assert.deepEqual(draftMissing(none), ['the body part', 'how bad it is'])
})

test('readExtract: complete = title set (area ignored)', () => {
  const it = (title: string | null) => ({ area: 'other', side: null, severity: 'mild', movements: null, status: 'current', title, story: null, complete: !!title }) as never
  const x = (injuries: never[]) => ({ injuries, side: null, severity: null, movements: null, status: null, title: null, story: null, red_flag: false, source: 'llm' }) as never
  assert.equal(readExtract('x', x([it('Left hamstring')])).auto, true)
  assert.equal(readExtract('x', x([it('Left hamstring'), it(null)])).auto, false)
})

test('injuryBody / injuryPatch: empty movements is null; the patch has only changed fields', () => {
  const d = draftFromExtract('left elbow', { side: 'left', severity: 'mild', status: 'current', title: 'Left elbow', movements: '  ' })
  assert.equal(injuryBody(d).movements, null)
  const before: Injury = { id: 'i', area: 'other', ...injuryBody(d), confirmed_at: '', created_at: '', updated_at: '' }
  assert.deepEqual(injuryPatch(before, d), {})
  const p = injuryPatch(before, { ...d, severity: 'moderate', title: 'Elbow' })
  assert.deepEqual(p, { title: 'Elbow', severity: 'moderate' })
  assert.ok(changesPlan(p))
  assert.ok(!changesPlan({ status: 'past' }))
  const body = injuryBody(d) as Record<string, unknown>
  assert.ok(!('area' in body))
})

test('heal progress: finished phases over all phases (no ticks); healed = 1', () => {
  const four = { ...row(0, [[]]), plan: { ...row(0, [[]]).plan, phases: [phase('a', 2), phase('b', 2), phase('c', 2), phase('d', 2)] } } as RecoveryPlanRow
  const cur = { status: 'current' as const, title: 'Right ankle' }
  assert.equal(healProgress(cur, four), 0)
  assert.equal(healProgress(cur, { ...four, checks_done: [[0]] }), 0) // ticks no longer count
  assert.equal(healProgress(cur, { ...four, phase_index: 2 }), 0.5)
  assert.equal(healProgress(cur, { ...four, phase_index: 3 }), 0.75)
  // The last phase, not healed, never fills the bar: (n-1)/n, and every tick on it is ignored.
  assert.ok(healProgress(cur, { ...four, phase_index: 3, checks_done: [[], [], [], [0, 1]] })! < 1)
  assert.equal(healProgress(cur, { ...four, phase_index: 3, checks_done: [[], [], [], [0, 1]] }), 0.75)
  assert.equal(healProgress(cur, { ...four, phase_index: 4 }), 1)
  assert.equal(healProgress({ status: 'past' }, four), 1)
  assert.equal(healProgress(cur, undefined), null)
  assert.equal(healProgress(cur, { ...four, red_flag: true }), null)
})

test('heal step and label: colour by phase, healed last; the label says percent and phase', () => {
  const four = { ...row(0, [[]]), plan: { ...row(0, [[]]).plan, phases: [phase('a', 2), phase('b', 2), phase('c', 2), phase('d', 2)] } } as RecoveryPlanRow
  const cur = { status: 'current' as const, title: 'Right ankle' }
  assert.equal(healLabel(cur, { ...four, phase_index: 2 }), 'Right ankle, 50% healed, phase 3 of 4')
  assert.equal(healLabel({ status: 'past', title: 'Right ankle' }, four), 'Right ankle, healed')
  assert.equal(healLabel(cur, undefined), 'Right ankle')
})

test('tapTarget: any other card is a move (forward, back, Done); the current card, a red flag and bad indexes are not', () => {
  const r = row(1, [])
  assert.equal(tapTarget(r, 1), null)
  assert.equal(tapTarget(r, 0), 0)
  assert.equal(tapTarget(r, 2), 2)
  assert.equal(tapTarget(r, 3), 3)
  assert.equal(tapTarget(r, 4), null)
  assert.equal(tapTarget(r, -1), null)
  assert.equal(tapTarget(row(3, []), 3), null)
  assert.equal(tapTarget(row(5, []), 3), null)
  assert.equal(tapTarget(row(1, [], { red_flag: true }), 2), null)
})

test('movedText: "Moved to phase X of Y", or Done past the last phase', () => {
  assert.equal(movedText(row(0, []), 1), 'Moved to phase 2 of 3')
  assert.equal(movedText(row(0, []), 0), 'Moved to phase 1 of 3')
  assert.equal(movedText(row(0, []), 3), 'Moved to Done · Full climbing')
})

const ph = (min: number | null, max: number | null) => ({ name: 'P', weeks: 'x', do: [], avoid: [], prevention: [], checks: [], min_days: min, max_days: max })
const recRow = (over: object = {}) =>
  ({ id: 'r', injury_id: 'i', plan: { title: 't', story: '', phases: [ph(0, 7), ph(7, 14), ph(14, null)] }, phase_index: 0, checks_done: [], red_flag: false, red_flag_text: null, disclaimer: '', text_source: 'llm', created_at: '', updated_at: '', ...over }) as never
test('nextPhaseText: ranges, open end, single value, nothing when unknown', () => {
  assert.equal(nextPhaseText(null), null)
  assert.equal(nextPhaseText({ min: 5, max: 12 }), 'About 1-2 weeks to next phase')
  assert.equal(nextPhaseText({ min: 42, max: 56 }), 'About 6-8 weeks to next phase')
  assert.equal(nextPhaseText({ min: 14, max: null }), 'About 2+ weeks to next phase')
  assert.equal(nextPhaseText({ min: 1, max: 1 }), 'About 1 day to next phase')
  assert.equal(nextPhaseText({ min: 3, max: 5 }), 'About 3-5 days to next phase')
  assert.equal(nextPhaseText({ min: 0, max: 3 }), 'Up to 3 days to next phase')
  assert.equal(nextPhaseText({ min: 0, max: 10 }), 'Up to 1 week to next phase')
  assert.equal(nextPhaseText({ min: 0, max: 0 }), 'The usual time for this phase is up')
})
test('daysToNextPhase: counts from phase_started_at; falls back to the API value; null when unknown', () => {
  const now = new Date('2026-12-18T12:00:00Z')
  assert.deepEqual(daysToNextPhase(recRow({ phase_started_at: '2026-12-15T12:00:00Z' }), now), { min: 0, max: 4 }) // phase 0: 0..7, 3 days in
  assert.deepEqual(daysToNextPhase(recRow({ phase_index: 1, phase_started_at: '2026-12-16T12:00:00Z' }), now), { min: 5, max: 12 })
  assert.deepEqual(daysToNextPhase(recRow({ phase_index: 2, phase_started_at: '2026-12-16T12:00:00Z' }), now), { min: 12, max: null })
  assert.deepEqual(daysToNextPhase(recRow({ days_to_next_phase: { min: 2, max: 6 } }), now), { min: 2, max: 6 })
  assert.equal(daysToNextPhase(recRow(), now), null) // live API today: no fields
  assert.equal(daysToNextPhase(recRow({ phase_started_at: 'nope' }), now), null)
  assert.equal(daysToNextPhase(recRow({ red_flag: true, days_to_next_phase: { min: 1, max: 2 } }), now), null)
  assert.equal(daysToNextPhase(recRow({ phase_index: 3, days_to_next_phase: { min: 1, max: 2 } }), now), null) // Done
})


test('carryPhase: same title and side keeps the phase; used once', () => {
  const memos: PhaseMemo[] = [{ title: 'Left ankle', area: 'ankle', side: 'left', phase: 2, phases: 4 }]
  const a = carryPhase(memos, { title: ' left  ANKLE ', area: 'ankle', side: 'left' }, 4)
  assert.equal(a?.phase, 2)
  assert.equal(carryPhase(a!.rest, { title: 'Left ankle', area: 'ankle', side: 'left' }, 4), null)
})

test('carryPhase: other side or other part gets nothing; Done stays Done; cap at last phase', () => {
  const memos: PhaseMemo[] = [{ title: 'Finger', area: 'finger', side: 'left', phase: 4, phases: 4 }]
  assert.equal(carryPhase(memos, { title: 'Finger', area: 'finger', side: 'right' }, 4), null)
  assert.equal(carryPhase(memos, { title: 'Shoulder', area: 'shoulder', side: 'left' }, 4), null)
  assert.equal(carryPhase(memos, { title: 'Finger', area: 'finger', side: 'left' }, 3)?.phase, 3)
  const mid: PhaseMemo[] = [{ title: 'Finger', area: 'finger', side: 'left', phase: 3, phases: 4 }]
  assert.equal(carryPhase(mid, { title: 'Finger', area: 'finger', side: 'left' }, 3)?.phase, 2)
})

test('phaseMemos skips phase 0, red flag and missing plans', () => {
  const inj = [1, 2, 3].map((n) => ({ id: String(n), title: 'T' + n, area: 'a', side: null }))
  const plan = (phase_index: number, red_flag = false) => ({ phase_index, red_flag, plan: { phases: [{}, {}, {}] } }) as never
  const m = phaseMemos(inj, { '1': plan(0), '2': plan(2, true), '3': plan(2) })
  assert.deepEqual(m.map((x) => x.title), ['T3'])
})


test('phaseLength: the length of a phase, not its week range', () => {
  assert.equal(phaseLength('Weeks 4–6'), '3 weeks')
  assert.equal(phaseLength('Weeks 1-2'), '2 weeks')
  assert.equal(phaseLength('Weeks 2–2'), '1 week')
  assert.equal(phaseLength('Week 3'), '1 week')
  assert.equal(phaseLength('Weeks 5–6+'), '2+ weeks')
  assert.equal(phaseLength('Weeks 10+'), '10+ weeks')
  assert.equal(phaseLength('Weeks 7–9'), '3 weeks')
  assert.equal(phaseLength('Full climbing'), 'Full climbing')
  assert.equal(phaseLength('Weeks 6–4'), 'Weeks 6–4')
  assert.equal(steps(row(1, []))[0].weeks, '2 weeks') // the fixture phases are "Weeks 1–2"
  assert.equal(steps(row(1, [])).at(-1)!.weeks, 'Full climbing')
})

test('phaseLength: min_weeks / max_weeks (v1.80) win; the weeks text is the fallback', () => {
  assert.equal(phaseLength('Weeks 4–6', { min_weeks: 2, max_weeks: 5 }), '2-5 weeks')
  assert.equal(phaseLength('Weeks 4–6', { min_weeks: 3, max_weeks: 3 }), '3 weeks')
  assert.equal(phaseLength('Weeks 4–6', { min_weeks: 1, max_weeks: 1 }), '1 week')
  assert.equal(phaseLength('Weeks 4–6', { min_weeks: null, max_weeks: null }), '3 weeks')
  assert.equal(phaseLength('Weeks 4–6', { min_weeks: 5, max_weeks: 2 }), '3 weeks') // unusable: fall back
  assert.equal(phaseLength('Weeks 4–6', { min_weeks: 2 }), '3 weeks')
  const r = row(1, [])
  r.plan.phases[0] = { ...r.plan.phases[0], min_weeks: 2, max_weeks: 5 }
  assert.equal(steps(r)[0].weeks, '2-5 weeks')
  assert.equal(steps(r)[1].weeks, '2 weeks') // no range on this phase: from "Weeks 1–2"
})

test('healTone: phase 1 danger, last two success, between warning; short plans; healed', () => {
  const plan = (n: number, i: number) => ({ plan: { phases: Array.from({ length: n }, () => ({})) }, phase_index: i, red_flag: false }) as never
  const cur = { status: 'current' } as never
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => healTone(cur, plan(5, i))?.tone), ['danger', 'warning', 'warning', 'success', 'success'])
  assert.deepEqual([0, 1].map((i) => healTone(cur, plan(2, i))?.tone), ['danger', 'success'])
  assert.deepEqual([0, 1, 2].map((i) => healTone(cur, plan(3, i))?.tone), ['danger', 'success', 'success'])
  assert.equal(healTone(cur, plan(1, 0))?.tone, 'danger')
  assert.equal(healTone(cur, plan(5, 5))?.words, 'healed')
  assert.equal(healTone({ status: 'past' } as never, undefined)?.tone, 'success')
  assert.equal(healTone(cur, undefined), null)
  assert.equal(healTone(cur, plan(5, 3))?.words, 'phase 4 of 5')
})

test('avoidLines: first 6 then Show all; one extra line is not hidden; missing or empty hides the block', () => {
  const mk = (n: number) => ({ avoid_exercises: Array.from({ length: n }, (_, i) => ({ exercise_id: `e${i}`, text: `Exercise ${i}` })) })
  assert.deepEqual(avoidLines({}, false), { lines: [], hidden: 0 })
  assert.deepEqual(avoidLines(mk(0), false), { lines: [], hidden: 0 })
  assert.equal(AVOID_PREVIEW, 6)
  assert.deepEqual(avoidLines(mk(7), false).hidden, 0) // 7 shown in full
  const big = avoidLines(mk(24), false)
  assert.equal(big.lines.length, 6)
  assert.equal(big.hidden, 18)
  assert.equal(avoidLines(mk(24), true).lines.length, 24)
  assert.deepEqual(avoidLines({ avoid_exercises: [{ exercise_id: 'a', text: '  ' }, { exercise_id: 'b', text: 'Dynos' }] }, false).lines, ['Dynos'])
})

test('injury visibility: healed at load stay hidden for the visit; one healed during the visit stays on screen', () => {
  const inj = (id: string, status: 'current' | 'past') => ({ id, status })
  const atLoad = [inj('a', 'current'), inj('b', 'past'), inj('c', 'current')]
  const hidden = healedIds(atLoad)
  assert.deepEqual([...hidden], ['b'])
  assert.deepEqual(shownInjuries(atLoad, hidden).map((i) => i.id), ['a', 'c'])
  // "a" is marked healed during the visit: the rows change, the hidden set does not, so "a" stays
  const later = [inj('a', 'past'), inj('b', 'past'), inj('c', 'current')]
  assert.deepEqual(shownInjuries(later, hidden).map((i) => i.id), ['a', 'c'])
  // the next visit: "a" is healed at load, so it is hidden then
  assert.deepEqual(shownInjuries(later, healedIds(later)).map((i) => i.id), ['c'])
  assert.deepEqual(shownInjuries([inj('a', 'past')], healedIds([inj('a', 'past')])), []) // fresh visit, none active: the empty state
  assert.deepEqual(shownInjuries(atLoad, null).length, 3) // before the first load result
  // a re-save and the edit text use active injuries only
  assert.deepEqual(visibleInjuries(later).map((i) => i.id), ['c'])
})

test('spanText: weeks (days only under a week): ranges, single, 1 week, under a week, open end, null', () => {
  assert.equal(spanText(14, 35), '2-5 weeks')
  assert.equal(spanText(42, 56), '6-8 weeks') // 42-56 days
  assert.equal(spanText(14, 14), '2 weeks')
  assert.equal(spanText(7, 7), '1 week')
  assert.equal(spanText(5, 5), '5 days')
  assert.equal(spanText(1, 1), '1 day')
  assert.equal(spanText(3, 5), '3-5 days')
  assert.equal(spanText(14, null), '2+ weeks')
  assert.equal(spanText(null, null), null)
  assert.equal(spanText(undefined, 7), null)
  assert.equal(spanText(10, 5), null)
})

test('one source: the phase length and the next-phase line agree (min/max weeks first; min_days is a calendar position, not a length)', () => {
  const phase = { name: 'P', weeks: 'Weeks 7–9', do: [], avoid: [], prevention: [], checks: [], min_weeks: 6, max_weeks: 8, min_days: 42, max_days: 63 }
  assert.deepEqual(phaseSpanDays(phase), { min: 42, max: 56 })
  assert.equal(phaseLength(phase.weeks, phase), '6-8 weeks')
  const row0 = { ...(recRow() as object), plan: { title: 't', story: '', phases: [phase] }, phase_started_at: '2026-12-18T00:00:00Z' }
  const d = daysToNextPhase(row0 as never, new Date('2026-12-18T12:00:00Z'))
  assert.equal(nextPhaseText(d), 'About 6-8 weeks to next phase')
  // free text only: the length of the weeks text, no min_days
  assert.deepEqual(phaseSpanDays({ weeks: 'Weeks 4–6' }), { min: 21, max: 21 })
  assert.deepEqual(phaseSpanDays({ weeks: 'Weeks 10+' }), { min: 70, max: null })
  assert.equal(phaseSpanDays({ weeks: 'Full climbing' }), null)
})
