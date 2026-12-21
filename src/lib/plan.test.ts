/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { blockText, excludedBullets, excludedByInjury, equipmentBullets, gapText, hasHealedView, planView, scrollBehavior, pillLabel, tabLabel, planError, restDaysLabel, ruleNotes, sessionGroups, sessionLength, sessionTypeOf, timesLabel, gradeLabel, limiterOf, strengthChip, strengthTarget, trainingDays, whyPlan, type Plan, type PlanSession } from './plan.ts'

test('plan words', () => {
  assert.equal(gapText({ test: 'pullups_max', value: 6, target: 10, grade: 'V4' }), 'Pull-ups in a row: 6 (target 10 for V4)')
  assert.equal(gapText({ test: 'hang_20mm_10s_kg', value: 5, target: 15, grade: 'V6' }), 'Hang, 20 mm, 10 s: 5 kg added (target 15 kg added for V6)')
  assert.equal(blockText({ exercise_id: 'x', name: 'X', sets: 4, reps: '3 a side', rest_s: 120 }), '4 × 3 a side · rest 2 min')
  assert.equal(blockText({ exercise_id: 'x', name: 'X', sets: 3, reps: '8', rest_s: 45 }), '3 × 8 · rest 45 s')
  assert.equal(blockText({ exercise_id: 'x', name: 'X', sets: 1, reps: '20 min', rest_s: 0 }), '1 × 20 min')
  assert.equal(blockText({ exercise_id: 'x', name: 'X', sets: 1, reps: '40 min', rest_s: 240, rest_text: '3-5 min' }), '1 × 40 min · rest 3-5 min')
  assert.equal(blockText({ exercise_id: 'x', name: 'X', sets: 1, reps: '40 min', rest_s: 0, rest_text: '3-5 min' }), '1 × 40 min · rest 3-5 min')
  assert.equal(blockText({ exercise_id: 'x', name: 'X', sets: 3, reps: '8', rest_s: 45, rest_text: null }), '3 × 8 · rest 45 s')
  assert.equal(blockText({ exercise_id: 'x', name: 'X', sets: 3, reps: '8', rest_s: 45, rest_text: ' ' }), '3 × 8 · rest 45 s')
  assert.equal(sessionLength({ day: 2, kind: 'rest', title: 'Rest', minutes: 0, blocks: [], note: '' }), 'Rest')
  assert.equal(sessionLength({ day: 1, kind: 'climb', title: 'T', minutes: 75, blocks: [], note: '' }), '75 min')
})

test('POST /plans errors', () => {
  assert.equal(planError(409, 'no_profile'), 'Save your climber profile first. The plan uses it.')
  assert.equal(planError(429, 'plan_limit'), 'You made 5 plans today. Try again tomorrow.')
  assert.match(planError(500, undefined), /\(500\)/)
})

const ses = (day: number, kind: PlanSession['kind'], title: string, extra: Partial<PlanSession> = {}): PlanSession => ({ day, kind, title, minutes: kind === 'rest' ? 0 : 60, blocks: [], note: 'desc', ...extra })

test('v1.39 summary: training days in day order without rest days; rest count, singular', () => {
  const sessions = [ses(4, 'climb', 'Reach and climbing'), ses(1, 'climb', 'Feet and climbing'), ses(3, 'rest', 'Rest'), ses(2, 'strength', 'Strength'), ses(6, 'climb', 'Feet and climbing')]
  assert.deepEqual(trainingDays({ sessions }).map((d) => `Day ${d.day} – ${d.title}`), ['Day 1 – Feet and climbing', 'Day 2 – Strength', 'Day 4 – Reach and climbing', 'Day 6 – Feet and climbing'])
  assert.equal(restDaysLabel({ sessions }), '3 rest days')
  assert.equal(restDaysLabel({ sessions: [1, 2, 3, 4, 5, 6].map((d) => ses(d, 'climb', 'C')) }), '1 rest day')
  assert.equal(restDaysLabel({ sessions: [1, 2, 3, 4, 5, 6, 7].map((d) => ses(d, 'climb', 'C')) }), null)
  assert.equal(restDaysLabel({ sessions: [] }), '7 rest days')
})

test('v1.39 rule notes: only the fixed lines; missing field shows nothing', () => {
  assert.deepEqual(ruleNotes(ses(1, 'climb', 'C', { rule_notes: ['Leave 48 h between hangboard days.', ' '] })), ['Leave 48 h between hangboard days.'])
  assert.deepEqual(ruleNotes(ses(1, 'climb', 'C')), [])
})

test('v1.39 strength chip: grade + percentile; below a band shows the grade only; a gap adds the target', () => {
  assert.deepEqual(strengthChip({ test: 'pullup_1rm_added_kg', value: 1.5, grade: 'V8', percentile: 90, gap: false, target_for_your_grade: 1.2 }), {
    title: 'V8 1RM pull-up strength',
    percentile: 'Stronger than about 90% of climbers',
    target: null,
  })
  assert.deepEqual(strengthChip({ test: 'bar_hang_s', value: 10, grade: 'below V3', percentile: null, gap: true, target_for_your_grade: 45 }), {
    title: 'Bar hang: below V3',
    percentile: null,
    target: 'Target for your grade: 45 s',
  })
  assert.equal(strengthChip({ test: 'finger_1rm_added_kg', value: 1.1, grade: 'V5', percentile: 40, gap: true, target_for_your_grade: 1.25 }).target, 'Target for your grade: +25%')
  assert.equal(strengthChip({ test: 'pullups_max', value: 6, grade: 'V4', percentile: 55, gap: true, target_for_your_grade: 10 }).target, 'Target for your grade: 10 in a row')
})

const mkPlan = (over: Partial<Plan> = {}): Plan => ({
  version: 1, status: 'full', days_per_week: 3, text_source: 'template', focus: [], gaps: [], excluded: [], see_physio: [],
  sessions: [{ day: 1, kind: 'climb', title: 'Climbing + Feet drills', minutes: 60, blocks: [], note: '' }],
  ...over,
})

test('whyPlan: grade, attempts, strength and injuries, each only from the data', () => {
  const plan = mkPlan({
    focus: [{ category: 'Feet', count: 4, why: '4 of your cues in the last 30 days were about feet.' }],
    strength: [{ test: 'pullup_1rm_added_kg', value: 1.2, grade: 'V6', percentile: 70, gap: true, target_for_your_grade: 1.3 }, { test: 'finger_1rm_added_kg', value: 1, grade: 'V4', percentile: 40, gap: false, target_for_your_grade: null }],
    excluded: [{ exercise_id: 'c', name: 'Campus board', reason: 'x' }],
  })
  const w = whyPlan(plan, { profile: { max_grade: 'V5', injuries: [{ area: 'wrist', side: 'left', status: 'current' }] } })
  assert.deepEqual(w.map((x) => x.key), ['grade', 'attempts', 'strength', 'injuries'])
  assert.equal(w[0].text, 'The plan is built for V5. This week has 1 training day.')
  assert.equal(w[1].text, 'Most coaching tips from your last 30 days of attempts were about feet (4). Your sessions have feet drills for that.')
  assert.equal(w[2].text, '1 of your 2 tests is below the target for your grade, so the plan trains it.')
  assert.equal(w[3].text, 'The plan avoids some exercises and lowers the intensity so your left wrist can heal. Once you fully recover, you can truly try hard and push your limits.')
  assert.deepEqual(w[3].bullets, ['Campus board excluded: x'])
})

test('whyPlan: no grade, no attempts, no strength, no inputs → only what is known; no safety words', () => {
  const w = whyPlan(mkPlan(), null)
  assert.deepEqual(w.map((x) => x.key), ['attempts', 'strength', 'injuries']) // no grade and no inputs: no grade line; the injuries item is always there
  const none = whyPlan(mkPlan(), { profile: { max_grade: 'V3', injuries: [] } })
  assert.equal(none.find((x) => x.key === 'injuries')?.text, 'The first rule of climbing progress is to not get injured. A rest day sets you back one day. An injury can set you back months.')
  for (const x of [...w, ...none]) assert.doesNotMatch(x.text, /physio|doctor|warm up|safety|careful/i)
})

test('whyPlan copy: matching days, injury titles, "other" dropped, long exclusions shortened, no "cues"', () => {
  const ex = (name: string) => ({ exercise_id: name, name, reason: 'x' })
  const plan = mkPlan({
    days_per_week: 1,
    focus: [{ category: 'Feet', count: 6, why: 'x' }, { category: 'Reach', count: 4, why: 'x' }],
    excluded: ['Hangboard: 20 mm, 10 s hangs', 'Hangboard: 20 mm, 7 s hangs', 'Campus board', 'Board climbing', '4x4s', 'Limit boulders'].map(ex),
  })
  const w = whyPlan(plan, { profile: { max_grade: 'V5', injuries: [{ area: 'wrist', side: 'left' }, { area: 'ankle', side: 'right' }, { area: 'other' }, { area: 'other', title: 'Hamstring' }] } })
  assert.equal(w[0].text, 'The plan is built for V5 and 1 training day a week, within your gym days.')
  assert.equal(w[1].text, 'Most coaching tips from your last 30 days of attempts were about feet (6) and reach (4). Your sessions have feet drills for that.')
  assert.equal(w[3].text, 'The plan avoids some exercises and lowers the intensity so your left wrist, right ankle and hamstring can heal. Once you fully recover, you can truly try hard and push your limits.')
  assert.deepEqual(w[3].bullets, ['Hangboard excluded: x', 'Campus board excluded: x', 'Board climbing excluded: x', '4x4s excluded: x', 'Limit boulders excluded: x'])
  assert.doesNotMatch(w.map((x) => x.text).join(' '), /\bcues?\b|other/i)
  // Only vague injuries: no name is printed, and it does not claim "no injuries".
  const v = whyPlan(mkPlan(), { profile: { max_grade: 'V5', injuries: [{ area: 'other' }] } })
  assert.equal(v.find((x) => x.key === 'injuries')?.text, 'The plan avoids some exercises and lowers the intensity so your injuries can heal. Once you fully recover, you can truly try hard and push your limits.')
})

test('excludedBullets: one line per workout, the injuries with their phase; none → no list', () => {
  const inj = (title: string, phase: number | null, phases: number | null = 4) => ({ title, phase, phases })
  assert.deepEqual(
    excludedBullets([
      { exercise_id: 'h', name: 'Hangboard: 20 mm, 10 s hangs', injuries: [inj('Right wrist', 1, 3), inj('Left hamstring', 2)] },
      { exercise_id: 'h2', name: 'Hangboard: 20 mm, 7 s hangs', injuries: [inj('Right wrist', 1, 3), inj('Left hamstring', 2)] },
      { exercise_id: 'c', name: 'Campus board', injuries: [inj('Wrist injury', 1)] },
      { exercise_id: 'b', name: 'Board climbing', injuries: [inj('Elbow', null, null)] },
      { exercise_id: 'o', name: 'Limit boulders', reason: 'current wrist injury, recovery phase 1 of 3' },
      { exercise_id: 'p', name: 'Pull-ups', reason: 'Current injury, recovery phase 1 of 4' },
      { exercise_id: 'n', name: '4x4s' },
    ]),
    [
      'Hangboard excluded: Right wrist injury, phase 1 of 3 and Left hamstring injury, phase 2 of 4',
      'Campus board excluded: Wrist injury, phase 1 of 4',
      'Board climbing excluded: Elbow injury',
      'Limit boulders excluded: wrist injury, phase 1 of 3',
      'Pull-ups excluded: injury, phase 1 of 4',
      '4x4s excluded',
    ],
  )
  assert.deepEqual(excludedBullets([]), [])
  const none = whyPlan(mkPlan(), { profile: { max_grade: 'V5', injuries: [{ area: 'wrist', side: 'left' }] } })
  assert.equal(none.find((x) => x.key === 'injuries')?.bullets, undefined)
  assert.equal(none.find((x) => x.key === 'injuries')?.text, 'The plan avoids some exercises and lowers the intensity so your left wrist can heal. Once you fully recover, you can truly try hard and push your limits.')
})

test('planView: the healed view only when the backend sent it and it is asked for', () => {
  const sess = (title: string): PlanSession => ({ day: 1, kind: 'climb', title, minutes: 60, blocks: [], note: '' })
  const base = mkPlan({ sessions: [sess('Now')], excluded: [{ exercise_id: 'h', name: 'Hangboard' }] })
  assert.equal(hasHealedView(base), false)
  assert.equal(planView(base, true), base)
  const both = { ...base, without_injuries: { sessions: [sess('Healed')] } }
  assert.equal(hasHealedView(both), true)
  assert.equal(planView(both, false), both)
  const h = planView(both, true)
  assert.equal(h.sessions[0].title, 'Healed')
  assert.deepEqual(h.excluded, [])
  assert.equal(whyPlan(h, { profile: { max_grade: 'V5', injuries: [{ area: 'wrist' }] } }).find((x) => x.key === 'injuries')?.bullets, undefined)
  assert.equal(hasHealedView({ ...base, without_injuries: { sessions: [] } }), false)
})

test('sessionGroups: tabs order hard climbing, drills, strength; first day within a group', () => {
  const b = (name: string) => ({ exercise_id: name, name, sets: 3, reps: '5', rest_s: 60 })
  const s = (day: number, kind: PlanSession['kind'], title: string): PlanSession => ({ day, kind, title, minutes: 60, blocks: [b(title)], note: '' })
  const g = sessionGroups([s(1, 'strength', 'Strength'), s(2, 'climb', 'Climbing + Footwork drills'), s(3, 'climb', 'Project session'), s(4, 'climb', 'Climbing + Reach drills'), s(5, 'climb', '4x4s'), s(6, 'rest', 'Rest')])
  assert.deepEqual(g.map((x) => x.pill), ['Project', '4x4s', 'Footwork drills', 'Reach drills', 'Strength'])
  assert.equal(g[0].key, '3')
})

test('sessionGroups: one pill per kind of session, with times a week', () => {
  const b = (name: string) => ({ exercise_id: name, name, sets: 3, reps: '5', rest_s: 60 })
  const s = (day: number, kind: PlanSession['kind'], title: string, blocks = [b('warmup')]): PlanSession => ({ day, kind, title, minutes: 60, blocks, note: '' })
  const g = sessionGroups([
    s(1, 'climb', 'Projecting'),
    s(2, 'strength', 'Strength', [b('pullups')]),
    s(3, 'climb', 'Board climbing'),
    s(4, 'rest', 'Rest', []),
    s(5, 'climb', 'Climbing + footwork drills'),
    s(6, 'strength', 'Strength', [b('pullups')]),
  ])
  assert.deepEqual(g.map((x) => [x.pill, x.times]), [['Project', 1], ['Kilter', 1], ['Footwork drills', 1], ['Strength', 2]])
  const two = sessionGroups([s(1, 'strength', 'Strength', [b('hangboard')]), s(3, 'strength', 'Strength', [b('pullups')])])
  assert.deepEqual(two.map((x) => x.pill), ['Strength 1', 'Strength 2'])
  const drills = sessionGroups([s(1, 'climb', 'Climbing + Footwork drills'), s(3, 'climb', 'Climbing + reach drills', [b('x')])])
  assert.deepEqual(drills.map((x) => x.pill), ['Footwork drills', 'Reach drills'])
  assert.equal(timesLabel(1), 'Once a week')
  assert.equal(timesLabel(2), '2× a week')
  assert.equal(pillLabel(4, g[3]), '4 · Strength · 2×/wk')
  assert.deepEqual(drills.map(tabLabel), ['Footwork', 'Reach'])
  assert.deepEqual(two.map(tabLabel), ['Strength 1', 'Strength 2'])
  assert.equal(tabLabel({ pill: 'Drills' }), 'Drills')
  assert.equal(tabLabel({ pill: 'Project' }), 'Project')
})

test('scrollBehavior: smooth, or an instant jump with reduced motion', () => {
  assert.equal(scrollBehavior(false), 'smooth')
  assert.equal(scrollBehavior(true), 'auto')
})

test('v1.53: new test targets, grade label, and only the two weighted tests drive "Your strength"', () => {
  assert.equal(strengthTarget('campus_level', 4), 'campus level 4')
  assert.equal(strengthTarget('four_by_four_grade', 6), '4x4 at V6')
  assert.equal(strengthTarget('repeaters_reps', 12), '12 reps')
  assert.equal(strengthTarget('finger_1rm_added_kg', 1.2), '+20%')
  assert.equal(strengthTarget('pullup_1rm_added_kg', 0.9), '-10%')
  assert.equal(gradeLabel('below V3'), 'Below V3')
  assert.equal(gradeLabel('V10+'), 'V10+')
  const base = { version: 1, status: 'full', days_per_week: 3, sessions: [], focus: [], gaps: [], excluded: [], see_physio: [], text_source: 'template' } as unknown as Plan
  const only4x4: Plan = { ...base, strength: [{ test: 'four_by_four_grade', value: 5, grade: 'V6', percentile: null, gap: true, target_for_your_grade: 7 }] }
  const t = whyPlan(only4x4, null).find((w) => w.key === 'strength')!.text
  assert.match(t, /do not change the plan/)
  const withPull: Plan = { ...only4x4, strength: [...only4x4.strength!, { test: 'pullup_1rm_added_kg', value: 1.1, grade: 'V4', percentile: 40, gap: true, target_for_your_grade: 1.3 }] }
  assert.match(whyPlan(withPull, null).find((w) => w.key === 'strength')!.text, /^Your test is below the target/)
})

test('limiterOf: the weakest of two or more rated areas; none for one area', () => {
  const area = (a: 'general' | 'max' | 'power' | 'power_endurance', grade: string, score: number) => ({ area: a, weight: 1, grade, score, tests: [] })
  const e = (areas: ReturnType<typeof area>[]) => ({ grade: 'V5', score: 3, areas_rated: areas.length, areas_total: 4, areas })
  assert.equal(limiterOf(null), null)
  assert.equal(limiterOf(e([area('max', 'V5', 2)])), null)
  assert.equal(limiterOf(e([area('general', 'V5', 2.2), area('max', 'V3', 0.4), area('power', 'V6', 3)]))!.area, 'max')
  assert.equal(limiterOf(e([area('general', 'V4', 1), area('max', 'V4', 1)]))!.area, 'general') // tie: the first
})

test('equipment exclusions (v1.56): the backend reason is the text; injury entries stay apart; the no-gym note is not repeated', () => {
  const ex = [
    { exercise_id: 'hangboard', name: 'Hangboard', reason: 'No hangboard: board climbing on small holds instead', injuries: [], equipment: ['hangboard'] },
    { exercise_id: 'campus', name: 'Campus board', reason: 'No campus board: limit moves only', injuries: [], equipment: ['campus'] },
    { exercise_id: 'gym_sessions', name: 'Gym sessions', reason: 'No gym: these are home sessions.', injuries: [], equipment: ['gym'] },
    { exercise_id: 'x', name: 'Weighted pulls', reason: 'current wrist injury, recovery phase 1 of 3' },
  ]
  assert.deepEqual(equipmentBullets(ex, 'No gym: these are home sessions.'), ['No hangboard: board climbing on small holds instead', 'No campus board: limit moves only'])
  assert.deepEqual(excludedBullets(ex), ['Weighted pulls excluded: wrist injury, phase 1 of 3'])
  assert.deepEqual(equipmentBullets([{ exercise_id: 'h', name: 'Hangboard: 20 mm', equipment: 'hangboard' }]), ['Hangboard excluded: you do not have a hangboard']) // no reason: fallback
  assert.deepEqual(equipmentBullets([]), [])
})

test('whyPlan: "Your equipment" shows the no-gym note and/or the swaps', () => {
  const base = { version: 1, status: 'full', days_per_week: 3, sessions: [], focus: [], gaps: [], see_physio: [], text_source: 'template' } as unknown as Plan
  const swap = { exercise_id: 'hangboard', name: 'Hangboard', reason: 'No hangboard: limit crimps instead', injuries: [], equipment: ['hangboard'] }
  const a = whyPlan({ ...base, excluded: [swap] }, null).find((w) => w.key === 'equipment')
  assert.deepEqual(a?.bullets, ['No hangboard: limit crimps instead'])
  const note = 'No gym: these are home sessions built from the equipment you have (hangboard, weights, core work).'
  const b = whyPlan({ ...base, equipment_note: note, excluded: [{ exercise_id: 'gym_sessions', name: 'Gym sessions', reason: note, injuries: [], equipment: ['gym'] }] }, null).find((w) => w.key === 'equipment')
  assert.equal(b?.text, note)
  assert.equal(b?.bullets, undefined)
  assert.equal(whyPlan({ ...base, excluded: [] }, null).some((w) => w.key === 'equipment'), false)
})

test('planView (healed): the healed weeks feed the chart when sent; else the plan weeks stay', () => {
  const wk = (n: number) => ({ week: n, phase: 'base', label: 'Base', volume: 1, load: n, sessions: [] }) as unknown as import('./plan.ts').PlanWeek
  const base = { sessions: [{ day: 1 }], weeks: [wk(1)], excluded: [{}], without_injuries: { sessions: [{ day: 2 }] } } as unknown as Plan
  assert.equal(planView(base, true).weeks?.[0].load, 1) // no healed weeks yet: unchanged
  const withWeeks = { ...base, without_injuries: { sessions: [{ day: 2 }], weeks: [wk(5)] } } as unknown as Plan
  assert.equal(planView(withWeeks, true).weeks?.[0].load, 5)
  assert.equal(planView(withWeeks, false).weeks?.[0].load, 1)
})

test('injuries item: past-only injuries count as not injured; parts are de-duplicated; never "physio"', () => {
  const t = (injuries: { area?: string; side?: string | null; status?: string; title?: string }[]) => whyPlan(mkPlan(), { profile: { max_grade: 'V5', injuries } }).find((x) => x.key === 'injuries')!.text
  const rule = 'The first rule of climbing progress is to not get injured. A rest day sets you back one day. An injury can set you back months.'
  assert.equal(t([{ area: 'wrist', status: 'past' }]), rule)
  assert.equal(t([{ title: 'Wrist' }, { title: 'wrist' }, { title: 'Finger' }]), 'The plan avoids some exercises and lowers the intensity so your wrist and finger can heal. Once you fully recover, you can truly try hard and push your limits.')
  assert.match(t([{ title: 'Wrist' }, { title: 'Finger' }, { title: 'Shoulder' }]), /your wrist, finger and shoulder can heal/)
  assert.equal(t([{ area: 'wrist', status: 'past' }, { title: 'Elbow', status: 'current' }]).includes('elbow'), true)
  assert.doesNotMatch(rule + t([{ title: 'Wrist' }]), /physio|doctor/i)
})

test('excludedByInjury: exercise names grouped under each injury; equipment swaps skipped', () => {
  const ex = [
    { exercise_id: 'a', name: 'Hangboard: max hang', injuries: [{ title: 'Right wrist injury', phase: 1, phases: 3 }] },
    { exercise_id: 'b', name: 'Pull-ups', injuries: [{ title: 'Right wrist injury', phase: 1, phases: 3 }, { title: 'Left elbow', phase: 2, phases: 3 }] },
    { exercise_id: 'c', name: 'Campus: ladders', injuries: [{ title: 'Left elbow', phase: 2, phases: 3 }] },
  ] as unknown as Plan['excluded']
  assert.deepEqual(excludedByInjury(ex), [
    { title: 'Right wrist injury', exercises: ['Hangboard', 'Pull-ups'] },
    { title: 'Left elbow', exercises: ['Pull-ups', 'Campus'] },
  ])
  assert.deepEqual(excludedByInjury([]), [])
})

test('sessionTypeOf: the main type of a day, rest and unknown are neutral', () => {
  assert.equal(sessionTypeOf({ title: 'Strength + core', kind: 'strength' }), 'strength')
  assert.equal(sessionTypeOf({ title: 'Projecting', kind: 'climb' }), 'projecting')
  assert.equal(sessionTypeOf({ title: 'Board climbing + footwork drills', kind: 'climb' }), 'board')
  assert.equal(sessionTypeOf({ title: '4x4s', kind: 'climb' }), 'endurance')
  assert.equal(sessionTypeOf({ title: 'Climbing + reach drills', kind: 'climb' }), 'drills')
  assert.equal(sessionTypeOf({ title: 'Flash and volume', kind: 'climb' }), 'drills')
  assert.equal(sessionTypeOf({ title: 'Sub-max problems', kind: 'climb' }), 'endurance')
  assert.equal(sessionTypeOf({ title: 'Core', kind: 'climb' }), 'strength')
  assert.equal(sessionTypeOf({ title: 'Rest', kind: 'rest' }), null)
  assert.equal(sessionTypeOf({ title: 'Something new', kind: 'climb' }), null)
})
