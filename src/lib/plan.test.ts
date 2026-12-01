/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { blockText, gapText, planError, sessionLength } from './plan.ts'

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
