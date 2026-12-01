/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isBlankFrame, thumbTry } from './thumbFrame.ts'

const fill = (n: number, rgba: [number, number, number, number]) => Array.from({ length: n }, () => rgba).flat()

test('isBlankFrame: black or transparent is blank; a real frame is not', () => {
  assert.equal(isBlankFrame(fill(100, [0, 0, 0, 255])), true)
  assert.equal(isBlankFrame(fill(100, [3, 4, 2, 255])), true)
  assert.equal(isBlankFrame(fill(100, [200, 180, 160, 0])), true) // transparent
  assert.equal(isBlankFrame([]), true)
  assert.equal(isBlankFrame([...fill(90, [0, 0, 0, 255]), ...fill(10, [120, 110, 100, 255])]), false)
  // One stray light pixel in a black frame is still blank.
  assert.equal(isBlankFrame([...fill(99, [0, 0, 0, 255]), ...fill(1, [250, 250, 250, 255])]), true)
})

test('thumbTry: 45 % canvas, then near the start, then the browser frame', () => {
  assert.deepEqual(thumbTry(0), { kind: 'canvas', at: 0.45 })
  assert.deepEqual(thumbTry(1), { kind: 'canvas', at: 0.1 })
  assert.deepEqual(thumbTry(2), { kind: 'video', t: 0.1 })
  assert.deepEqual(thumbTry(5), { kind: 'video', t: 0.1 })
})
