/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { feedSlots, PLAN_CARD_AFTER, PLAN_CARD_ID, startSlot } from './feedSlots.ts'

const card = { id: PLAN_CARD_ID, after: PLAN_CARD_AFTER }
const ids = (n: number) => Array.from({ length: n }, (_, i) => `c${i + 1}`)

test('the card goes right after the 4th clip; clip numbers stay 0..n-1', () => {
  const s = feedSlots(ids(6), card)
  assert.deepEqual(s.map((x) => x.id), ['c1', 'c2', 'c3', 'c4', 'plan', 'c5', 'c6'])
  assert.deepEqual(s.filter((x) => x.kind === 'clip').map((x) => (x.kind === 'clip' ? x.clip : -1)), [0, 1, 2, 3, 4, 5])
})

test('fewer than 4 clips (or exactly 4): the card is last, just before the end item', () => {
  assert.deepEqual(feedSlots(ids(2), card).map((x) => x.id), ['c1', 'c2', 'plan'])
  assert.deepEqual(feedSlots(ids(4), card).map((x) => x.id), ['c1', 'c2', 'c3', 'c4', 'plan'])
  assert.deepEqual(feedSlots([], card).map((x) => x.id), ['plan'])
})

test('no card: clips only', () => {
  assert.deepEqual(feedSlots(ids(3)).map((x) => x.id), ['c1', 'c2', 'c3'])
})

test('startSlot: ?clip=plan opens the card; a clip id its slot; unknown or none the first', () => {
  const s = feedSlots(ids(6), card)
  assert.equal(startSlot(s, 'plan'), 4)
  assert.equal(startSlot(s, 'c5'), 5)
  assert.equal(startSlot(s, 'nope'), 0)
  assert.equal(startSlot(s, null), 0)
})
