/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { orderDays, splitExercise, startBounds, startLabel, sessionDateOf, dayLabel, sessionDate, displaySession, LEGACY_OPEN_LINE, changeDir, changeText, currentWeek, hasBlock, isLighter, blockLength, weekNote, BREAKTHROUGH_NOTE, loadChanges, loadVsPeak, phaseName, weekLoad, weekTypeLoad, typeLegend, legendTypes, SESSION_TYPES, phaseSpans, recoveryGroups, restDays, retestDone, retestRows, testValueText, todayIndex, weekdayOf } from './block.ts'
import type { PlanSession } from './plan.ts'

const block = { weeks: 9, cycle_weeks: 9, started_on: '2026-12-14' } // a Monday, 9-week cycle (v1.63)
const oldBlock = { weeks: 8, started_on: '2026-12-14' } // a plan stored before v1.63

test('currentWeek: 1 + floor(days / 7), clamped; over after week 9', () => {
  assert.deepEqual(currentWeek(block, new Date(2026, 11, 14)), { week: 1, over: false })
  assert.deepEqual(currentWeek(block, new Date(2026, 11, 20)), { week: 1, over: false }) // Sunday of week 1
  assert.deepEqual(currentWeek(block, new Date(2026, 11, 21)), { week: 2, over: false })
  assert.deepEqual(currentWeek(block, new Date(2027, 0, 4)), { week: 4, over: false })
  assert.deepEqual(currentWeek(block, new Date(2027, 1, 7)), { week: 8, over: false }) // 55 days: the last day of week 8
  assert.deepEqual(currentWeek(block, new Date(2027, 1, 8)), { week: 9, over: false }) // 56 days: week 9 (breakthrough)
  assert.deepEqual(currentWeek(block, new Date(2027, 1, 14)), { week: 9, over: false }) // 62 days: the last day of week 9
})
test('currentWeek: a plan stored before v1.63 (no cycle_weeks, weeks 8) keeps 8 weeks', () => {
  assert.equal(blockLength(oldBlock), 8)
  assert.equal(blockLength(block), 9)
  assert.equal(blockLength(undefined), 8)
  assert.deepEqual(currentWeek(oldBlock, new Date(2027, 1, 7)), { week: 8, over: false })
  assert.deepEqual(currentWeek(oldBlock, new Date(2027, 1, 8)), { week: 8, over: true }) // 56 days
})
test('currentWeek: past the last week = over; a date before the start stays at week 1; no block = null', () => {
  assert.deepEqual(currentWeek(block, new Date(2027, 1, 15)), { week: 9, over: true }) // 63 days: the next block
  assert.deepEqual(currentWeek(block, new Date(2027, 1, 22)), { week: 9, over: true })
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
  // v1.63: the label comes from week_type, not from the position
  assert.equal(phaseName({ phase: 'base', week_type: 'train' }), 'Train')
  assert.equal(phaseName({ phase: 'build', week_type: 'train' }), 'Train')
  assert.equal(phaseName({ phase: 'deload', week_type: 'deload' }), 'Deload')
  assert.equal(phaseName({ phase: 'breakthrough', week_type: 'breakthrough' }), 'Breakthrough')
  assert.equal(phaseName({ phase: 'breakthrough' }), 'Breakthrough')
  assert.equal(phaseName({ phase: 'retest' }), 'Retest') // an old plan
  assert.equal(isLighter({ phase: 'retest', week_type: 'deload' }), true) // week 8 retest is a deload
  assert.equal(isLighter({ phase: 'breakthrough', week_type: 'breakthrough' }), false)
  assert.equal(weekNote({ phase: 'breakthrough', week_type: 'breakthrough' }), BREAKTHROUGH_NOTE)
  // v1.92: new plans have no 'base'; weeks 1-3 are build. Old (base) and new (build) plans label and group the same way.
  const nw = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((week) => ({ week, phase: (week === 4 ? 'deload' : week === 8 ? 'retest' : week === 9 ? 'breakthrough' : 'build') as 'build', week_type: (week === 4 || week === 8 ? 'deload' : week === 9 ? 'breakthrough' : 'train') as 'train' }))
  assert.deepEqual(nw.map((w) => phaseName(w)), ['Train', 'Train', 'Train', 'Deload', 'Train', 'Train', 'Train', 'Deload', 'Breakthrough'])
  assert.deepEqual(nw.map((w) => isLighter(w)), [false, false, false, true, false, false, false, true, false])
  assert.equal(phaseName({ phase: 'build' }), 'Build') // v1.92 plan read without week_type
  assert.equal(isLighter({ phase: 'retest', week_type: 'deload' }), true)
  assert.equal(weekNote({ phase: 'deload', week_type: 'deload' }), null)
  assert.equal(weekNote({ phase: 'build', week_type: 'train' }), null)
  // v1.64: `kind` is read first; it wins over week_type; blockLength prefers cycle_length
  assert.equal(phaseName({ phase: 'base', kind: 'train' }), 'Train')
  assert.equal(phaseName({ phase: 'deload', kind: 'breakthrough', week_type: 'deload' }), 'Breakthrough')
  assert.equal(weekNote({ phase: 'retest', kind: 'deload' }), null)
  assert.equal(blockLength({ weeks: 9, cycle_length: 9, cycle_number: 2, started_on: '2026-12-14' }), 9)
  assert.deepEqual(
    phaseSpans([{ week: 8, phase: 'retest' }, { week: 9, phase: 'breakthrough' }]),
    [{ phase: 'retest', from: 8, to: 8 }, { phase: 'breakthrough', from: 9, to: 9 }],
  )
  assert.equal(hasBlock({ weeks: [] }), false)
  assert.equal(hasBlock({}), false)
})

test('sessions: weekday, rest days, today', () => {
  const s = (day: number, kind: PlanSession['kind'], size?: PlanSession['size']): PlanSession => ({ day, kind, title: 't', minutes: 60, blocks: [], note: '', size })
  assert.equal(weekdayOf(s(1, 'climb')), 'Mon')
  assert.equal(weekdayOf(s(7, 'climb')), 'Sun')
  assert.equal(restDays([s(2, 'rest'), s(1, 'climb'), s(4, 'rest')]), 'Tue, Thu')
  assert.equal(todayIndex(new Date(2026, 11, 14)), 0) // Monday
  assert.equal(todayIndex(new Date(2026, 11, 20)), 6) // Sunday
})

test('weekLoad: the backend by_area (v1.57); a v1.56 number gives one neutral bar', () => {
  const w = weekLoad({ load: { total: 100, by_area: { finger: 20, pulling: 10, power: 5, power_endurance: 15, technique: 50 } } })
  assert.equal(w.total, 100)
  assert.deepEqual(w.areas, { finger: 20, pulling: 10, power: 5, endurance: 15, technique: 50 })
  assert.deepEqual(weekLoad({ load: 7 }), { total: 7, areas: null })
})

test('load change vs the previous week; green up to +10%, pink above; week 1 has none', () => {
  assert.deepEqual(loadChanges([{ load: 10 }, { load: 11 }, { load: 6 }, { load: 0 }, { load: 5 }]), [null, 10, -45, -100, null]) // v1.56: computed
  assert.deepEqual(loadChanges([{ load: 9, load_change_pct: null }, { load: 5, load_change_pct: -36.3 }, { load: 8, load_change_pct: 12.6 }]), [null, -36, 13]) // v1.57: the backend's numbers
  assert.equal(changeText(12), '+12%')
  assert.equal(changeText(-45), '−45%')
  assert.equal(changeText(0), '0%')
  assert.equal(changeDir(12), 'up')
  assert.equal(changeDir(0), 'flat')
  assert.equal(changeDir(-30), 'down')
})

test('loadVsPeak: each week against the highest EARLIER week', () => {
  assert.deepEqual(loadVsPeak([{ load: 10 }, { load: 12 }, { load: 6 }, { load: 12 }, { load: 15 }]), [null, 20, -50, 0, 25])
  assert.deepEqual(loadVsPeak([{ load: 0 }, { load: 5 }]), [null, null])
})

test('retest: value text, rows and done', () => {
  assert.equal(testValueText('finger_1rm_added_kg', 20, 'metric'), '+20 kg · 20 mm edge')
  assert.equal(testValueText('finger_1rm_added_kg', -10, 'metric', 30), '−10 kg · 30 mm edge')
  assert.equal(testValueText('campus_level', 3, 'metric', 30), '3 · 30 mm rungs')
  assert.equal(testValueText('finger_1rm_added_kg', 20, 'imperial'), '+44 lb · 20 mm edge')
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

test('a stored open session shows as a normal light session, never "no plan"', () => {
  const open: PlanSession = { day: 7, kind: 'open', title: 'Climb with friends, no plan', minutes: 60, blocks: [], note: '', size: 'medium' }
  const d = displaySession(open)
  assert.equal(d.kind, 'climb')
  assert.equal(d.size, 'light')
  assert.ok(!/friends|no plan/i.test(d.title))
  assert.ok(!/friends|no plan/i.test(LEGACY_OPEN_LINE))
  const climb: PlanSession = { ...open, kind: 'climb', title: 'Flash and volume', size: 'light' }
  assert.equal(displaySession(climb), climb)
})

test('session dates: week start + the first matching weekday; labels "Dec 14, Monday" and "Today, …"', () => {
  const d = (w: number, day: number) => sessionDate('2026-12-14', w, day)
  assert.equal(d(1, 0)!.getDate(), 14) // Monday of week 1
  assert.equal(d(1, 3)!.getDate(), 17) // Thursday
  assert.equal(d(2, 0)!.getDate(), 21)
  assert.equal(sessionDate('nope', 1, 0), null)
  // A block that starts on a Thursday (Dec 17): Monday of week 1 is the next Monday, Thursday is the start day.
  assert.equal(sessionDate('2026-12-17', 1, 3)!.getDate(), 17)
  assert.equal(sessionDate('2026-12-17', 1, 0)!.getDate(), 21)
  const today = new Date(2026, 11, 17)
  assert.equal(dayLabel(d(1, 0), 0, today, 'en-US'), 'Monday, Dec 14')
  assert.equal(dayLabel(d(1, 3), 3, today, 'en-US'), 'Today, Thursday, Dec 17')
  assert.equal(dayLabel(null, 2, today, 'en-US'), 'Wed')
})

test('block start: label (started / starts), bounds, per-session date wins over the computed one', () => {
  const today = new Date(2026, 11, 18)
  assert.equal(startLabel({ weeks: 8, started_on: '2026-12-14', picked_on: '2026-12-16' }, today, 'en-US'), 'Started Dec 16')
  assert.equal(startLabel({ weeks: 8, started_on: '2026-12-14' }, today, 'en-US'), 'Started Dec 14')
  assert.equal(startLabel({ weeks: 8, started_on: '2026-12-21', picked_on: '2026-12-23' }, today, 'en-US'), 'Starts Dec 23')
  assert.equal(startLabel({ weeks: 8, started_on: '2026-12-18' }, today, 'en-US'), 'Started Dec 18') // today counts as started
  assert.equal(startLabel(undefined, today), null)
  assert.deepEqual(startBounds(today), { min: '2026-10-16', max: '2027-01-15' })
  assert.equal(sessionDateOf({ date: '2026-12-16', day: 1 }, '2026-12-14', 1)!.getDate(), 16)
  assert.equal(sessionDateOf({ day: 3 }, '2026-12-14', 1)!.getDate(), 16)
})

test('day order: every day by date, today open; rest days sit in date order', () => {
  const items = [{ day: 7, iso: '2026-12-20' }, { day: 1, iso: '2026-12-14' }, { day: 5, iso: '2026-12-18' }, { day: 2, iso: '2026-12-15' }]
  assert.deepEqual(orderDays(items, true, '2026-12-18'), { order: [1, 2, 5, 7], openDay: 5 })
  assert.deepEqual(orderDays(items, true, '2026-12-16'), { order: [1, 2, 5, 7], openDay: 5 }) // no row today: the next day opens
  assert.deepEqual(orderDays(items, true, '2026-12-25'), { order: [1, 2, 5, 7], openDay: null }) // nothing left
  assert.deepEqual(orderDays(items, false, '2026-12-18'), { order: [1, 2, 5, 7], openDay: null })
})

test('splitExercise: name before the first colon, the rest is the detail', () => {
  assert.deepEqual(splitExercise('Tendon glides: slow fist, 2 x 10, daily'), { name: 'Tendon glides', detail: 'Slow fist, 2 x 10, daily' })
  assert.deepEqual(splitExercise('Rest and ice'), { name: 'Rest and ice', detail: '' })
})

test('weekTypeLoad: null without by_type or with all zeros; else all 7 keys', () => {
  assert.equal(weekTypeLoad({ load: { total: 100, areas: null } as never }), null)
  assert.equal(weekTypeLoad({ load: null } as never), null)
  assert.equal(weekTypeLoad({ load: { total: 0, by_type: { board: 0 } } as never }), null)
  const t = weekTypeLoad({ load: { total: 90, by_type: { board: 60, drills: 30, junk: -5 } } as never })
  assert.deepEqual(t, { projecting: 0, board: 60, hangboard: 0, drills: 30, strength: 0, endurance: 0, other: 0 })
})
test('typeLegend: fixed order, only used types, the web\'s own labels, empty without by_type', () => {
  const w = (by_type: object) => ({ load: { total: 1, by_type } as never })
  assert.deepEqual(typeLegend([{ load: null } as never]), [])
  const l = typeLegend([w({ drills: 5, projecting: 2 }), w({ board: 3 })])
  assert.deepEqual(l.map((x) => x.key), ['projecting', 'drills', 'board'])
  assert.equal(l[2].label, 'Board climbing')
  assert.equal(l[0].label, 'Projecting')
  const all = typeLegend([w({ hangboard: 1, strength: 1, other: 5 })])
  assert.deepEqual(all.map((x) => x.label), ['Strength', 'Hangboard', 'Other']) // the bars keep "Other"
  assert.deepEqual(legendTypes(all).map((x) => x.key), ['strength', 'hangboard']) // the legend does not list it
})

test('recoveryGroups: one group per injury and phase, no recovery = nothing', () => {
  assert.deepEqual(recoveryGroups(undefined), [])
  assert.deepEqual(recoveryGroups([]), [])
  const g = recoveryGroups([
    { title: 'Left ring finger', area: 'finger', side: 'left', phase: 0, phase_name: 'Protect', exercises: ['Tendon glides: 2 x 10', 'Easy squeezes: 2 x 20 s'] },
    { title: 'Left ring finger', area: 'finger', phase: 0, phase_name: 'Protect', exercises: ['Tendon glides: 2 x 10', 'Wrist circles: 1 x 20'] },
    { title: null, area: 'shoulder', side: 'right', phase_name: null, exercises: ['Band pull-aparts: 2 x 15'] },
    { title: 'Empty', area: 'elbow', exercises: [] },
  ])
  assert.deepEqual(g, [
    { heading: 'Left ring finger · Protect', exercises: ['Tendon glides: 2 x 10', 'Easy squeezes: 2 x 20 s', 'Wrist circles: 1 x 20'] },
    { heading: 'Right shoulder', exercises: ['Band pull-aparts: 2 x 15'] },
  ])
})

test('SESSION_TYPES: the ramp order is fixed (by effort-minutes): c1..c6, then other', () => {
  assert.deepEqual(SESSION_TYPES.map((t) => t.key), ['projecting', 'endurance', 'drills', 'strength', 'hangboard', 'board', 'other'])
  const l = typeLegend([{ load: { total: 1, by_type: { board: 1, projecting: 1, drills: 1 } } as never }])
  assert.deepEqual(l.map((x) => x.key), ['projecting', 'drills', 'board'])
})
