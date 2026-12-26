/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ALL_TESTS, PHASE_TESTS, emptyForm, finerMixed, finerShown, emptySections, formFromRow, toRow, scoreBodyOf, type ProfileRow } from './profile.ts'
import { parseStrengthOptions, phaseInfo } from './strengthOptions.ts'
import { phaseCaption, nextPhaseName, goalFor, nextGradeCaption } from './strengthGoal.ts'
import { rankUps, areaGrades } from './rankUp.ts'

const names = PHASE_TESTS.target_tap.phases.map((p) => p.name)

test('v1.99 phase tests: per-leg keys save as whole phases 0..4, one leg alone is fine, finer numbers go out', () => {
  const f = { ...emptyForm('metric'), weight: '70', tests: { ...emptyForm().tests, tapLeft: '4', tapRight: '4', tapHits: '7', calfLeft: '4', calfReps: '12', calfAdded: '8' } }
  const { row, errors } = toRow(f, '2026-12-25')
  assert.deepEqual(errors, {})
  assert.deepEqual(row!.strength_tests, { target_tap_left: 4, target_tap_right: 4, target_tap_hits_pro: 7, calf_raise_left: 4, calf_raise_reps_1leg: 12, calf_raise_added_kg: 8, tested_at: '2026-12-25' })
  assert.deepEqual(Object.keys(scoreBodyOf(f)!.strength_tests).sort(), ['calf_raise_added_kg', 'calf_raise_left', 'calf_raise_reps_1leg', 'target_tap_hits_pro', 'target_tap_left', 'target_tap_right'])
})

test('v1.99 phase tests: a saved row reads back into the pickers; foot and ankle are never "missing"', () => {
  const row = { height_cm: 175, weight_kg: 70, wingspan_cm: null, max_grade: 'V5', days_per_week: 3, injuries: [], strength_tests: { target_tap_left: 3, calf_raise_right: 1 } } as ProfileRow
  const f = formFromRow(row, 'metric')
  assert.deepEqual([f.tests.tapLeft, f.tests.tapRight, f.tests.calfRight, f.tests.calfLeft], ['3', '', '1', ''])
  const full = { ...emptyForm('metric'), grade: 'V5', days: '3', trainDays: [0, 2], height: '175', weight: '70', sex: 'male' as const }
  assert.equal(emptySections(full, true).includes('foot' as never), false)
  assert.equal(emptySections(full, true).includes('ankle' as never), false)
})

test('v1.99 finer numbers: sent only while a leg is on Pro; typed values stay in the form when it is not', () => {
  const base = { ...emptyForm('metric'), weight: '70', tests: { ...emptyForm().tests, tapLeft: '4', tapHits: '7', calfLeft: '3', calfReps: '12', calfAdded: '5' } }
  assert.equal(finerShown(base, 'target_tap'), true)
  assert.equal(finerShown(base, 'calf_raise'), false)
  const st = toRow(base).row!.strength_tests!
  assert.equal(st.target_tap_hits_pro, 7)
  assert.equal('calf_raise_reps_1leg' in st || 'calf_raise_added_kg' in st, false) // hidden: not sent
  assert.equal(base.tests.calfReps, '12') // the form still holds it
  const noPro = toRow({ ...base, tests: { ...base.tests, tapLeft: '3' } }).row!.strength_tests!
  assert.equal('target_tap_hits_pro' in noPro, false)
  // v2.00: only when the WEAKER entered leg is Pro: every entered leg on Pro (one leg alone counts).
  assert.equal(finerShown({ ...base, tests: { ...base.tests, calfRight: '4', calfLeft: '4' } }, 'calf_raise'), true)
  assert.equal(finerShown({ ...base, tests: { ...base.tests, calfLeft: '4', calfRight: '3' } }, 'calf_raise'), false) // Pro + Advanced: hidden
  assert.equal(finerMixed({ ...base, tests: { ...base.tests, calfLeft: '4', calfRight: '3' } }, 'calf_raise'), true)
  assert.equal(finerShown({ ...base, tests: { ...base.tests, calfLeft: '', calfRight: '4' } }, 'calf_raise'), true) // one leg alone
  assert.equal(finerMixed(base, 'target_tap'), false)
  assert.equal('target_tap_hits_pro' in toRow({ ...base, tests: { ...base.tests, tapLeft: '4', tapRight: '3' } }).row!.strength_tests!, false)
})

test('a stored phase 0 (Elderly) still reads back; the caption words it "Beginner or below"', () => {
  const row = { height_cm: 175, weight_kg: 70, wingspan_cm: null, max_grade: 'V5', days_per_week: 3, injuries: [], strength_tests: { target_tap_left: 0 } } as ProfileRow
  assert.equal(formFromRow(row, 'metric').tests.tapLeft, '0')
  assert.equal(phaseCaption({ test: 'target_tap', value: 0, grade: 'below V3', percentile: null, gap: true, target_for_your_grade: null, next_grade: 'V3', phase: 0, phase_name: 'Elderly', left_phase: 0, left_name: 'Elderly', right_phase: null, right_name: null }, names), 'Beginner or below (left leg only)')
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

test('editor layout rule: short numbers two per row, the three boards three per row, the rest full width', async () => {
  const { testLayout, TESTS, BOARD_SHORT } = await import('./profile.ts')
  const by = (l: string) => TESTS.filter((t) => testLayout(t) === l).map((t) => t.field)
  assert.deepEqual(by('half'), ['pullupsMax', 'lockoff', 'legRaise', 'lsit'])
  assert.deepEqual(by('third'), ['moonBoard', 'kilterBoard', 'otherBoard'])
  assert.equal(by('full').includes('pullup1rm' as never) && by('full').includes('fourByFour' as never) && by('full').includes('repeaters' as never) && by('full').includes('hang1rm' as never), true)
  assert.equal(BOARD_SHORT.otherBoard, 'Tension')
})

test('v2.00 phases: four items with values 1-4 (no Elderly) are read as they are', () => {
  const o = parseStrengthOptions({ tests: [{ test: 'target_tap', kind: 'phase', label: 'Target tapping', help: 'H', phases: [1, 2, 3, 4].map((v) => ({ value: v, name: ['', 'Beginner', 'Intermediate', 'Advanced', 'Pro'][v], description: 'd' + v })) }] })
  const info = phaseInfo('target_tap', o)
  assert.deepEqual(info.phases.map((p) => p.value), [1, 2, 3, 4])
  const byValue: string[] = []
  for (const p of info.phases) byValue[p.value] = p.name
  assert.equal(nextPhaseName({ test: 'target_tap', value: 2, grade: 'V3', percentile: null, gap: false, target_for_your_grade: null, phase: 2 }, byValue), 'Advanced')
  assert.equal(nextPhaseName({ test: 'target_tap', value: 4, grade: 'V10', percentile: null, gap: false, target_for_your_grade: null, phase: 4 }, byValue), null)
})
