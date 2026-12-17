/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bandIndex, estimateFrom, goalFor, heightFactor, targets } from './strengthGoal.ts'

const base = { weight_kg: 70, height_cm: 175, sex: 'male' as const }

test('height factor: ±1% per 5 cm from 175 (men) / 163 (women), at most ±4%, none without a height', () => {
  assert.equal(heightFactor(175, 'male'), 1)
  assert.ok(Math.abs(heightFactor(185, 'male') - 0.98) < 1e-9)
  assert.ok(Math.abs(heightFactor(165, null) - 1.02) < 1e-9)
  assert.equal(heightFactor(230, 'male'), 0.96)
  assert.equal(heightFactor(100, 'male'), 1.04)
  assert.equal(heightFactor(null, 'male'), 1)
  assert.equal(heightFactor(163, 'female'), 1)
})

test('only the two weighted tests are height scaled; women use their own tables', () => {
  assert.deepEqual(targets('pullups_max', 'male', 150), [8, 10, 12, 15, 17, 20, 22, 25])
  assert.equal(targets('finger_1rm_added_kg', 'female', 163)[2], 1.15)
  assert.equal(targets('finger_1rm_added_kg', 'male', 175)[2], 1.2)
  assert.equal(targets('pullups_max', 'female', 163)[0], 8) // no women's table for reps: same
})

test('band: the highest met band wins; below V3 = -1; weighted needs a weight', () => {
  const row = (added: number, extra = {}) => ({ ...base, strength_tests: { finger_1rm_added_kg: added }, ...extra })
  assert.equal(bandIndex('finger_1rm_added_kg', row(14)), 2) // 84/70 = 1.2 → V5
  assert.equal(bandIndex('finger_1rm_added_kg', row(13.9)), 1)
  assert.equal(bandIndex('finger_1rm_added_kg', row(-10)), -1)
  assert.equal(bandIndex('finger_1rm_added_kg', row(14, { weight_kg: null })), null)
  assert.equal(bandIndex('pullups_max', { ...base, strength_tests: {} }), null)
})

test('goalFor: the next band, in the user unit, rounded up', () => {
  // 70 kg, 175 cm: V5 now (14 kg added); V6 needs 1.30 → 21 kg added.
  const r = { ...base, strength_tests: { finger_1rm_added_kg: 14 } }
  assert.deepEqual(goalFor('finger_1rm_added_kg', r, 'metric'), { action: 'Hit +21 kg', result: 'to get V6 strength' })
  // In pounds: 21 kg = 46.3 lb → 47.
  assert.equal(goalFor('finger_1rm_added_kg', r, 'imperial')!.action, 'Hit +47 lb')
  // Height scaling: a 185 cm climber needs 2% less: 1.30 × 0.98 = 1.274 → 19.18 kg → 20.
  assert.equal(goalFor('finger_1rm_added_kg', { ...r, height_cm: 185, strength_tests: { finger_1rm_added_kg: 14 } }, 'metric')!.action, 'Hit +20 kg')
  assert.equal(goalFor('pullups_max', { ...base, strength_tests: { pullups_max: 10 } }, 'metric')!.action, 'Hit 12 in a row') // V4 now → V5 needs 12
  assert.deepEqual(goalFor('pullups_max', { ...base, strength_tests: { pullups_max: 10 } }, 'metric')!.result, 'to get V5 strength')
  assert.equal(goalFor('campus_level', { ...base, strength_tests: { campus_level: 3 } }, 'metric')!.action, 'Reach 1-4-7') // level 3 = V5 → V6 needs level 4
  assert.equal(goalFor('four_by_four_grade', { ...base, strength_tests: { four_by_four_grade: 0 } }, 'metric')!.action, 'Finish a V1 4x4') // below V3 → V3 needs V1
  assert.equal(goalFor('repeaters_reps', { ...base, strength_tests: { repeaters_reps: 3 } }, 'metric')!.action, 'Hit 4 reps')
  assert.deepEqual(goalFor('repeaters_reps', { ...base, strength_tests: { repeaters_reps: 20 } }, 'metric'), { action: "You're at the top", result: 'of our benchmarks' })
  assert.equal(goalFor('repeaters_reps', { ...base, strength_tests: {} }, 'metric'), null)
  assert.equal(goalFor('finger_1rm_added_kg', { ...r, weight_kg: null }, 'metric'), null)
})

test('estimateFrom: area scores, rated areas only, rounded half up', () => {
  assert.equal(estimateFrom({ ...base, strength_tests: {} }), null)
  assert.equal(estimateFrom({ ...base, strength_tests: { finger_1rm_added_kg: 14 } })!.grade, 'V5') // V5 = index 2; one area is enough to rate
  // Two areas: finger V5 (2, weight 35) and campus level 5 = V7 (4, weight 25): (35×2 + 25×4) / 60 = 2.83 → V6.
  const e = estimateFrom({ ...base, strength_tests: { finger_1rm_added_kg: 14, campus_level: 5 } })!
  assert.deepEqual([e.grade, e.score, e.areas_rated, e.areas_total], ['V6', 2.83, 2, 4])
  assert.deepEqual(e.areas.map((a) => [a.area, a.grade]), [['max', 'V5'], ['power', 'V7']])
  // Test weights inside an area: pull-ups max 10 (V4 = 1, weight 40) with no pull-up 1RM → just that test.
  assert.equal(estimateFrom({ ...base, strength_tests: { pullups_max: 10 } })!.areas[0].grade, 'V4')
  // Below V3 and the top band.
  assert.equal(estimateFrom({ ...base, strength_tests: { finger_1rm_added_kg: -10 } })!.grade, 'below V3')
  assert.equal(estimateFrom({ ...base, strength_tests: { repeaters_reps: 20 } })!.grade, 'V10+')
  // A weighted test with no body weight cannot be scored.
  assert.equal(estimateFrom({ ...base, weight_kg: null, strength_tests: { finger_1rm_added_kg: 14 } }), null)
})
