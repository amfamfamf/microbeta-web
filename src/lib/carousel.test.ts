import test from 'node:test'
import assert from 'node:assert/strict'
import { clampIndex, keyTarget, slideIndex } from './carousel.ts'

test('slideIndex rounds to the nearest slide and stays in range', () => {
  assert.equal(slideIndex(0, 300, 3), 0)
  assert.equal(slideIndex(140, 300, 3), 0)
  assert.equal(slideIndex(160, 300, 3), 1)
  assert.equal(slideIndex(600, 300, 3), 2)
  assert.equal(slideIndex(9000, 300, 3), 2)
  assert.equal(slideIndex(-20, 300, 3), 0)
})
test('slideIndex handles empty or zero-width rows', () => {
  assert.equal(slideIndex(100, 0, 3), 0)
  assert.equal(slideIndex(100, 300, 0), 0)
})
test('clampIndex', () => {
  assert.equal(clampIndex(5, 3), 2)
  assert.equal(clampIndex(-1, 3), 0)
  assert.equal(clampIndex(1, 0), 0)
})
test('keyTarget moves by one, with no wrap', () => {
  assert.equal(keyTarget('ArrowRight', 0, 3), 1)
  assert.equal(keyTarget('ArrowRight', 2, 3), 2)
  assert.equal(keyTarget('ArrowLeft', 0, 3), 0)
  assert.equal(keyTarget('ArrowLeft', 2, 3), 1)
  assert.equal(keyTarget('Home', 2, 3), 0)
  assert.equal(keyTarget('End', 0, 3), 2)
  assert.equal(keyTarget('Enter', 0, 3), null)
})
