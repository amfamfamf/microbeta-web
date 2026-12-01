/// <reference types="node" />
// Run: npm test (node --test, native TypeScript).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { evidenceLine, fallReason, kindLabel, kindName } from './fall.ts'
import type { FallKind } from './types'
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
  assert.equal(fallReason(fall({ kind_confidence: 0.2 }), 'slab').label, 'Probably feet slipped, then hands came off')
  assert.equal(fallReason(fall({ kind: 'unclear', kind_confidence: 0.2 }), 'slab').label, 'Reason unclear')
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

test('v1.28: "Probably …" under 0.6, firm at 0.6 and above, old results unchanged', () => {
  const at = (kind_confidence: number | undefined) => fallReason(fall({ kind: 'swing_off', kind_confidence }))
  assert.deepEqual([at(0.07).label, at(0.07).hedged, at(0.07).shown], ['Probably swung off', true, true])
  assert.equal(at(0.55).label, 'Probably swung off')
  assert.deepEqual([at(0.6).label, at(0.6).hedged], ['Swung off', false])
  assert.deepEqual([at(0.8).label, at(0.8).hedged], ['Swung off', false])
  assert.deepEqual([at(undefined).label, at(undefined).hedged, at(undefined).v18], ['Swung off', false, false])
  const unclear = fallReason(fall({ kind: 'unclear', kind_confidence: 0.07 }))
  assert.deepEqual([unclear.label, unclear.shown, unclear.hedged], ['Reason unclear', false, false])
})

test('v1.28: every kind reads well after "Probably", on every wall', () => {
  const want: Record<Exclude<FallKind, 'unclear'>, string> = {
    hand_off: 'Probably hand came off',
    foot_cut_then_off: 'Probably feet cut, then hands came off',
    swing_off: 'Probably swung off',
    barn_door: 'Probably barn-doored',
    short_reach: 'Probably came up short on the reach',
    dyno: 'Probably missed the dyno',
  }
  for (const w of ['slab', 'vertical', 'overhang', 'roof', 'unknown', undefined] as const)
    for (const [k, label] of Object.entries(want) as [FallKind, string][]) {
      const expected = w === 'slab' && k === 'foot_cut_then_off' ? 'Probably feet slipped, then hands came off' : label
      assert.equal(fallReason(fall({ kind: k, kind_confidence: 0.3 }), w).label, expected)
    }
})

test('v1.28: a hedged dyno has no sub-cause; a 0.5–0.6 dyno keeps its cause', () => {
  assert.equal(fallReason(fall({ kind: 'dyno', kind_confidence: 0.2 })).label, 'Probably missed the dyno')
  const firmish = fall({ kind: 'dyno', kind_confidence: 0.55, dyno: { cause: 'short' } as Fall['dyno'] })
  assert.equal(fallReason(firmish).label, 'Probably missed the dyno: came up short')
  const unclearCause = fall({ kind: 'dyno', kind_confidence: 0.55, dyno: { cause: 'unclear' } as Fall['dyno'] })
  assert.equal(fallReason(unclearCause).label, 'Probably missed the dyno')
})
