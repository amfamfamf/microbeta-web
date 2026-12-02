/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { blockText, gapText, planError, restDaysLabel, ruleNotes, sessionLength, strengthChip, trainingDays, type PlanSession } from './plan.ts'

test('plan words', () => {
  assert.equal(gapText({ test: 'pullups_max', value: 6, target: 10, grade: 'V4' }), 'Pull-ups in a row: 6 (target 10 for V4)')
  assert.equal(gapText({ test: 'hang_20mm_10s_kg', value: 5, target: 15, grade: 'V6' }), 'Hang, 20 mm, 10 s: 5 kg added (target 15 kg added for V6)')
  assert.equal(blockText({ exercise_id: 'x', name: 'X', sets: 4, reps: '3 a side', rest_s: 120 }), '4 × 3 a side · rest 2 min')
  assert.equal(blockText({ exercise_id: 'x', name: 'X', sets: 3, reps: '8', rest_s: 45 }), '3 × 8 · rest 45 s')
  assert.equal(blockText({ exercise_id: 'x', name: 'X', sets: 1, reps: '20 min', rest_s: 0 }), '1 × 20 min')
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
  assert.equal(strengthChip({ test: 'finger_1rm_added_kg', value: 1.1, grade: 'V5', percentile: 40, gap: true, target_for_your_grade: 1.25 }).target, 'Target for your grade: 1.25 × bodyweight')
  assert.equal(strengthChip({ test: 'pullups_max', value: 6, grade: 'V4', percentile: 55, gap: true, target_for_your_grade: 10 }).target, 'Target for your grade: 10 in a row')
})
