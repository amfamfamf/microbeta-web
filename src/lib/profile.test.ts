/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { daysLabel, clampNote, aboutSummary, cleanTrainDays, emptySections, cleanEquipment, toggleEquipment, equipmentSummary, clampMaxDays, daysFromPicker, toggleTrainDay, profileUpsert, gradeFromSlider, gradeToSlider, addedPct, emptyForm, formFromRow, GRADES, isSettled, newInjury, normalizeForm, pctOfBodyweight, planInputsKey, switchUnits, toRow, scoreBodyOf, CAMPUS_LEVELS, CAMPUS_MOVES, ALL_TESTS, TESTS, type ProfileRow } from './profile.ts'

const row: ProfileRow = {
  height_cm: 178,
  weight_kg: 70,
  wingspan_cm: 183,
  max_grade: 'V5',
  days_per_week: 3,
  sex: 'female',
  injuries: [{ area: 'finger', side: 'left', status: 'current', severity: 'mild', note: null }],
  strength_tests: { pullup_1rm_added_kg: 20, tested_at: '2026-11-01' },
}

test('grades: VB, V0..V17', () => {
  assert.equal(GRADES[0], 'VB')
  assert.equal(GRADES.at(-1), 'V17')
  assert.equal(GRADES.length, 19)
})

test('row → form → row, metric and imperial', () => {
  const m = formFromRow(row, 'metric')
  assert.deepEqual([m.height, m.weight, m.wingspan], ['178', '70', '183'])
  // Unchanged tests keep their date.
  assert.deepEqual(toRow(m, '2026-12-01', row.strength_tests).row, row)
  const i = formFromRow(row, 'imperial')
  assert.deepEqual([i.height, i.heightIn, i.weight], ['5', '10', '154'])
  const back = toRow(i, '2026-12-01', row.strength_tests).row!
  assert.equal(back.height_cm, 178)
  assert.equal(back.weight_kg, 69.9) // 154 lb: whole pounds, so a 70 kg weight comes back as 69.9
  assert.equal(back.wingspan_cm, 183)
})

test('switching units keeps the values (and keeps half-typed text)', () => {
  const base = emptyForm('metric')
  const f = switchUnits({ ...base, height: '170', weight: '60', tests: { ...base.tests, hang1rm: '-10', pullup1rm: '1x' } }, 'imperial')
  assert.deepEqual([f.height, f.heightIn, f.weight, f.tests.hang1rm, f.tests.pullup1rm], ['5', '7', '132', '-22', '1x'])
  assert.equal(switchUnits({ ...emptyForm('metric'), height: 'abc' }, 'imperial').height, 'abc')
})

test('empty form is a valid, empty profile', () => {
  assert.deepEqual(toRow(emptyForm()).row, {
    height_cm: null, weight_kg: null, wingspan_cm: null, max_grade: null, days_per_week: null, sex: null, injuries: [], strength_tests: null,
  })
})

test('whole numbers: decimals round, out-of-range clamps, junk is empty, no number errors', () => {
  const { row: r, errors } = toRow(
    { ...emptyForm('metric'), height: '90.4', weight: 'x', days: '9', tests: { ...emptyForm().tests, hang1rm: '-60', pullup1rm: '200.6', repeaters: '12.5' } },
    '2026-12-01',
  )
  assert.deepEqual(errors, {})
  assert.equal(r!.height_cm, 100)
  assert.equal(r!.weight_kg, null)
  assert.equal(r!.days_per_week, 7)
  assert.deepEqual(r!.strength_tests, { finger_1rm_added_kg: -50, pullup_1rm_added_kg: 150, repeaters_reps: 13, tested_at: '2026-12-01' })
  // Only a note that is too long is still an error.
  assert.deepEqual(Object.keys(toRow({ ...emptyForm(), injuries: [{ ...newInjury(), note: 'n'.repeat(201) }] }).errors), ['note0'])
})

test('normalizeForm: what the box shows after blur', () => {
  const f = { ...emptyForm('metric'), height: '178.6', weight: '70.4', tests: { ...emptyForm().tests, pullup1rm: '20.5', campus20: '12', fourByFour: 'abc', hang1rm: '-80' } }
  const n = normalizeForm(f)
  assert.deepEqual([n.height, n.weight, n.tests.pullup1rm, n.tests.campus20, n.tests.fourByFour, n.tests.hang1rm], ['179', '70', '21', '10', '', '-50'])
  // Weight is clamped to 25–200 kg; a rounded value is idempotent.
  assert.equal(normalizeForm({ ...f, weight: '500' }).weight, '200')
  assert.deepEqual(normalizeForm(n), n)
  // Imperial: pounds round in pounds; feet and inches carry (6 ft 14 in = 7 ft 2 in) and clamp to 3 ft 3 in … 7 ft 7 in.
  const i = normalizeForm({ ...emptyForm('imperial'), height: '6', heightIn: '14', weight: '160.4', tests: { ...emptyForm().tests, pullup1rm: '100.5' } })
  assert.deepEqual([i.height, i.heightIn, i.weight, i.tests.pullup1rm], ['7', '2', '160', '101'])
  const tall = normalizeForm({ ...emptyForm('imperial'), height: '9', heightIn: '0' })
  assert.deepEqual([tall.height, tall.heightIn], ['7', '7'])
  assert.deepEqual([normalizeForm({ ...emptyForm('imperial'), height: '', heightIn: '' }).height], [''])
})

test('isSettled: false while a typed number is out of range (half-typed), true when empty or inside', () => {
  assert.equal(isSettled({ ...emptyForm('metric'), height: '1' }), false)
  assert.equal(isSettled({ ...emptyForm('metric'), height: '178', weight: '70' }), true)
  assert.equal(isSettled(emptyForm('metric')), true)
  assert.equal(isSettled({ ...emptyForm('metric'), tests: { ...emptyForm().tests, campus20: '11' } }), false)
  assert.equal(isSettled({ ...emptyForm('metric'), tests: { ...emptyForm().tests, pullup1rm: '-60' } }), false)
  // What blur shows must count as settled, also at the ends where whole ft/in and lb cannot match exactly.
  for (const f of [{ ...emptyForm('imperial'), height: '1', heightIn: '10' }, { ...emptyForm('imperial'), height: '9', weight: '900', tests: { ...emptyForm().tests, pullup1rm: '999', hang1rm: '-999' } }, { ...emptyForm('imperial'), weight: '1' }]) {
    assert.equal(isSettled(f), false)
    assert.equal(isSettled(normalizeForm(f)), true)
  }
})

test('planInputsKey: grade, days, height, weight, sex and test values; not tested_at, wingspan or injuries', () => {
  const k = planInputsKey(row)
  assert.equal(planInputsKey({ ...row, strength_tests: { ...row.strength_tests, tested_at: '2027-01-01' } }), k)
  assert.equal(planInputsKey({ ...row, wingspan_cm: 190, injuries: [] }), k)
  assert.notEqual(planInputsKey({ ...row, height_cm: 179 }), k)
  assert.notEqual(planInputsKey({ ...row, strength_tests: { pullup_1rm_added_kg: 21, tested_at: '2026-11-01' } }), k)
  assert.notEqual(planInputsKey({ ...row, weight_kg: 71 }), k)
})

test('injury notes are trimmed; empty note → null', () => {
  const r = toRow({ ...emptyForm(), injuries: [{ ...newInjury(), note: '  sore  ' }, { ...newInjury(), note: '' }] }).row!
  assert.deepEqual(r.injuries.map((j) => j.note), ['sore', null])
})

test('tested_at: today when a test value changes, kept when none does, none without tests', () => {
  const prev = { finger_1rm_added_kg: 10, tested_at: '2026-10-01' }
  const f = formFromRow({ ...row, strength_tests: prev }, 'metric')
  assert.equal(toRow(f, '2026-12-01', prev).row!.strength_tests!.tested_at, '2026-10-01')
  const g = { ...f, tests: { ...f.tests, hang1rm: '12.5' } }
  assert.deepEqual(toRow(g, '2026-12-01', prev).row!.strength_tests, { finger_1rm_added_kg: 13, tested_at: '2026-12-01' })
  const none = { ...f, tests: { ...f.tests, hang1rm: '', pullup1rm: '' } }
  assert.equal(toRow(none, '2026-12-01', prev).row!.strength_tests, null)
})

test('% of body weight is the added weight only: 100 lb on 160 lb = 63%, not 163%', () => {
  const lb = { ...emptyForm('imperial'), weight: '160', tests: { ...emptyForm().tests, pullup1rm: '100' } }
  assert.equal(pctOfBodyweight(lb, 'pullup1rm'), '63% of body weight')
  const f = { ...emptyForm('metric'), weight: '70', tests: { ...emptyForm().tests, pullup1rm: '20', hang1rm: '-7' } }
  assert.equal(pctOfBodyweight(f, 'pullup1rm'), '29% of body weight')
  assert.equal(pctOfBodyweight(f, 'hang1rm'), '-10% of body weight') // assisted: minus
  assert.equal(pctOfBodyweight({ ...f, weight: '' }, 'pullup1rm'), null)
  assert.equal(pctOfBodyweight({ ...f, tests: { ...f.tests, pullup1rm: '' } }, 'pullup1rm'), null)
  assert.equal(pctOfBodyweight(switchUnits(f, 'imperial'), 'pullup1rm'), '29% of body weight')
  assert.equal(addedPct(100, 160), 63)
  assert.equal(addedPct(-100, 160), -63) // rounds the same both ways
  assert.equal(addedPct(0, 70), 0)
})

test('sex (v1.32): optional; unknown values read as not set', () => {
  assert.equal(formFromRow(row, 'metric').sex, 'female')
  assert.equal(formFromRow({ ...row, sex: undefined }, 'metric').sex, '')
  assert.equal(formFromRow({ ...row, sex: 'other' as never }, 'metric').sex, '')
  assert.equal(toRow({ ...emptyForm(), sex: 'male' }).row!.sex, 'male')
})

test('profileUpsert: never writes injuries or wingspan, but writes height (v1.53); profileReady needs a grade or days', async () => {
  const { profileUpsert, profileReady } = await import('./profile.ts')
  const { row } = toRow({ ...emptyForm('metric'), grade: 'V5', days: '3', height: '178' })
  assert.ok(row)
  const up = profileUpsert(row!)
  assert.equal('injuries' in up, false)
  assert.equal(up.height_cm, 178)
  assert.equal('wingspan_cm' in up, false)
  assert.equal(up.max_grade, 'V5')
  assert.equal(profileReady(null), false)
  assert.equal(profileReady({ max_grade: null, days_per_week: null }), false)
  assert.equal(profileReady({ max_grade: 'V5', days_per_week: null }), true)
})

test('v1.53: six tests in four areas; legacy keys never go out; height round-trips', async () => {
  const { profileUpsert, TESTS, LEGACY_TEST_KEYS, TEST_AREAS } = await import('./profile.ts')
  assert.deepEqual(TESTS.map((t) => t.key), ['pullup_1rm_added_kg', 'pullups_max', 'lockoff_90_s', 'finger_1rm_added_kg', 'finger_open_hand_added_kg', 'campus_20_level', 'campus_30_level', 'four_by_four_grade', 'repeaters_reps', 'hanging_leg_raise_reps', 'lsit_s', 'moon_board_v', 'kilter_board_v', 'board_other_v', 'target_tap_left', 'target_tap_right', 'target_tap_hits_pro', 'calf_raise_left', 'calf_raise_right', 'calf_raise_reps_1leg', 'calf_raise_added_kg'])
  // v1.97: six areas, in the backend's display order (Fingers first); board climbing is its own area and Tension is core.
  assert.deepEqual(TEST_AREAS.map((a) => a.area), ['max', 'general', 'power', 'power_endurance', 'tension', 'board', 'foot', 'ankle'])
  assert.deepEqual([...new Set(TESTS.map((t) => t.area))].sort(), TEST_AREAS.map((a) => a.area).sort())
  // A stored row with old tests: the form never holds them, toRow never writes them, and unchanged tests keep their date.
  const stored = { bar_hang_s: 45, lsit_s: 20, pullups_max: 12, finger_hang_s: 30, pullup_1rm_added_kg: 15, tested_at: '2026-10-01' }
  const f = formFromRow({ ...row, strength_tests: stored }, 'metric')
  assert.equal(f.height, '178')
  assert.equal(f.tests.pullupsMax, '12')
  const r = toRow(f, '2026-12-01', stored).row!
  assert.deepEqual(r.strength_tests, { pullup_1rm_added_kg: 15, pullups_max: 12, lsit_s: 20, tested_at: '2026-10-01' })
  const up = profileUpsert({ ...r, strength_tests: stored })
  for (const k of LEGACY_TEST_KEYS) assert.equal(k in (up.strength_tests ?? {}), false, k)
  assert.deepEqual(up.strength_tests, { pullups_max: 12, pullup_1rm_added_kg: 15, lsit_s: 20, tested_at: '2026-10-01' })
  assert.equal(profileUpsert({ ...r, strength_tests: { bar_hang_s: 45, tested_at: '2026-10-01' } }).strength_tests, null)
})

test('v1.53: the new tests save whole numbers within range', () => {
  const f = { ...emptyForm('metric'), tests: { ...emptyForm().tests, campus20: '11', fourByFour: '7.5', repeaters: '12' } }
  const { row: r, errors } = toRow(f, '2026-12-01')
  assert.deepEqual(errors, {})
  assert.deepEqual(r!.strength_tests, { campus_20_level: 10, four_by_four_grade: 8, repeaters_reps: 12, tested_at: '2026-12-01' })
})

test('a typed minus (hyphen or U+2212) makes an assisted weight; a lone minus is not a value yet', () => {
  const f = (v: string) => ({ ...emptyForm('metric'), weight: '70', tests: { ...emptyForm().tests, hang1rm: v } })
  assert.equal(toRow(f('-20'), '2026-12-17').row!.strength_tests!.finger_1rm_added_kg, -20)
  assert.equal(toRow(f('\u221220'), '2026-12-17').row!.strength_tests!.finger_1rm_added_kg, -20)
  assert.equal(normalizeForm(f('\u221220')).tests.hang1rm, '-20')
  assert.equal(toRow(f('-'), '2026-12-17').row!.strength_tests, null) // half-typed: no value, no clamp
  assert.equal(isSettled(f('-')), true)
})

test('both weighted tests allow assistance, never below minus body weight', () => {
  const base = { ...emptyForm('metric'), weight: '40', tests: { ...emptyForm().tests, hang1rm: '-60', pullup1rm: '-10' } }
  const n = normalizeForm(base)
  assert.deepEqual([n.tests.hang1rm, n.tests.pullup1rm], ['-40', '-10']) // 40 kg climber: floor -40 on the hang
  assert.equal(toRow(base, '2026-12-17').row!.strength_tests!.finger_1rm_added_kg, -40)
  assert.equal(clampNote(base), 'Half-crimp max hang: set to -40 kg min.')
  const heavy = { ...base, weight: '80', tests: { ...base.tests, hang1rm: '-60' } }
  assert.equal(toRow(heavy, '2026-12-17').row!.strength_tests!.finger_1rm_added_kg, -50) // the -50 floor
})

test('edge and rung: sent only when not 20 and only with their test; stripped until EDGE_ON; a plan input', () => {
  const f = { ...emptyForm('metric'), weight: '70', tests: { ...emptyForm().tests, hang1rm: '10' } }
  assert.equal(toRow(f, '2026-12-17').row!.strength_tests!.finger_edge_mm, undefined)
  const wide = { ...f, fingerEdge: 30 }
  const row = toRow(wide, '2026-12-17').row!
  assert.deepEqual([row.strength_tests!.finger_edge_mm, row.strength_tests!.campus_rung_mm], [30, undefined])
  assert.equal(profileUpsert(row, true, true, false).strength_tests!.finger_edge_mm, undefined)
  assert.equal(profileUpsert(row, true, true, true).strength_tests!.finger_edge_mm, 30)
  const rep = toRow({ ...f, repeatersEdge: 30, tests: { ...f.tests, repeaters: '8' } }).row!
  assert.equal(profileUpsert(rep, true, true, true, false).strength_tests!.repeaters_edge_mm, undefined)
  assert.equal(profileUpsert(rep, true, true, true, true).strength_tests!.repeaters_edge_mm, 30)
  assert.equal(formFromRow({ ...row, strength_tests: { ...row.strength_tests, repeaters_edge_mm: 35 } }, 'metric').repeatersEdge, 35)
  assert.equal(toRow({ ...wide, tests: { ...wide.tests, hang1rm: '', pullupsMax: '5' } }, '2026-12-17').row!.strength_tests!.finger_edge_mm, undefined) // no hang, no edge
  assert.notEqual(planInputsKey(row), planInputsKey(toRow(f, '2026-12-17').row!))
  assert.equal(formFromRow(row, 'metric').fingerEdge, 30)
  assert.equal(formFromRow({ ...row, strength_tests: { ...row.strength_tests, finger_edge_mm: 99 } }, 'metric').fingerEdge, 20) // unknown edge = 20
})

test('aboutSummary: one line for the collapsed card', () => {
  assert.equal(aboutSummary(emptyForm('metric')), 'Not filled in yet')
  assert.equal(aboutSummary({ ...emptyForm('imperial'), grade: 'V5', days: '3', height: '5', heightIn: '10', weight: '161', sex: 'female' }), 'V5 · up to 3 days/wk · 5\'10" · 161 lb · Female')
  assert.equal(aboutSummary({ ...emptyForm('metric'), height: '178', weight: '73' }), '178 cm · 73 kg')
  assert.equal(aboutSummary({ ...emptyForm('imperial'), height: '6' }), '6\'0"')
})

test('grade slider: V1..V12, stored grades outside it sit at the nearest end', () => {
  assert.equal(gradeToSlider('V5'), 5)
  assert.equal(gradeToSlider('V12'), 12)
  assert.equal(gradeToSlider('V1'), 1)
  assert.equal(gradeToSlider('V0'), 1)
  assert.equal(gradeToSlider('VB'), 1)
  assert.equal(gradeToSlider('V16'), 12)
  assert.equal(gradeToSlider(''), null)
  assert.equal(gradeToSlider('x'), null)
  assert.equal(gradeFromSlider(7), 'V7')
  assert.equal(gradeFromSlider(0), 'V1')
  assert.equal(gradeFromSlider(30), 'V12')
  assert.ok(GRADES.includes(gradeFromSlider(7) as never)) // what the slider writes is a valid grade
})

test('train days: clean, toggle, max days never above the chosen days', () => {
  assert.deepEqual(cleanTrainDays([4, 0, 0, 9, -1, 2.5, 'x', 2]), [0, 2, 4])
  assert.deepEqual(cleanTrainDays(null), [])
  assert.deepEqual(toggleTrainDay([0, 2], 1), [0, 1, 2])
  assert.deepEqual(toggleTrainDay([0, 2], 2), [0])
  assert.equal(clampMaxDays('5', [0, 2, 4]), '3')
  assert.equal(clampMaxDays('2', [0, 2, 4]), '2')
  assert.equal(clampMaxDays('5', []), '5') // no weekdays chosen: no limit
  assert.equal(clampMaxDays('', [0, 2, 4]), '')
  const f = { ...emptyForm('metric'), grade: 'V5', days: '6', trainDays: [0, 2, 4] }
  assert.equal(normalizeForm(f).days, '3')
  const { row } = toRow(f)
  assert.equal(row?.days_per_week, 3)
  assert.deepEqual(row?.train_days, [0, 2, 4])
  assert.equal(toRow({ ...f, trainDays: [] }).row?.train_days, undefined)
  assert.equal(profileUpsert(toRow({ ...f, trainDays: [] }).row!, true).train_days, null)
})

test('train days: a plan input; sent only when the flag is on; read back from the row', () => {
  const a = toRow({ ...emptyForm('metric'), grade: 'V5', days: '3', trainDays: [0, 2, 4] }).row!
  const b = toRow({ ...emptyForm('metric'), grade: 'V5', days: '3', trainDays: [0, 2, 5] }).row!
  assert.notEqual(planInputsKey(a), planInputsKey(b))
  assert.equal('train_days' in profileUpsert(a, false), false)
  assert.deepEqual(profileUpsert(a, true).train_days, [0, 2, 4])
  assert.deepEqual(formFromRow({ ...a, train_days: [4, 0] }, 'metric').trainDays, [0, 4])
  assert.deepEqual(formFromRow({ ...a, train_days: undefined }, 'metric').trainDays, [])
})

test('weekday picker replaces the max-days slider: days = chosen count; the last day stays; summary lists the days', () => {
  assert.deepEqual(toggleTrainDay([2], 2, true), [2])
  assert.deepEqual(toggleTrainDay([2, 4], 2, true), [4])
  assert.deepEqual(toggleTrainDay([2], 4, true), [2, 4])
  assert.deepEqual(toggleTrainDay([2], 2), []) // without the rule it can clear
  assert.equal(daysFromPicker([0, 2, 4, 5], '2'), '4')
  assert.equal(daysFromPicker([], '3'), '3')
  const f = { ...emptyForm('metric'), grade: 'V5', days: '4', trainDays: [0, 2, 4, 5] }
  assert.equal(aboutSummary(f, true), 'V5 · Mon Wed Fri Sat')
  assert.equal(aboutSummary(f), 'V5 · up to 4 days/wk') // flag off: the slider's wording
  assert.equal(aboutSummary({ ...f, trainDays: [] }, true), 'V5 · up to 4 days/wk')
  const { row } = toRow(f)
  assert.equal(row?.days_per_week, 4)
  assert.deepEqual(profileUpsert(row!, true).train_days, [0, 2, 4, 5])
})

test('equipment: known ids in list order, toggle, plan input, sent only when on, summary', () => {
  assert.deepEqual(cleanEquipment(['weights', 'gym', 'x', 'gym']), ['gym', 'weights'])
  assert.deepEqual(cleanEquipment(null), [])
  assert.deepEqual(toggleEquipment(['gym'], 'hangboard'), ['gym', 'hangboard'])
  assert.deepEqual(toggleEquipment(['gym', 'hangboard'], 'gym'), ['hangboard'])
  assert.equal(equipmentSummary(['gym', 'board', 'weights']), 'Climbing gym, Board, Weights')
  const f = { ...emptyForm('metric'), grade: 'V5', equipment: ['gym', 'hangboard'] }
  const row = toRow(f).row!
  assert.deepEqual(row.equipment, ['gym', 'hangboard'])
  assert.equal(toRow({ ...f, equipment: [] }).row?.equipment, undefined)
  assert.notEqual(planInputsKey(row), planInputsKey(toRow({ ...f, equipment: ['gym'] }).row!))
  assert.equal('equipment' in profileUpsert(row, false, false), false)
  assert.deepEqual(profileUpsert(row, false, true).equipment, ['gym', 'hangboard'])
  assert.equal(profileUpsert(toRow({ ...f, equipment: [] }).row!, false, true).equipment, null)
  assert.deepEqual(formFromRow({ ...row, equipment: ['hangboard', 'gym'] }, 'metric').equipment, ['gym', 'hangboard'])
  assert.equal(aboutSummary(f, false, true), 'V5 · Climbing gym, Hangboard')
  assert.equal(aboutSummary(f), 'V5')
})

test('emptySections (Tension is optional, never missing): every section with an empty field, in page order; none when all filled; equipment ignored', () => {
  const tests = { pullup1rm: '20', pullupsMax: '10', hang1rm: '5', campus20: '2', campus30: '3', fourByFour: '4', repeaters: '8' }
  const full = { ...emptyForm('metric'), grade: 'V5', days: '3', trainDays: [0, 2, 4], height: '178', weight: '75', sex: 'male' as const, tests: { ...emptyForm().tests, ...tests } }
  assert.deepEqual(emptySections(full, true), [])
  assert.deepEqual(emptySections({ ...full, equipment: [] }, true), []) // equipment empty is a valid answer
  for (const patch of [{ grade: '' }, { trainDays: [] }, { height: '' }, { weight: ' ' }, { sex: '' as const }]) assert.deepEqual(emptySections({ ...full, ...patch }, true), ['about'])
  assert.deepEqual(emptySections({ ...full, days: '', trainDays: [0] }, true), []) // picker on: the weekdays count, not the max days
  assert.deepEqual(emptySections({ ...full, days: '', trainDays: [0] }, false), ['about']) // picker off: the max days count
  const t = (patch: object) => ({ ...full, tests: { ...full.tests, ...patch } })
  assert.deepEqual(emptySections(t({ pullupsMax: '' }), true), ['general'])
  assert.deepEqual(emptySections(t({ hang1rm: '' }), true), ['max'])
  assert.deepEqual(emptySections(t({ campus20: '' }), true), []) // the other rung is enough
  assert.deepEqual(emptySections(t({ campus20: '', campus30: '' }), true), ['power'])
  assert.deepEqual(emptySections(t({ repeaters: '' }), true), ['power_endurance'])
  assert.deepEqual(emptySections({ ...t({ repeaters: '', hang1rm: '' }), grade: '' }, true), ['about', 'max', 'power_endurance'])
})

test('clampNote names the first value pulled to its range end, and nothing for plain rounding', () => {
  const f = emptyForm()
  assert.equal(clampNote(f), null)
  assert.equal(clampNote({ ...f, units: 'metric', height: '250' }), 'Height: set to 230 cm max.')
  assert.equal(clampNote({ ...f, units: 'metric', weight: '10' }), 'Weight: set to 25 kg min.')
  assert.equal(clampNote({ ...f, units: 'imperial', height: '9', heightIn: '0' }), 'Height: set to 7 ft 7 in max.')
  assert.equal(clampNote({ ...f, units: 'metric', height: '170.4', weight: '70.6' }), null)
})

test('daysLabel: Every day, Weekdays, Weekends, else the short list (and the About summary uses it)', () => {
  assert.equal(daysLabel([0, 1, 2, 3, 4, 5, 6]), 'Every day')
  assert.equal(daysLabel([4, 3, 2, 1, 0]), 'Weekdays') // order does not matter
  assert.equal(daysLabel([5, 6]), 'Weekends')
  assert.equal(daysLabel([0, 2, 4]), 'Mon Wed Fri')
  assert.equal(daysLabel([0, 1, 2, 3]), 'Mon Tue Wed Thu') // not Mon-Fri
  assert.equal(daysLabel([0, 1, 2, 3, 4, 5]), 'Mon Tue Wed Thu Fri Sat')
  assert.equal(daysLabel([]), '')
  const f = { ...emptyForm('metric'), grade: 'V6', trainDays: [0, 1, 2, 3, 4, 5, 6], height: '178' }
  assert.equal(aboutSummary(f, true), 'V6 · Every day · 178 cm')
})

test('scoreBodyOf: the typed values for a live score, no tested_at; null with no test', () => {
  const f = { ...emptyForm('metric'), weight: '70', height: '175', sex: 'male' as const, tests: { ...emptyForm().tests, pullupsMax: '12' } }
  assert.deepEqual(scoreBodyOf(f), { height_cm: 175, weight_kg: 70, sex: 'male', max_grade: null, strength_tests: { pullups_max: 12 } })
  assert.equal(scoreBodyOf(emptyForm('metric')), null)
  assert.equal(scoreBodyOf({ ...f, weight: 'x' })?.weight_kg, undefined) // an unreadable value is left out
})

// Mirrors the live GET /strength/options (2026-12-21): campus levels 0-8 (level 7 is "1-5-8, small rungs", hidden by the page), tension tests and 0-17.
test('strength options mirror the backend (v1.81)', () => {
  const moves = [null, '1-2-3', '1-2-3-4', '1-3-5', '1-4-7', '1-5-7', '1-5-8', '1-5-8', '1-6-9']
  assert.equal(CAMPUS_LEVELS.length, moves.length)
  moves.forEach((m, i) => m && assert.equal(CAMPUS_LEVELS[i], m))
  const board = TESTS.filter((x) => x.area === 'board')
  assert.deepEqual(board.map((x) => [x.key, x.label, x.lo, x.hi]), [['moon_board_v', 'MoonBoard', 0, 17], ['kilter_board_v', 'Kilter Board', 0, 17], ['board_other_v', 'Tension Board', 0, 17]])
  // v1.97: Tension is core (leg raise, L-sit); the new Pulling and Fingers tests.
  assert.deepEqual(TESTS.filter((x) => x.area === 'tension').map((x) => [x.key, x.lo, x.hi]), [['hanging_leg_raise_reps', 0, 60], ['lsit_s', 0, 300]])
  assert.deepEqual(TESTS.filter((x) => x.key === 'lockoff_90_s' || x.key === 'finger_open_hand_added_kg').map((x) => [x.key, x.area, x.label]), [['lockoff_90_s', 'general', '90° lock-off hold'], ['finger_open_hand_added_kg', 'max', 'Open-hand max hang']])
})

// v1.84 (CAMPUS_V2_ON, on): 11 moves, verified against the live GET /strength/options (2026-12-22), two fields under Power (the agreed list).
test('v1.84 campus: 11 moves with the grades on 20 and 30 mm, two optional fields', () => {
  assert.deepEqual(CAMPUS_MOVES.map((m) => [m.label, m.v20, m.v30]), [
    ['1-2-3, feet on', 'V3', 'V2'], ['1-2-3, feet off', 'V4', 'V3'], ['1-2-3-4', 'V5', 'V4'], ['1-3-5', 'V6', 'V5'], ['1-3-5-7', 'V7', 'V6'], ['1-4-7', 'V8', 'V7'],
    ['1-5-7', 'V9', 'V8'], ['1-5-8', 'V10', 'V9'], ['1-6-9', 'V11', 'V10'], ['1-6-10', 'V12', 'V11'], ['1-5-9', 'V13', 'V12'],
  ])
  const two = ALL_TESTS.filter((x) => x.field === 'campus20' || x.field === 'campus30')
  assert.deepEqual(two.map((x) => [x.key, x.label, x.area, x.lo, x.hi, x.options?.length]), [['campus_20_level', 'Campus board, 20 mm', 'power', 0, 10, 12], ['campus_30_level', 'Campus board, 30 mm', 'power', 0, 10, 12]])
  assert.equal(two[0].options?.[0][1], 'Not tested') // optional
  assert.equal(two[0].options?.[3][1], '1-2-3-4')
  assert.equal(two[1].options?.[3][1], '1-2-3-4')
  assert.deepEqual(two[0].options?.slice(1, 3).map(([, l]) => l), ['1-2-3, feet on', '1-2-3, feet off']) // the move only, no grade
  assert.equal(two[0].options?.some((o) => / · V\d/.test(o[1])), false)
  assert.equal(two[0].options?.some(([, l]) => /below/i.test(l) || /small rungs/i.test(l)), false)
})

test('v1.84: first save with the new campus fields clears the old campus keys once', () => {
  const f = { ...emptyForm('metric'), tests: { ...emptyForm().tests, campus20: '4' } }
  const r = toRow(f, undefined, { campus_level: 3, campus_rung_mm: 30, campus_feet: 1 }).row
  assert.deepEqual([r?.strength_tests?.campus_20_level, r?.strength_tests?.campus_level, r?.strength_tests?.campus_rung_mm, r?.strength_tests?.campus_feet], [4, null, null, null])
  assert.equal('campus_level' in (toRow(f, undefined, { campus_20_level: 4 }).row?.strength_tests ?? {}), false)
})
