import { test } from 'node:test'
import assert from 'node:assert/strict'
import { angleVisible, boneState, CONF_THRESHOLD, jointState } from './jointConfidence.ts'

test('threshold is 0.33', () => assert.equal(CONF_THRESHOLD, 0.33))

test('jointState: null and missing are hidden', () => {
  assert.equal(jointState(null), 'hidden')
  assert.equal(jointState(undefined), 'hidden')
})

test('jointState: below 0.33 faded, at or above full', () => {
  assert.equal(jointState([1, 2, 0.329]), 'faded')
  assert.equal(jointState([1, 2, 0]), 'faded')
  assert.equal(jointState([1, 2, 0.33]), 'full')
  assert.equal(jointState([1, 2, 0.9]), 'full')
})

test('boneState: hidden beats faded beats full', () => {
  assert.equal(boneState([0, 0, 0.9], [1, 1, 0.9]), 'full')
  assert.equal(boneState([0, 0, 0.9], [1, 1, 0.1]), 'faded')
  assert.equal(boneState([0, 0, 0.1], [1, 1, 0.9]), 'faded')
  assert.equal(boneState([0, 0, 0.1], null), 'hidden')
  assert.equal(boneState(null, [1, 1, 0.9]), 'hidden')
})

test('angleVisible: needs all 3 joints >= 0.33', () => {
  const ok: [number, number, number] = [0, 0, 0.5]
  assert.equal(angleVisible(ok, ok, ok), true)
  assert.equal(angleVisible(ok, [0, 0, 0.33], ok), true)
  assert.equal(angleVisible(ok, [0, 0, 0.32], ok), false)
  assert.equal(angleVisible(ok, ok, null), false)
  assert.equal(angleVisible(undefined, ok, ok), false)
})
