/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { keysOf, moveTo, stepTarget } from './reorder.ts'

const L = [
  { key: 'a', group: 'g1' },
  { key: 'b', group: 'g1' },
  { key: 'c', group: 'g1' },
  { key: 'd', group: 'g2' },
  { key: 'e', group: 'g2' },
]
const order = ['g1', 'g2']
const show = (l: typeof L) => order.concat(['g3', 'new']).map((g) => `${g}:${keysOf(l, g).join('')}`).filter((s) => !s.endsWith(':')).join(' ')

test('moveTo: reorder within a route', () => {
  assert.equal(show(moveTo(L, 'c', 'g1', 0)), 'g1:cab g2:de')
  assert.equal(show(moveTo(L, 'a', 'g1', 1)), 'g1:bac g2:de')
  assert.equal(show(moveTo(L, 'a', 'g1', 99)), 'g1:bca g2:de')
})

test('moveTo: into another route at any position; the source route keeps its order', () => {
  assert.equal(show(moveTo(L, 'b', 'g2', 0)), 'g1:ac g2:bde')
  assert.equal(show(moveTo(L, 'b', 'g2', 1)), 'g1:ac g2:dbe')
  assert.equal(show(moveTo(L, 'b', 'g2', 2)), 'g1:ac g2:deb')
})

test('moveTo: into an empty or new route; emptying a route leaves no clip in it', () => {
  assert.equal(show(moveTo(L, 'e', 'g3', 0)), 'g1:abc g2:d g3:e')
  const twice = moveTo(moveTo(L, 'd', 'g1', 0), 'e', 'g1', 4)
  assert.equal(show(twice), 'g1:dabce')
  assert.equal(keysOf(twice, 'g2').length, 0)
  assert.equal(moveTo(L, 'zz', 'g1', 0), L)
})

test('stepTarget: arrows move one place and cross route edges', () => {
  assert.deepEqual(stepTarget(L, order, 'b', -1), { group: 'g1', index: 0 })
  assert.deepEqual(stepTarget(L, order, 'a', -1), null)
  assert.deepEqual(stepTarget(L, order, 'c', 1), { group: 'g2', index: 0 })
  assert.deepEqual(stepTarget(L, order, 'd', -1), { group: 'g1', index: 3 })
  assert.deepEqual(stepTarget(L, order, 'e', 1), { group: 'new', index: 0 })
  // Alone in the last route: down does nothing (a new route would be the same route).
  assert.deepEqual(stepTarget([{ key: 'x', group: 'g1' }], ['g1'], 'x', 1), null)
})
