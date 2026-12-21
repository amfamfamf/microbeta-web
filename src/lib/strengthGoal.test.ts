/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { StrengthGrade } from './plan.ts'
import { addedFromRatio, goalFor } from './strengthGoal.ts'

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
  assert.deepEqual(goalFor(row('campus_level', 'V5', 3), 70, 'metric'), { action: 'Reach 1-3-5', result: 'to get V5 strength' })
  assert.deepEqual(goalFor(row('four_by_four_grade', 'V5', 3), 70, 'metric'), { action: 'Finish a V3 4x4', result: 'to get V5 strength' })
  assert.deepEqual(goalFor(row('repeaters_reps', 'V5', 6), 70, 'metric'), { action: 'Hit 6 reps', result: 'to get V5 strength' })
})

test('goalFor: top band, missing row and stored rows without next_grade', () => {
  assert.deepEqual(goalFor(row('pullups_max', null, null), 70, 'metric'), { action: "You're at the top", result: 'of our benchmarks' })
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
  assert.deepEqual(goalFor({ ...c, next_rung_mm: 20 }, 70, 'metric'), { action: 'Reach 1-2-3-4 on 20 mm rungs', result: 'to get V4 strength' })
  assert.deepEqual(goalFor({ ...c, next_rung_mm: 30, next_feet: 'on' }, 70, 'metric'), { action: 'Reach 1-2-3-4 on 30 mm rungs, feet on', result: 'to get V4 strength' })
  assert.deepEqual(goalFor({ ...c, next_target: '1-5-9 or a controlled double dyno', next_rung_mm: 20, next_feet: 'off', next_grade: 'V11+' }, 70, 'metric'), { action: 'Reach 1-5-9 or a controlled double dyno on 20 mm rungs, feet off', result: 'to get V11+ strength' })
  assert.deepEqual(goalFor(c, 70, 'metric'), { action: 'Reach 1-2-3-4', result: 'to get V4 strength' }) // no rung: no size
  assert.deepEqual(goalFor({ ...c, next_target: 3 }, 70, 'metric'), { action: 'Reach 1-3-5', result: 'to get V4 strength' }) // older number
  assert.deepEqual(goalFor({ ...c, next_target: 42 }, 70, 'metric'), { action: 'Reach 42', result: 'to get V4 strength' }) // out of the ladder: no crash
})

test('v1.70 finger: the added weight names the edge', () => {
  const f = { test: 'finger_1rm_added_kg', value: 1, grade: 'V4', percentile: 50, gap: false, target_for_your_grade: null, next_grade: 'V5', next_target: 1.1 as string | number | null }
  assert.deepEqual(goalFor({ ...f, next_edge_mm: 20 }, 70, 'metric'), { action: 'Hit +7 kg on a 20 mm edge', result: 'to get V5 strength' })
  assert.deepEqual(goalFor({ ...f, next_edge_mm: 20 }, 70, 'imperial'), { action: 'Hit +16 lb on a 20 mm edge', result: 'to get V5 strength' })
  assert.deepEqual(goalFor(f, 70, 'metric'), { action: 'Hit +7 kg', result: 'to get V5 strength' }) // no edge field: today's text
  assert.deepEqual(goalFor({ ...f, next_grade: 'V11+' }, 70, 'metric'), { action: 'Hit +7 kg', result: 'to get V11+ strength' })
})

import { xpFor } from './strengthGoal.ts'

test('xpFor: weighted test fills by added weight, caption has % BW and what is left', () => {
  const s = { test: 'finger_1rm_added_kg', value: 1.2, grade: 'V6', percentile: 50, gap: false, target_for_your_grade: null, next_grade: 'V7', next_target: 1.4 }
  const x = xpFor(s as never, 70, 'imperial', '36% BW')!
  assert.equal(x.from, 'V6')
  assert.equal(x.to, 'V7')
  assert.equal(Math.round(x.fill * 100), 50)
  assert.match(x.caption, /^36% BW · \+\d+ lb to go$/)
})

test('xpFor: reps, campus, top grade and missing data', () => {
  const reps = { test: 'repeaters_reps', value: 3, grade: 'V3', percentile: 50, gap: false, target_for_your_grade: null, next_grade: 'V4', next_target: 5 }
  const r = xpFor(reps as never, null, 'metric')!
  assert.equal(r.caption, '+2 reps to go')
  assert.equal(Math.round(r.fill * 100), 60)
  const campus = { test: 'campus_level', value: 1, grade: 'V3', percentile: 50, gap: false, target_for_your_grade: null, next_grade: 'V4', next_target: '1-2-3-4', next_rung_mm: 20 }
  assert.equal(xpFor(campus as never, null, 'metric')!.caption, '1-2-3-4 on 20 mm to go')
  const top = { test: 'pullups_max', value: 30, grade: 'V10+', percentile: 99, gap: false, target_for_your_grade: null, next_grade: null, next_target: null }
  assert.deepEqual(xpFor(top as never, null, 'metric'), { from: 'V10+', to: null, fill: 1, caption: 'Top grade', top: true })
  assert.equal(xpFor(undefined, null, 'metric'), null)
  assert.equal(xpFor({ ...reps, next_grade: undefined } as never, null, 'metric'), null)
  const below = xpFor({ ...reps, grade: 'below V3', value: 0 } as never, null, 'metric')!
  assert.equal(below.from, 'Below V3')
  assert.equal(below.fill, 0)
})

test('xpFor with grade_floor (v1.73): fill is measured inside the current band', () => {
  const reps = { test: 'pullups_max', value: 8, grade: 'V4', percentile: 50, gap: false, target_for_your_grade: null, next_grade: 'V5', next_target: 12, grade_floor: 6 }
  assert.equal(Math.round(xpFor(reps as never, null, 'metric')!.fill * 100), 33) // (8-6)/(12-6)
  const rm = { test: 'pullup_1rm_added_kg', value: 1.3, grade: 'V6', percentile: 50, gap: false, target_for_your_grade: null, next_grade: 'V7', next_target: 1.5, grade_floor: 1.2 }
  assert.equal(Math.round(xpFor(rm as never, 70, 'metric')!.fill * 100), 33) // (1.3-1.2)/(1.5-1.2)
  const campus = { test: 'campus_level', value: 2, grade: 'V4', percentile: 50, gap: false, target_for_your_grade: null, next_grade: 'V5', next_target: '1-3-5', grade_floor: 2 }
  assert.equal(xpFor(campus as never, null, 'metric')!.fill, 0) // a whole band: a step
  assert.equal(xpFor({ ...reps, grade_floor: 20 } as never, null, 'metric')!.fill, 0) // never below 0
})
