/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { seeAllLabel, sheetShouldClose, tipRows } from './tipsList.ts'

const cues = [
  { title: 'Feet cut', text: 'Keep your feet on.', time: 2.4, issue: 'Feet cut when the move did not need it.', why: 'Feet carry weight.', check: 'Feet stay on.' },
  { title: 'Hips out', text: 'Your hips moved away.', time: 3.1 },
]

test('tipRows: every tip in order from pos 0 (no summary row)', () => {
  const rows = tipRows(cues)
  assert.deepEqual(rows.map((r) => [r.pos, r.title]), [[0, 'Feet cut'], [1, 'Hips out']])
  assert.equal(rows[1].time, 3.1)
  assert.deepEqual(tipRows([]), [])
})

test('tipRows: 4 parts in order What happened, Do this, Why, Check; old cues have none', () => {
  const rows = tipRows(cues)
  assert.deepEqual(rows[0].parts?.map((p) => p.key), ['happened', 'do', 'why', 'check'])
  assert.equal(rows[0].parts?.[0].text, 'At 0:02, feet cut when the move did not need it.')
  assert.equal(rows[1].parts, null)
})

test('seeAllLabel and the close threshold', () => {
  assert.equal(seeAllLabel(1), 'See 1 tip')
  assert.equal(seeAllLabel(4), 'See all 4 tips')
  assert.equal(sheetShouldClose(20), false)
  assert.equal(sheetShouldClose(80), true)
})
