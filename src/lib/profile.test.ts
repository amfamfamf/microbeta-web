/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { emptyForm, formFromRow, GRADES, newInjury, pctOfBodyweight, switchUnits, toRow, type ProfileRow } from './profile.ts'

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
  assert.deepEqual([i.height, i.heightIn, i.weight], ['5', '10', '154.3'])
  const back = toRow(i, '2026-12-01', row.strength_tests).row!
  assert.equal(back.height_cm, 178)
  assert.equal(back.weight_kg, 70)
  assert.equal(back.wingspan_cm, 183)
})

test('switching units keeps the values (and keeps half-typed text)', () => {
  const base = emptyForm('metric')
  const f = switchUnits({ ...base, height: '170', weight: '60', tests: { ...base.tests, hang1rm: '-10', pullup1rm: '1x' } }, 'imperial')
  assert.deepEqual([f.height, f.heightIn, f.weight, f.tests.hang1rm, f.tests.pullup1rm], ['5', '7', '132.3', '-22', '1x'])
  assert.equal(switchUnits({ ...emptyForm('metric'), height: 'abc' }, 'imperial').height, 'abc')
})

test('empty form is a valid, empty profile', () => {
  assert.deepEqual(toRow(emptyForm()).row, {
    height_cm: null, weight_kg: null, wingspan_cm: null, max_grade: null, days_per_week: null, sex: null, injuries: [], strength_tests: null,
  })
})

test('out of range and bad input give a message per field', () => {
  const { row: r, errors } = toRow(
    { ...emptyForm('metric'), height: '90', weight: 'x', tests: { ...emptyForm().tests, hang1rm: '-60', pullup1rm: '200' }, injuries: [{ ...newInjury(), note: 'n'.repeat(201) }] },
    '2026-12-01',
  )
  assert.equal(r, null)
  assert.deepEqual(Object.keys(errors).sort(), ['hang1rm', 'height', 'note0', 'pullup1rm', 'weight'])
  assert.equal(errors.height, 'Enter 100–230 cm.')
  assert.equal(toRow({ ...emptyForm('imperial'), height: '2' }).errors.height, 'Enter 3 ft 3 in to 7 ft 7 in.')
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
  assert.deepEqual(toRow(g, '2026-12-01', prev).row!.strength_tests, { finger_1rm_added_kg: 12.5, tested_at: '2026-12-01' })
  const none = { ...f, tests: { ...f.tests, hang1rm: '', pullup1rm: '' } }
  assert.equal(toRow(none, '2026-12-01', prev).row!.strength_tests, null)
})

test('1RM as % of bodyweight (total load ÷ bodyweight)', () => {
  const f = { ...emptyForm('metric'), weight: '70', tests: { ...emptyForm().tests, pullup1rm: '20', hang1rm: '-7' } }
  assert.equal(pctOfBodyweight(f, 'pullup1rm'), '129% of bodyweight')
  assert.equal(pctOfBodyweight(f, 'hang1rm'), '90% of bodyweight')
  assert.equal(pctOfBodyweight({ ...f, weight: '' }, 'pullup1rm'), null)
  const lb = switchUnits(f, 'imperial')
  assert.equal(pctOfBodyweight(lb, 'pullup1rm'), '129% of bodyweight')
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
  assert.deepEqual(TESTS.map((t) => t.key), ['pullup_1rm_added_kg', 'pullups_max', 'finger_1rm_added_kg', 'campus_level', 'four_by_four_grade', 'repeaters_reps'])
  assert.deepEqual(TEST_AREAS.map((a) => a.area), ['general', 'max', 'power', 'power_endurance'])
  assert.deepEqual([...new Set(TESTS.map((t) => t.area))], TEST_AREAS.map((a) => a.area))
  // A stored row with old tests: the form never holds them, toRow never writes them, and unchanged tests keep their date.
  const stored = { bar_hang_s: 45, lsit_s: 20, pullups_max: 12, finger_hang_s: 30, pullup_1rm_added_kg: 15, tested_at: '2026-10-01' }
  const f = formFromRow({ ...row, strength_tests: stored }, 'metric')
  assert.equal(f.height, '178')
  assert.equal(f.tests.pullupsMax, '12')
  const r = toRow(f, '2026-12-01', stored).row!
  assert.deepEqual(r.strength_tests, { pullup_1rm_added_kg: 15, pullups_max: 12, tested_at: '2026-10-01' })
  const up = profileUpsert({ ...r, strength_tests: stored })
  for (const k of LEGACY_TEST_KEYS) assert.equal(k in (up.strength_tests ?? {}), false, k)
  assert.deepEqual(up.strength_tests, { pullups_max: 12, pullup_1rm_added_kg: 15, tested_at: '2026-10-01' })
  assert.equal(profileUpsert({ ...r, strength_tests: { bar_hang_s: 45, tested_at: '2026-10-01' } }).strength_tests, null)
})

test('v1.53: new tests are whole numbers in range', () => {
  const f = { ...emptyForm('metric'), tests: { ...emptyForm().tests, campus: '9', fourByFour: '7.5', repeaters: '12' } }
  const { row: r, errors } = toRow(f)
  assert.equal(r, null)
  assert.ok(errors.campus && errors.fourByFour && !errors.repeaters)
  const ok = toRow({ ...f, tests: { ...f.tests, campus: '0', fourByFour: '7' } }).row!
  assert.deepEqual(ok.strength_tests, { campus_level: 0, four_by_four_grade: 7, repeaters_reps: 12, tested_at: ok.strength_tests!.tested_at })
})
