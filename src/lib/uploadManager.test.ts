/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bytesShare, fromStored, isBusy, LOST_MAX_AGE_MS, pendingGroupIds, routeCard, sendingCount, toStored, type RouteRun } from './uploadManager.ts'
import type { Snapshot } from './uploadQueue.ts'

const route = (over: Partial<RouteRun> = {}): RouteRun => ({
  key: 'g1',
  name: 'Blue V4',
  colour: 'blue',
  grade: 'V4',
  wall: 20,
  clips: [
    { key: 'a', outcome: 'attempt', size: 100 },
    { key: 'b', outcome: 'attempt', size: 100 },
    { key: 'c', outcome: 'send', size: 200 },
  ],
  at: 1000,
  status: 'running',
  ...over,
})

test('routeCard: uploading counts sent videos and the byte share', () => {
  const snap: Snapshot = { a: { s: 'uploaded' }, b: { s: 'starting' }, c: { s: 'uploading', p: 0.5 } }
  assert.deepEqual(routeCard(route(), snap), { kind: 'uploading', done: 2, total: 3, share: 0.75 })
  assert.equal(bytesShare(route(), { a: { s: 'queued' }, b: { s: 'queued' }, c: { s: 'queued' } }), 0)
})

test('routeCard: all sent → analyzing; done → no card', () => {
  const snap: Snapshot = { a: { s: 'uploaded' }, b: { s: 'uploaded' }, c: { s: 'starting' } }
  assert.deepEqual(routeCard(route(), snap), { kind: 'analyzing' })
  assert.equal(routeCard(route({ status: 'done' }), snap), null)
})

test('routeCard: a failed upload is interrupted (Retry unless final); a route error shows its message', () => {
  const snap: Snapshot = { a: { s: 'uploaded' }, b: { s: 'failed', msg: 'The upload stopped.' }, c: { s: 'uploading', p: 0.2 } }
  assert.deepEqual(routeCard(route(), snap), { kind: 'interrupted', msg: 'The upload stopped.', canRetry: true })
  assert.deepEqual(routeCard(route(), { ...snap, b: { s: 'failed', msg: 'Today’s limit.', final: true } }), {
    kind: 'interrupted',
    msg: 'Today’s limit.',
    canRetry: false,
  })
  const all: Snapshot = { a: { s: 'uploaded' }, b: { s: 'uploaded' }, c: { s: 'uploaded' } }
  assert.deepEqual(routeCard(route({ status: 'error', error: 'Daily limit.' }), all), { kind: 'error', msg: 'Daily limit.' })
})

test('sendingCount, isBusy and pendingGroupIds', () => {
  const snap: Snapshot = { a: { s: 'uploaded' }, b: { s: 'queued' }, c: { s: 'uploading', p: 0.1 }, x: { s: 'uploading', p: 0.5 } }
  const other = route({ key: 'g2', clips: [{ key: 'x', outcome: 'send', size: 1 }], status: 'error' })
  assert.equal(sendingCount([route(), other], snap), 2)
  assert.equal(isBusy([route({ status: 'done' }), other]), false)
  assert.equal(isBusy([route(), other]), true)
  assert.deepEqual([...pendingGroupIds([route({ groupId: 'G1' }), route({ key: 'g3', groupId: 'G3', status: 'done' }), route({ key: 'g4' })])], ['G1'])
})

test('stored routes: not-done routes survive as lost labels; bad or old entries are dropped', () => {
  const raw = toStored([route(), route({ key: 'g2', status: 'done' })], [{ key: 'old', name: 'Red V2', count: 1, at: 900 }])
  assert.deepEqual(fromStored(raw, 2000), [
    { key: 'old', name: 'Red V2', count: 1, at: 900 },
    { key: 'g1', name: 'Blue V4', count: 3, at: 1000 },
  ])
  assert.deepEqual(fromStored(raw, 1000 + LOST_MAX_AGE_MS), [])
  assert.deepEqual(fromStored('{nope', 0), [])
  assert.deepEqual(fromStored('[{"key":1}]', 0), [])
  assert.deepEqual(fromStored(null, 0), [])
})
