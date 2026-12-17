/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyFelt, applyStatus, currentWeek, hasBlock, isLighter, latestLogs, loadScale, phaseName, phaseSpans, restDays, retestDone, retestRows, sizeLabel, testValueText, todayIndex, weekdayOf } from './block.ts'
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

test('log: newest wins; done keeps the feeling, skipped drops it', () => {
  const m = latestLogs([
    { week: 1, session_index: 0, status: 'done', felt: 'ok', logged_at: '2026-12-15T10:00:00Z' },
    { week: 1, session_index: 0, status: 'skipped', felt: null, logged_at: '2026-12-16T10:00:00Z' },
    { week: 2, session_index: 3, status: 'done', felt: 'hard', logged_at: '2026-12-22T10:00:00Z' },
  ])
  assert.equal(m.get('1:0')?.status, 'skipped')
  assert.equal(m.get('2:3')?.felt, 'hard')
  const done = applyStatus(undefined, 1, 2, 'done')
  assert.deepEqual(done, { week: 1, session_index: 2, status: 'done', felt: null })
  assert.equal(applyFelt(done, 'easy').felt, 'easy')
  assert.equal(applyStatus(applyFelt(done, 'easy'), 1, 2, 'skipped').felt, null)
  assert.equal(applyStatus(applyFelt(done, 'easy'), 1, 2, 'done').felt, 'easy')
})

test('loadScale: planned and done share one scale', () => {
  const r = loadScale([
    { week: 1, planned: 4, done: 1, skipped: 0, load: 2, spike: false },
    { week: 2, planned: 8, done: 2, skipped: 0, load: 8, spike: true },
  ])
  assert.deepEqual(r.map((x) => [x.planned, x.load, x.spike]), [[0.5, 0.25, false], [1, 1, true]])
  assert.deepEqual(loadScale([]), [])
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
