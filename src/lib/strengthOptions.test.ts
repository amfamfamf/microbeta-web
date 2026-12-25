/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseStrengthOptions, withOptions } from './strengthOptions.ts'
import { ALL_TESTS, emptyForm, toRow, AREA_PHRASE } from './profile.ts'
import { goalFor, nextGradeCaption } from './strengthGoal.ts'

test('parseStrengthOptions: areas in backend order; broken entries skipped; nothing usable gives null', () => {
  const o = parseStrengthOptions({ areas: [{ area: 'board', order: 6 }, { area: 'max', order: 1 }], tests: [{ test: 'lockoff_90_s', label: '90° lock-off hold', help: 'Hold it.', area: 'general' }, { test: '', label: 'x' }, null] })
  assert.deepEqual(o?.areaOrder, ['max', 'board'])
  assert.equal(o?.tests.size, 1)
  assert.equal(parseStrengthOptions(null), null)
  assert.equal(parseStrengthOptions({ tests: [] }), null)
  assert.equal(parseStrengthOptions({ tests: 'nope' }), null)
})

test('withOptions: only label and help come from the backend; keys and limits stay; no options = built-in', () => {
  const o = parseStrengthOptions({ tests: [{ test: 'lockoff_90_s', label: 'Lock-off, 90°', help: 'New help.', area: 'general' }] })
  const out = withOptions(ALL_TESTS, o)
  const t = out.find((x) => x.key === 'lockoff_90_s')!
  assert.equal(t.label, 'Lock-off, 90°')
  assert.equal(t.how, 'New help.')
  assert.equal(t.hi, 120)
  assert.equal(withOptions(ALL_TESTS, null), ALL_TESTS)
})

test('v1.97 new tests are sent under their keys; L-sit keeps one decimal; labels for the limiter words', () => {
  const f = { ...emptyForm('metric'), weight: '70', tests: { ...emptyForm().tests, lockoff: '12', openHand: '15', legRaise: '8', lsit: '14.26', moonBoard: '5' } }
  const { row, errors } = toRow(f, '2026-12-25')
  assert.deepEqual(errors, {})
  assert.deepEqual(row!.strength_tests, { lockoff_90_s: 12, finger_open_hand_added_kg: 15, hanging_leg_raise_reps: 8, lsit_s: 14.3, moon_board_v: 5, tested_at: '2026-12-25' })
  assert.equal(AREA_PHRASE.board, 'board strength')
  assert.equal(AREA_PHRASE.tension, 'core tension')
})

test('goals and captions for the new tests', () => {
  const row = (test: string, next_target: number) => ({ test, value: 1, grade: 'V4', next_grade: 'V5', next_target }) as never
  assert.equal(goalFor(row('lockoff_90_s', 12), 70, 'metric')?.action, 'Hold 12 s')
  assert.equal(nextGradeCaption(row('lsit_s', 20), 70, 'metric'), 'Next grade: 20 s')
  assert.equal(goalFor(row('hanging_leg_raise_reps', 8), 70, 'metric')?.action, 'Hit 8 reps')
  assert.equal(goalFor(row('finger_open_hand_added_kg', 1.1), 70, 'metric')?.action.startsWith('Hit +'), true)
})
