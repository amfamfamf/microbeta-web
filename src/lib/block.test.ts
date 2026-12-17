/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { areaOfExercise, changeIsHigh, changeText, currentWeek, hasBlock, isLighter, loadChanges, phaseName, weekLoad, weekStartLabel, phaseSpans, restDays, retestDone, retestRows, sizeLabel, testValueText, todayIndex, weekdayOf } from './block.ts'
import type { PlanSession } from './plan.ts'

const block = { weeks: 8, started_on: '2026-12-14' } // a Monday

test('currentWeek: 1 + floor(days / 7), clamped; over after week 8', () => {
  assert.deepEqual(currentWeek(block, new Date(2026, 11, 14)), { week: 1, over: false })
  assert.deepEqual(currentWeek(block, new Date(2026, 11, 20)), { week: 1, over: false }) // Sunday of week 1
  assert.deepEqual(currentWeek(block, new Date(2026, 11, 21)), { week: 2, over: false })
  assert.deepEqual(currentWeek(block, new Date(2027, 0, 4)), { week: 4, over: false })
  assert.deepEqual(currentWeek(block, new Date(2027, 1, 7)), { week: 8, over: false }) // 55 days: the last day of week 8
})
test('currentWeek: week 9 or later = over; a date before the start stays at week 1; no block = null', () => {
  assert.deepEqual(currentWeek(block, new Date(2027, 1, 8)), { week: 8, over: true }) // 56 days: week 9
  assert.deepEqual(currentWeek(block, new Date(2027, 1, 15)), { week: 8, over: true })
  assert.deepEqual(currentWeek(block, new Date(2026, 11, 1)), { week: 1, over: false })
  assert.equal(currentWeek(undefined, new Date()), null)
  assert.equal(currentWeek({ weeks: 8, started_on: 'nope' }, new Date()), null)
})

test('phases: spans, names and the lighter weeks', () => {
  const weeks = [1, 2, 3, 4, 5, 6, 7, 8].map((week) => ({ week, phase: (week <= 3 ? 'base' : week === 4 ? 'deload' : week <= 7 ? 'build' : 'retest') as 'base' }))
  assert.deepEqual(phaseSpans(weeks), [
    { phase: 'base', from: 1, to: 3 },
    { phase: 'deload', from: 4, to: 4 },
    { phase: 'build', from: 5, to: 7 },
    { phase: 'retest', from: 8, to: 8 },
  ])
  assert.equal(phaseName({ phase: 'build' }), 'Build')
  assert.equal(isLighter({ phase: 'deload' }), true)
  assert.equal(isLighter({ phase: 'retest' }), true)
  assert.equal(isLighter({ phase: 'base' }), false)
  assert.equal(hasBlock({ weeks: [] }), false)
  assert.equal(hasBlock({}), false)
})

test('sessions: size label, weekday, rest days, today', () => {
  const s = (day: number, kind: PlanSession['kind'], size?: PlanSession['size']): PlanSession => ({ day, kind, title: 't', minutes: 60, blocks: [], note: '', size })
  assert.equal(sizeLabel(s(1, 'climb', 'big')), 'Big session')
  assert.equal(sizeLabel(s(1, 'rest', null)), null)
  assert.equal(sizeLabel(s(1, 'climb')), null)
  assert.equal(weekdayOf(s(1, 'climb')), 'Mon')
  assert.equal(weekdayOf(s(7, 'climb')), 'Sun')
  assert.equal(restDays([s(2, 'rest'), s(1, 'climb'), s(4, 'rest')]), 'Tue, Thu')
  assert.equal(todayIndex(new Date(2026, 11, 14)), 0) // Monday
  assert.equal(todayIndex(new Date(2026, 11, 20)), 6) // Sunday
})

const ses = (day: number, kind: PlanSession['kind'], size: PlanSession['size'], ids: [string, number][]): PlanSession => ({
  day, kind, size, title: 't', minutes: 60, note: '',
  blocks: ids.map(([exercise_id, sets]) => ({ exercise_id, name: exercise_id, sets, reps: '5', rest_s: 60 })),
})

test('areas: exercise ids map to an area; unknown = technique + core', () => {
  assert.equal(areaOfExercise('hangboard'), 'finger')
  assert.equal(areaOfExercise('weighted_pullups'), 'pulling')
  assert.equal(areaOfExercise('limit_moves'), 'power')
  assert.equal(areaOfExercise('six_in_six'), 'endurance')
  assert.equal(areaOfExercise('warmup'), 'technique')
  assert.equal(areaOfExercise('whatever'), 'technique')
})

test('weekLoad: size points x volume, split by sets across areas; the open session is technique', () => {
  const w = weekLoad({
    volume: 0.5,
    sessions: [
      ses(1, 'climb', 'big', [['hangboard', 3], ['warmup', 1]]), // 3 x 0.5 = 1.5: finger 1.125, technique 0.375
      ses(2, 'rest', null, []),
      ses(3, 'open', 'medium', []), // 2 x 0.5 = 1: technique
    ],
  })
  assert.equal(w.total, 2.5)
  assert.equal(w.areas.finger, 1.125)
  assert.equal(w.areas.technique, 1.375)
  const sum = Object.values(w.areas).reduce((a, b) => a + b, 0)
  assert.ok(Math.abs(sum - w.total) < 1e-9)
})

test('load change vs the previous week; green up to +10%, pink above; week 1 has none', () => {
  assert.deepEqual(loadChanges([{ total: 10 }, { total: 11 }, { total: 6 }, { total: 0 }, { total: 5 }]), [null, 10, -45, -100, null])
  assert.equal(changeText(12), '+12%')
  assert.equal(changeText(-45), '−45%')
  assert.equal(changeText(0), '0%')
  assert.equal(changeIsHigh(10), false)
  assert.equal(changeIsHigh(11), true)
  assert.equal(changeIsHigh(-30), false)
})

test('weekStartLabel: the Monday of each week, from block.started_on', () => {
  assert.equal(weekStartLabel('2026-12-14', 1, 'en-US'), 'Dec 14')
  assert.equal(weekStartLabel('2026-12-14', 3, 'en-US'), 'Dec 28')
  assert.equal(weekStartLabel('2026-12-14', 4, 'en-US'), 'Jan 4')
  assert.equal(weekStartLabel(undefined, 1), null)
  assert.equal(weekStartLabel('nope', 1), null)
})

test('retest: value text, rows and done', () => {
  assert.equal(testValueText('finger_1rm_added_kg', 20, 'metric'), '+20 kg')
  assert.equal(testValueText('finger_1rm_added_kg', 20, 'imperial'), '+44 lb')
  assert.equal(testValueText('pullups_max', 12, 'metric'), '12')
  assert.equal(testValueText('pullups_max', null, 'metric'), 'Not tested')
  const rows = retestRows(['finger_1rm_added_kg', 'pullups_max'], { finger_1rm_added_kg: 20, pullups_max: 8 }, { finger_1rm_added_kg: 25 })
  assert.deepEqual(rows, [
    { key: 'finger_1rm_added_kg', before: 20, after: 25, delta: 5 },
    { key: 'pullups_max', before: 8, after: null, delta: null },
  ])
  assert.equal(retestDone({ tested_at: '2026-12-14' }, { tested_at: '2027-02-08' }), true)
  assert.equal(retestDone({ tested_at: '2026-12-14' }, { tested_at: '2026-12-14' }), false)
  assert.equal(retestDone(null, null), false)
})
