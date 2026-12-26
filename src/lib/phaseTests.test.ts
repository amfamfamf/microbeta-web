/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ALL_TESTS, PHASE_TESTS, TEST_AREAS, emptyForm, emptySections, finerMixed, finerShown, formFromRow, toRow, scoreBodyOf, type ProfileRow } from './profile.ts'
import { parseStrengthOptions, phaseInfo } from './strengthOptions.ts'
import { phaseCaption, levelCaption, nextPhaseName, goalFor, nextGradeCaption } from './strengthGoal.ts'
import { rankUps, areaGrades } from './rankUp.ts'

const names: string[] = []
for (const p of PHASE_TESTS.target_tap.phases) names[p.value] = p.name
const calfNames: string[] = []
for (const p of PHASE_TESTS.calf_raise.phases) calfNames[p.value] = p.name
const row0 = { height_cm: 175, weight_kg: 70, wingspan_cm: null, max_grade: 'V5', days_per_week: 3, injuries: [] } as const

test('v2.01: seven areas, Foot placement holds Target tapping and Calf raises; no Ankle & calf', () => {
  assert.deepEqual(TEST_AREAS.map((a) => a.area), ['max', 'general', 'power', 'power_endurance', 'tension', 'board', 'foot'])
  assert.equal(TEST_AREAS.some((a) => /ankle/i.test(a.label)), false)
  assert.deepEqual(ALL_TESTS.filter((t) => t.area === 'foot').map((t) => t.key), ['target_tap_left', 'target_tap_right', 'target_tap_hits_pro', 'calf_raise_level', 'calf_raise_reps_1leg', 'calf_raise_added_kg'])
  assert.deepEqual(PHASE_TESTS.target_tap.phases.map((p) => p.name), ['Beginner', 'Intermediate', 'Advanced'])
  assert.deepEqual(PHASE_TESTS.calf_raise.phases.map((p) => p.name), ['2-leg flat', '2-leg step', '1-leg step', '1-leg step weighted'])
  assert.equal(PHASE_TESTS.target_tap.label, 'Target tapping')
})

test('Target tapping saves per-leg phases; the finer number only when every entered leg is Advanced (4)', () => {
  const f = { ...emptyForm('metric'), weight: '70', tests: { ...emptyForm().tests, tapLeft: '4', tapRight: '4', tapHits: '7' } }
  const st = toRow(f, '2026-12-26').row!.strength_tests!
  assert.deepEqual([st.target_tap_left, st.target_tap_right, st.target_tap_hits_pro], [4, 4, 7])
  const mixed = { ...f, tests: { ...f.tests, tapRight: '3' } }
  assert.equal(finerShown(mixed, 'target_tap'), false)
  assert.equal(finerMixed(mixed, 'target_tap'), true)
  assert.equal('target_tap_hits_pro' in toRow(mixed).row!.strength_tests!, false)
  assert.equal(finerShown({ ...f, tests: { ...f.tests, tapRight: '' } }, 'target_tap'), true) // one leg alone
})

test('Calf raises: ONE level 1..4, nothing sent when not tested; extras only at level 4; old per-leg keys never sent', () => {
  const base = { ...emptyForm('metric'), weight: '70', tests: { ...emptyForm().tests, calfLevel: '3', calfReps: '12', calfAdded: '8' } }
  const st = toRow(base, '2026-12-26').row!.strength_tests!
  assert.equal(st.calf_raise_level, 3)
  assert.equal('calf_raise_reps_1leg' in st || 'calf_raise_added_kg' in st, false) // hidden below level 4
  const top = toRow({ ...base, tests: { ...base.tests, calfLevel: '4' } }).row!.strength_tests!
  assert.deepEqual([top.calf_raise_level, top.calf_raise_reps_1leg, top.calf_raise_added_kg], [4, 12, 8])
  assert.equal(toRow({ ...base, tests: { ...base.tests, calfLevel: '', calfReps: '', calfAdded: '' } }).row!.strength_tests, null)
  // A stored row with the old per-leg keys: the form never holds them, the next save drops them.
  const old = { ...row0, strength_tests: { calf_raise_left: 3, calf_raise_right: 2, target_tap_left: 2 } } as unknown as ProfileRow
  const f = formFromRow(old, 'metric')
  assert.equal(f.tests.calfLevel, '')
  const saved = toRow(f, '2026-12-26', old.strength_tests).row!.strength_tests!
  assert.equal('calf_raise_left' in saved || 'calf_raise_right' in saved, false)
  assert.equal(saved.target_tap_left, 2)
})

test('a stored Target tapping 0 or 1 loads as is (BE scores it below V3); foot is never "missing"', () => {
  const f = formFromRow({ ...row0, strength_tests: { target_tap_left: 1, target_tap_right: 0 } } as unknown as ProfileRow, 'metric')
  assert.deepEqual([f.tests.tapLeft, f.tests.tapRight], ['1', '0'])
  assert.equal(emptySections({ ...emptyForm('metric'), grade: 'V5', days: '3', trainDays: [0, 2], height: '175', weight: '70', sex: 'male' }, true).includes('foot' as never), false)
  assert.deepEqual(scoreBodyOf({ ...emptyForm('metric'), tests: { ...emptyForm().tests, tapLeft: '1' } })!.strength_tests, { target_tap_left: 1 })
})

test('captions: Target tapping (both legs, one leg, below Beginner), Calf raises (level and next level); no "next grade" line', () => {
  const tap = { test: 'target_tap', value: 2, grade: 'V3', percentile: 30, gap: true, target_for_your_grade: 3, next_grade: 'V6', next_target: 3, phase: 2, phase_name: 'Beginner', left_phase: 2, right_phase: 3, left_name: 'Beginner', right_name: 'Intermediate' }
  assert.equal(phaseCaption(tap, names), 'Beginner (left) / Intermediate (right), scored: Beginner')
  assert.equal(phaseCaption({ ...tap, right_phase: 2, right_name: 'Beginner' }, names), 'Beginner (both legs)')
  assert.equal(phaseCaption({ ...tap, right_phase: null, right_name: null }, names), 'Beginner (left leg only)')
  assert.equal(phaseCaption({ ...tap, phase: 1, phase_name: 'Below Beginner', left_phase: 1, left_name: 'Below Beginner', right_phase: null, right_name: null }, names), 'Below Beginner (left leg only)')
  assert.equal(nextPhaseName(tap, names), 'Intermediate')
  assert.equal(nextPhaseName({ ...tap, phase: 1 }, names), 'Beginner') // below Beginner goes to Beginner
  assert.equal(nextPhaseName({ ...tap, phase: 4 }, names), null)
  assert.equal(goalFor(tap, 70, 'metric'), null)
  assert.equal(nextGradeCaption(tap, 70, 'metric'), null)
  const calf = { test: 'calf_raise', value: 3, grade: 'V6', percentile: 40, gap: false, target_for_your_grade: null, next_grade: 'V10', level: 3, level_name: '1-leg step' }
  assert.equal(levelCaption(calf, calfNames), 'Level: 1-leg step. Next level: 1-leg step weighted')
  assert.equal(levelCaption({ ...calf, level: 4, level_name: '1-leg step weighted' }, calfNames), 'Level: 1-leg step weighted.')
  assert.equal(goalFor(calf, 70, 'metric'), null)
  assert.equal(phaseCaption(calf, names), null)
})

test('parseStrengthOptions: target_tap phases (values 2-4) and calf_raise levels are read by value; fallback when missing', () => {
  const o = parseStrengthOptions({
    tests: [
      { test: 'target_tap', kind: 'phase', label: 'Target tapping', help: 'H', phases: [2, 3, 4].map((v) => ({ value: v, name: ['', '', 'Beginner', 'Intermediate', 'Advanced'][v], description: 'd' + v })) },
      { test: 'calf_raise', kind: 'level', label: 'Calf raises', help: 'C', steps: ['s'], cue: 'q', levels: [1, 2].map((v) => ({ value: v, name: 'L' + v, description: 'x' })) },
    ],
  })
  assert.deepEqual(phaseInfo('target_tap', o).phases.map((p) => p.value), [2, 3, 4])
  assert.deepEqual(phaseInfo('calf_raise', o).phases.map((p) => p.name), ['L1', 'L2'])
  assert.equal(phaseInfo('calf_raise', null), PHASE_TESTS.calf_raise)
})

test('rank-up safety (v2.01): the old ankle area disappearing is not a drop; foot only adds', () => {
  const prev = areaGrades({ areas: [{ area: 'max', grade: 'V4' }, { area: 'foot', grade: 'below V3' }, { area: 'ankle', grade: 'V5' }] })
  const next = areaGrades({ areas: [{ area: 'max', grade: 'V4' }, { area: 'foot', grade: 'below V3' }] })
  assert.deepEqual(rankUps(prev, next), [])
  assert.deepEqual(rankUps(next, prev), []) // a new key is not a rank-up
  assert.deepEqual(rankUps({ foot: 'below V3' }, { foot: 'V3' }), [{ area: 'foot', from: 'below V3', to: 'V3' }]) // same key, real increase (the user entered data)
})

test('editor layout rule: short numbers two per row, the three boards three per row, the rest full width', async () => {
  const { testLayout, TESTS, BOARD_SHORT } = await import('./profile.ts')
  const by = (l: string) => TESTS.filter((t) => testLayout(t) === l).map((t) => t.field)
  assert.deepEqual(by('half'), ['pullupsMax', 'lockoff', 'legRaise', 'lsit'])
  assert.deepEqual(by('third'), ['moonBoard', 'kilterBoard', 'otherBoard'])
  assert.equal(by('full').includes('pullup1rm' as never) && by('full').includes('fourByFour' as never) && by('full').includes('repeaters' as never) && by('full').includes('hang1rm' as never), true)
  assert.equal(BOARD_SHORT.otherBoard, 'Tension')
})
