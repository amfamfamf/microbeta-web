/// <reference types="node" />
// Run: npm test (node --test, native TypeScript).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { evidenceLine, fallReason, kindLabel, kindName } from './fall.ts'
import type { Fall } from './types'

const fall = (over: Partial<Fall> = {}): Fall =>
  ({ time: 10, kind: 'foot_cut_then_off', kind_confidence: 0.8, evidence: [], ...over }) as Fall

test('foot cut reads "Feet slipped" on slab only', () => {
  const f = fall()
  assert.equal(kindLabel(f, 'slab'), 'Feet slipped, then hands came off')
  for (const w of ['vertical', 'overhang', 'roof', 'unknown', undefined] as const)
    assert.equal(kindLabel(f, w), 'Feet cut, then hands came off')
  assert.equal(fallReason(f, 'slab').label, 'Feet slipped, then hands came off')
  assert.equal(fallReason(f).label, 'Feet cut, then hands came off')
  assert.equal(kindName('foot_cut_then_off', 'slab'), 'Feet slipped, then hands came off')
})

test('slab leaves other kinds alone', () => {
  assert.equal(kindLabel(fall({ kind: 'hand_off' }), 'slab'), 'Hand came off')
  assert.equal(kindName('swing_off', 'slab'), 'Swung off')
  assert.equal(fallReason(fall({ kind_confidence: 0.2 }), 'slab').label, 'Reason unclear')
})

test('feet_slide evidence: words, no raw kind, no numbers', () => {
  const f = fall({
    evidence: [
      { kind: 'feet_slide', frame: 270, time: 9.0, extra: { foot_drop: 0.12 } },
      { kind: 'hand_off', frame: 300, time: 10.0, limb: 'l_hand' },
    ],
  })
  assert.equal(evidenceLine(f), 'Your feet slid down at 0:09, then your left hand came off at 0:10.')
  assert.equal(evidenceLine(f, 3, false), 'Your feet slid down, then your left hand came off.')
  assert.equal(evidenceLine(f, 3, false, 'slab'), 'Your feet slipped, then your left hand came off.')
  assert.equal(evidenceLine(f, 3, false, 'overhang'), 'Your feet slid down, then your left hand came off.')
  const line = evidenceLine(f) ?? ''
  assert.ok(!line.includes('feet_slide') && !line.includes('0.12'))
})

test('feet_slide with a limb names the foot', () => {
  const f = fall({ evidence: [{ kind: 'feet_slide', frame: 270, time: 9.0, limb: 'r_foot' }] })
  assert.equal(evidenceLine(f, 3, false), 'Your right foot slid down.')
})
