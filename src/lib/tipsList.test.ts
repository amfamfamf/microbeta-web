/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { seeAllLabel, sheetShouldClose, tipRows } from './tipsList.ts'

const cues = [
  { title: 'Feet cut', text: 'Your feet left the wall.', time: 2.4 },
  { title: 'Hips out', text: 'Your hips moved away.', time: 3.1 },
]

test('tipRows: the why reason first (pos 0), then every tip in order', () => {
  const rows = tipRows({ title: 'Feet cut, then hands came off', text: 'Left foot first.', time: 2.2 }, cues)
  assert.deepEqual(rows.map((r) => [r.pos, r.why, r.title]), [
    [0, true, 'Feet cut, then hands came off'],
    [1, false, 'Feet cut'],
    [2, false, 'Hips out'],
  ])
  assert.equal(rows[2].time, 3.1)
})

test('tipRows: no why card → the tips start at pos 0; no tips → empty', () => {
  assert.deepEqual(tipRows(null, cues).map((r) => r.pos), [0, 1])
  assert.deepEqual(tipRows(null, []), [])
})

test('seeAllLabel and the close threshold', () => {
  assert.equal(seeAllLabel(1), 'See 1 tip')
  assert.equal(seeAllLabel(4), 'See all 4 tips')
  assert.equal(sheetShouldClose(20), false)
  assert.equal(sheetShouldClose(80), true)
})
