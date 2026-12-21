import test from 'node:test'
import assert from 'node:assert/strict'
import { qrOrigin } from './qrCard.ts'

test('qrOrigin: the button centre in the card coordinates', () => {
  // A right-aligned header button 120 x 36 at the wrapper right edge; the card (208 wide) sits 8 px below it, right edges aligned.
  const o = qrOrigin({ left: 0, top: 0, width: 120, height: 36 }, { left: -88, top: 44 })
  assert.deepEqual(o, { x: 148, y: -26 }) // right part of the card, above its top edge: the card grows out of the button
  // A centred button: the origin is the middle of the card's top.
  assert.deepEqual(qrOrigin({ left: 44, top: 0, width: 120, height: 44 }, { left: 0, top: 52 }), { x: 104, y: -30 })
})
