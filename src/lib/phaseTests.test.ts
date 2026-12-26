/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ALL_TESTS, PHASE_TESTS, emptyForm, emptySections, formFromRow, toRow, scoreBodyOf, type ProfileRow } from './profile.ts'
import { parseStrengthOptions, phaseInfo } from './strengthOptions.ts'
import { phaseCaption, nextPhaseName, goalFor, nextGradeCaption } from './strengthGoal.ts'
import { rankUps, areaGrades } from './rankUp.ts'

const names = PHASE_TESTS.target_tap.phases.map((p) => p.name)

test('v1.99 phase tests: per-leg keys save as whole phases 0..4, one leg alone is fine, finer numbers go out', () => {
  const f = { ...emptyForm('metric'), weight: '70', tests: { ...emptyForm().tests, tapLeft: '2', tapRight: '9', tapHits: '7', calfLeft: '4', calfReps: '12', calfAdded: '8' } }
  const { row, errors } = toRow(f, '2026-12-25')
  assert.deepEqual(errors, {})
  assert.deepEqual(row!.strength_tests, { target_tap_left: 2, target_tap_right: 4, target_tap_hits_pro: 7, calf_raise_left: 4, calf_raise_reps_1leg: 12, calf_raise_added_kg: 8, tested_at: '2026-12-25' })
  assert.deepEqual(Object.keys(scoreBodyOf(f)!.strength_tests).sort(), ['calf_raise_added_kg', 'calf_raise_left', 'calf_raise_reps_1leg', 'target_tap_hits_pro', 'target_tap_left', 'target_tap_right'])
})

test('v1.99 phase tests: a saved row reads back into the pickers; foot and ankle are never "missing"', () => {
  const row = { height_cm: 175, weight_kg: 70, wingspan_cm: null, max_grade: 'V5', days_per_week: 3, injuries: [], strength_tests: { target_tap_left: 3, calf_raise_right: 1, finger_open_hand_edge_mm: 30 } } as ProfileRow
  const f = formFromRow(row, 'metric')
  assert.deepEqual([f.tests.tapLeft, f.tests.tapRight, f.tests.calfRight, f.openHandEdge], ['3', '', '1', 30])
  const full = { ...emptyForm('metric'), grade: 'V5', days: '3', trainDays: [0, 2], height: '175', weight: '70', sex: 'male' as const }
  assert.equal(emptySections(full, true).includes('foot' as never), false)
  assert.equal(emptySections(full, true).includes('ankle' as never), false)
})

test('v1.99 open-hand edge: sent only when not 20 and only with the open-hand value', () => {
  const base = { ...emptyForm('metric'), weight: '70', openHandEdge: 30, tests: { ...emptyForm().tests, openHand: '10' } }
  assert.equal(toRow(base).row!.strength_tests!.finger_open_hand_edge_mm, 30)
  assert.equal('finger_open_hand_edge_mm' in toRow({ ...base, openHandEdge: 20 }).row!.strength_tests!, false)
  assert.equal(toRow({ ...base, tests: { ...base.tests, openHand: '' }, openHandEdge: 30 }).row!.strength_tests, null)
})

test('v1.99 phase tests are in the foot and ankle areas, with optional finer numbers', () => {
  assert.deepEqual(ALL_TESTS.filter((t) => t.area === 'foot').map((t) => t.key), ['target_tap_left', 'target_tap_right', 'target_tap_hits_pro'])
  assert.deepEqual(ALL_TESTS.filter((t) => t.area === 'ankle').map((t) => t.key), ['calf_raise_left', 'calf_raise_right', 'calf_raise_reps_1leg', 'calf_raise_added_kg'])
  assert.equal(PHASE_TESTS.target_tap.phases.length, 5)
})

test('phaseCaption: both legs, one leg, equal legs; no next-grade line for a phase row', () => {
  const row = { test: 'target_tap', value: 2, grade: 'V3', percentile: 30, gap: true, target_for_your_grade: 3, next_grade: 'V6', next_target: 3, phase: 2, phase_name: 'Intermediate', left_phase: 2, right_phase: 3, left_name: 'Intermediate', right_name: 'Advanced', weaker_leg: 'left' as const }
  assert.equal(phaseCaption(row, names), 'Intermediate (left) / Advanced (right), scored: Intermediate')
  assert.equal(phaseCaption({ ...row, right_phase: 2, right_name: 'Intermediate' }, names), 'Intermediate (both legs)')
  assert.equal(phaseCaption({ ...row, right_phase: null, right_name: null }, names), 'Intermediate (left leg only)')
  assert.equal(nextPhaseName(row, names), 'Advanced')
  assert.equal(nextPhaseName({ ...row, phase: 4 }, names), null)
  assert.equal(goalFor(row, 70, 'metric'), null)
  assert.equal(nextGradeCaption(row, 70, 'metric'), null)
  assert.equal(phaseCaption(undefined, names), null)
})

test('parseStrengthOptions reads the phase tests (phases, steps, cue); phaseInfo falls back to the built-in copy', () => {
  const o = parseStrengthOptions({
    areas: [],
    tests: [{ test: 'calf_raise', kind: 'phase', label: 'Calf raises', help: 'H', area: 'ankle', steps: ['one', 'two'], cue: 'C', phases: [{ value: 0, name: 'Elderly', description: 'd0' }, { value: 4, name: 'Pro', description: 'd4' }, { value: 'x', name: '' }] }],
  })
  const info = phaseInfo('calf_raise', o)
  assert.deepEqual(info.steps, ['one', 'two'])
  assert.deepEqual(info.phases.map((p) => p.name), ['Elderly', 'Pro'])
  assert.equal(phaseInfo('target_tap', o), PHASE_TESTS.target_tap) // not in the answer: built-in
  assert.equal(phaseInfo('calf_raise', null), PHASE_TESTS.calf_raise)
})

test('rank-up safety (v1.99): the new foot and ankle keys only add; an unrated area is not zero', () => {
  const prev = areaGrades({ areas: [{ area: 'max', grade: 'V4' }, { area: 'board', grade: 'V5' }] })
  const next = areaGrades({ areas: [{ area: 'max', grade: 'V4' }, { area: 'board', grade: 'V5' }, { area: 'foot', grade: 'V6' }, { area: 'ankle', grade: 'V3' }] })
  assert.deepEqual(rankUps(prev, next), [])
  assert.deepEqual(rankUps(next, prev), []) // a missing key is not a drop
})
