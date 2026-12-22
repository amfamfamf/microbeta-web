/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { StrengthGrade } from './plan.ts'
import { addedFromRatio, campusTarget, goalFor } from './strengthGoal.ts'

const row = (testKey: string, next_grade: string | null | undefined, next_target: number | null | undefined, value = 1): StrengthGrade => ({
  test: testKey,
  value,
  grade: 'V4',
  percentile: 50,
  gap: false,
  target_for_your_grade: null,
  next_grade,
  next_target,
})

test('addedFromRatio: added weight in the user unit, rounded up, float noise ignored', () => {
  assert.equal(addedFromRatio(1.3, 70, 'metric'), 21) // (1.3 - 1) × 70 = 21.000000000000004
  assert.equal(addedFromRatio(1.31, 70, 'metric'), 22)
  assert.equal(addedFromRatio(1.2, 70, 'imperial'), 31) // 14 kg = 30.9 lb
})

test('goalFor: a weighted goal turns the ratio into added weight', () => {
  assert.deepEqual(goalFor(row('finger_1rm_added_kg', 'V6', 1.3), 70, 'metric'), { action: 'Hit +21 kg', result: 'to get V6 strength' })
  assert.deepEqual(goalFor(row('pullup_1rm_added_kg', 'V5', 1.2), 70, 'imperial'), { action: 'Hit +31 lb', result: 'to get V5 strength' })
  assert.equal(goalFor(row('finger_1rm_added_kg', 'V6', 1.3), null, 'metric'), null) // no weight
})

test('goalFor: the other tests use the raw number', () => {
  assert.deepEqual(goalFor(row('pullups_max', 'V5', 12), 70, 'metric'), { action: 'Hit 12 in a row', result: 'to get V5 strength' })
  assert.deepEqual(goalFor(row('campus_level', 'V5', 3), 70, 'metric'), { action: 'Reach ladder 1-3-5', result: 'to get V5 strength' })
  assert.deepEqual(goalFor(row('four_by_four_grade', 'V5', 3), 70, 'metric'), { action: 'Finish a V3 4x4', result: 'to get V5 strength' })
  assert.deepEqual(goalFor(row('repeaters_reps', 'V5', 6), 70, 'metric'), { action: 'Hit 6 reps', result: 'to get V5 strength' })
})

test('goalFor: top band, missing row and stored rows without next_grade', () => {
  assert.deepEqual(goalFor(row('pullups_max', null, null), 70, 'metric'), { action: "You're at the max grade", result: 'of our benchmarks' })
  assert.equal(goalFor(undefined, 70, 'metric'), null)
  assert.equal(goalFor(row('pullups_max', undefined, undefined), 70, 'metric'), null)
})

test('v1.60 next_test: less help, or the next smaller edge, on the user\'s own edge', () => {
  const base = { test: 'finger_1rm_added_kg', value: 1, grade: 'V4', percentile: 50, gap: false, target_for_your_grade: null, next_grade: 'V5', next_target: 1.3 }
  assert.deepEqual(goalFor({ ...base, next_test: { added_kg: -5, edge_mm: 30 } }, 70, 'metric'), { action: 'Next: −5 kg on a 30 mm edge', result: 'toward V5 strength' })
  assert.deepEqual(goalFor({ ...base, next_test: { added_kg: 0, edge_mm: 25 } }, 70, 'metric'), { action: 'Next: body weight only on a 25 mm edge', result: 'toward V5 strength' })
  assert.deepEqual(goalFor({ ...base, test: 'pullup_1rm_added_kg', next_test: { added_kg: 0 } }, 70, 'metric'), { action: 'Next: body weight only', result: 'toward V5 strength' })
  assert.deepEqual(goalFor({ ...base, next_test: null }, 70, 'metric'), { action: 'Hit +21 kg', result: 'to get V5 strength' })
})

test('v1.70 campus: the move text, the rung and the feet', () => {
  const c = { test: 'campus_level', value: 2, grade: 'V3', percentile: 50, gap: false, target_for_your_grade: null, next_grade: 'V4', next_target: '1-2-3-4' as string | number | null }
  assert.deepEqual(goalFor({ ...c, next_rung_mm: 20 }, 70, 'metric'), { action: 'Reach ladder 1-2-3-4 on 20 mm rungs', result: 'to get V4 strength' })
  assert.deepEqual(goalFor({ ...c, next_rung_mm: 30, next_feet: 'on' }, 70, 'metric'), { action: 'Reach ladder 1-2-3-4 on 30 mm rungs, feet on', result: 'to get V4 strength' })
  assert.deepEqual(goalFor({ ...c, next_target: '1-5-9 or a controlled double dyno', next_rung_mm: 20, next_feet: 'off', next_grade: 'V11+' }, 70, 'metric'), { action: 'Reach 1-5-9 or a controlled double dyno on 20 mm rungs, feet off', result: 'to get V11+ strength' })
  assert.deepEqual(goalFor(c, 70, 'metric'), { action: 'Reach ladder 1-2-3-4', result: 'to get V4 strength' }) // no rung: no size
  assert.deepEqual(goalFor({ ...c, next_target: 3 }, 70, 'metric'), { action: 'Reach ladder 1-3-5', result: 'to get V4 strength' }) // older number
  assert.deepEqual(goalFor({ ...c, next_target: 42 }, 70, 'metric'), { action: 'Reach 42', result: 'to get V4 strength' }) // out of the ladder: no crash
})

test('v1.70 finger: the added weight names the edge', () => {
  const f = { test: 'finger_1rm_added_kg', value: 1, grade: 'V4', percentile: 50, gap: false, target_for_your_grade: null, next_grade: 'V5', next_target: 1.1 as string | number | null }
  assert.deepEqual(goalFor({ ...f, next_edge_mm: 20 }, 70, 'metric'), { action: 'Hit +7 kg on a 20 mm edge', result: 'to get V5 strength' })
  assert.deepEqual(goalFor({ ...f, next_edge_mm: 20 }, 70, 'imperial'), { action: 'Hit +16 lb on a 20 mm edge', result: 'to get V5 strength' })
  assert.deepEqual(goalFor(f, 70, 'metric'), { action: 'Hit +7 kg', result: 'to get V5 strength' }) // no edge field: today's text
  assert.deepEqual(goalFor({ ...f, next_grade: 'V11+' }, 70, 'metric'), { action: 'Hit +7 kg', result: 'to get V11+ strength' })
})

import { nextGradeCaption } from './strengthGoal.ts'

const sg = (o: object) => ({ test: 'pullups_max', value: 3, grade: 'V3', percentile: 50, gap: false, target_for_your_grade: null, next_grade: 'V4', next_target: 17, ...o }) as never

test('nextGradeCaption: target value per test type', () => {
  assert.equal(nextGradeCaption(sg({}), null, 'metric'), 'Next grade: 17 reps')
  assert.equal(nextGradeCaption(sg({ next_target: 1 }), null, 'metric'), 'Next grade: 1 rep')
  assert.equal(nextGradeCaption(sg({ test: 'repeaters_reps', next_target: 12, next_edge_mm: 20 }), null, 'metric'), 'Next grade: 12 reps on 20 mm')
  assert.equal(nextGradeCaption(sg({ test: 'repeaters_reps', next_target: 12 }), null, 'metric'), 'Next grade: 12 reps')
  assert.equal(nextGradeCaption(sg({ test: 'four_by_four_grade', next_target: 5 }), null, 'metric'), 'Next grade: V5')
  assert.equal(nextGradeCaption(sg({ test: 'campus_level', next_target: '1-2-3-4', next_rung_mm: 30, next_feet: 'on' }), null, 'metric'), 'Next grade: ladder 1-2-3-4 on 30 mm rungs, feet on')
  assert.equal(nextGradeCaption(sg({ test: 'campus_level', next_target: '1-2-3-4' }), null, 'metric'), 'Next grade: ladder 1-2-3-4')
})

test('nextGradeCaption: weighted tests use added weight in the user unit', () => {
  const w = sg({ test: 'pullup_1rm_added_kg', next_target: 1.7 })
  assert.equal(nextGradeCaption(w, 70, 'metric'), 'Next grade: 49 kg')
  assert.match(nextGradeCaption(w, 70, 'imperial')!, /^Next grade: \d+ lb$/)
  assert.equal(nextGradeCaption(w, null, 'metric'), null)
  assert.equal(nextGradeCaption(sg({ test: 'finger_1rm_added_kg', next_target: 1, next_edge_mm: 20 }), 70, 'metric'), 'Next grade: 0 kg on 20 mm')
  const assist = sg({ test: 'finger_1rm_added_kg', next_test: { added_kg: -9.07, edge_mm: 20 } })
  assert.equal(nextGradeCaption(assist, 70, 'imperial'), 'Next grade: −20 lb on 20 mm')
})

test('nextGradeCaption: top grade and missing data', () => {
  assert.equal(nextGradeCaption(sg({ next_grade: null, next_target: null }), null, 'metric'), 'Max grade')
  assert.equal(nextGradeCaption(undefined, null, 'metric'), null)
  assert.equal(nextGradeCaption(sg({ next_grade: undefined }), null, 'metric'), null)
  assert.equal(nextGradeCaption(sg({ next_target: null }), null, 'metric'), null)
})

test('campusTarget: numbers get "ladder", other moves keep their words', () => {
  assert.equal(campusTarget('1-5-9 or a controlled double dyno', 20, 'off'), '1-5-9 or a controlled double dyno on 20 mm rungs, feet off')
  assert.equal(campusTarget('1-4-7'), 'ladder 1-4-7')
})

test('campus caption prefers next_label (v1.81)', () => {
  const c = { test: 'campus_level', value: 2, grade: 'V3', percentile: 50, gap: false, target_for_your_grade: null, next_grade: 'V4', next_target: '1-5-8', next_label: '1-5-8 on large rungs (30 mm), feet off' }
  assert.equal(nextGradeCaption(c, null, 'metric'), 'Next grade: 1-5-8 on large rungs (30 mm), feet off')
})

test('board tests (Tension): the next grade is a V grade, never reps', () => {
  const b = { test: 'kilter_board_v', value: 4, grade: 'V4', percentile: 50, gap: false, target_for_your_grade: null, next_grade: 'V5', next_target: 5 }
  assert.equal(nextGradeCaption(b, null, 'metric'), 'Next grade: V5')
  assert.deepEqual(goalFor(b, null, 'metric'), { action: 'Finish a V5 benchmark', result: 'to get V5 strength' })
})

test('v1.84 campus rows: next_label first, else the move on the rung of the key', () => {
  const c = { test: 'campus_30_level', value: 3, grade: 'V4', percentile: 50, gap: false, target_for_your_grade: null, next_grade: 'V5', next_target: '1-3-5-7' as string | number | null }
  assert.equal(nextGradeCaption({ ...c, next_label: '1-3-5-7 on 30 mm rungs' }, null, 'metric'), 'Next grade: 1-3-5-7 on 30 mm rungs')
  assert.equal(nextGradeCaption(c, null, 'metric'), 'Next grade: ladder 1-3-5-7 on 30 mm rungs')
  assert.deepEqual(goalFor({ ...c, next_label: '1-3-5-7 on 30 mm rungs' }, null, 'metric'), { action: 'Reach 1-3-5-7 on 30 mm rungs', result: 'to get V5 strength' })
  assert.equal(nextGradeCaption({ ...c, test: 'campus_20_level', next_target: 4 }, null, 'metric'), 'Next grade: ladder 1-3-5-7 on 20 mm rungs')
})

test('campus next_label from BE may start with "Next grade:" (no double prefix)', () => {
  const c = { test: 'campus_20_level', value: 3, grade: 'V6', percentile: 50, gap: false, target_for_your_grade: null, next_grade: 'V7', next_target: '1-3-5-7', next_label: 'Next grade: 1-3-5-7 on 20 mm' }
  assert.equal(nextGradeCaption(c, null, 'metric'), 'Next grade: 1-3-5-7 on 20 mm')
  assert.equal(goalFor(c, null, 'metric')?.action, 'Reach 1-3-5-7 on 20 mm')
})
