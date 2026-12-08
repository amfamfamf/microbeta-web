/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bytesShare, fromStored, groupPending, isBusy, LOST_MAX_AGE_MS, routeCard, sendingCount, serverCard, toStored, videoState, type LocalVideo, type RouteRun } from './uploadManager.ts'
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
  assert.deepEqual(routeCard(route(), snap), { kind: 'uploading', done: 2, total: 3, share: 0.875 })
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

test('sendingCount (every handed-over video still sending) and isBusy', () => {
  const snap: Snapshot = { a: { s: 'uploaded' }, b: { s: 'queued' }, c: { s: 'uploading', p: 0.1 }, x: { s: 'uploading', p: 0.5 } }
  const other = route({ key: 'g2', clips: [{ key: 'x', outcome: 'send', size: 1 }], status: 'done' })
  assert.equal(sendingCount([route(), other], snap), 3)
  assert.equal(isBusy([route({ status: 'done' }), route({ status: 'error' })]), false)
  assert.equal(isBusy([route(), other]), true)
})

test('videoState: the v1.33 rules on the jobs row', () => {
  assert.equal(videoState({ status: 'uploaded', uploaded_at: null }), 'uploading')
  assert.equal(videoState({ status: 'uploaded' }), 'uploading')
  assert.equal(videoState({ status: 'uploaded', uploaded_at: '2026-12-01T10:00:00Z' }), 'analyzing')
  assert.equal(videoState({ status: 'analyzing', uploaded_at: null }), 'analyzing')
  assert.equal(videoState({ status: 'ready' }), 'ready')
  assert.equal(videoState({ status: 'failed' }), 'failed')
})

test('groupPending: submitted, not finalized, and a job still waiting', () => {
  const up = [{ status: 'uploaded' }, { status: 'analyzing' }]
  assert.equal(groupPending({ submitted_at: 't', finalized_at: null }, up), true)
  assert.equal(groupPending({ submitted_at: null, finalized_at: null }, up), false) // old path
  assert.equal(groupPending({ submitted_at: 't', finalized_at: 't' }, up), false)
  assert.equal(groupPending({ submitted_at: 't', finalized_at: null }, [{ status: 'analyzing' }, { status: 'failed' }]), false) // queued
})

test('serverCard: uploading, analyzing, lost after a reload, Retry, and the server note', () => {
  const job = (id: string, status: string, uploaded_at: string | null = null, error: string | null = null) => ({ id, status, uploaded_at, error })
  const locals = (m: Record<string, LocalVideo>) => (id: string) => m[id]
  // Two files in this tab: one sent (server knows), one half sent.
  assert.deepEqual(
    serverCard([job('a', 'uploaded', 't'), job('b', 'uploaded')], locals({ a: { state: { s: 'uploaded' }, size: 100 }, b: { state: { s: 'uploading', p: 0.5 }, size: 100 } })),
    { kind: 'uploading', done: 1, total: 2, share: 0.875 },
  )
  // Local says sent, the row has not caught up: counts as sent.
  assert.deepEqual(serverCard([job('a', 'uploaded')], locals({ a: { state: { s: 'starting' }, size: 1 } })), { kind: 'analyzing' })
  // Every file arrived, after a reload (no local copies): Analyzing.
  assert.deepEqual(serverCard([job('a', 'uploaded', 't'), job('b', 'analyzing')], locals({})), { kind: 'analyzing' })
  // After a reload a video never arrived: Add the video again.
  assert.deepEqual(serverCard([job('a', 'uploaded', 't'), job('b', 'uploaded')], locals({})), { kind: 'lost', count: 1 })
  // A retryable failure in this tab.
  assert.deepEqual(serverCard([job('a', 'uploaded')], locals({ a: { state: { s: 'failed', msg: 'The upload stopped.' }, size: 1 } })), {
    kind: 'interrupted',
    msg: 'The upload stopped.',
    canRetry: true,
  })
  // The server failed one video as interrupted; the rest arrived.
  const msg = 'The upload was interrupted. Upload the video again.'
  assert.deepEqual(serverCard([job('a', 'uploaded', 't'), job('b', 'failed', null, msg)], locals({})), { kind: 'analyzing', note: msg })
})

test('stored routes: not-done routes survive as lost labels; bad or old entries are dropped', () => {
  // Done routes and routes the server knows (groupId) are not kept: the server rows show those after a reload.
  const raw = toStored([route(), route({ key: 'g2', status: 'done' }), route({ key: 'g3', groupId: 'G3' })], [{ key: 'old', name: 'Red V2', count: 1, at: 900 }])
  assert.deepEqual(fromStored(raw, 2000), [
    { key: 'old', name: 'Red V2', count: 1, at: 900 },
    { key: 'g1', name: 'Blue V4', count: 3, at: 1000 },
  ])
  assert.deepEqual(fromStored(raw, 1000 + LOST_MAX_AGE_MS), [])
  assert.deepEqual(fromStored('{nope', 0), [])
  assert.deepEqual(fromStored('[{"key":1}]', 0), [])
  assert.deepEqual(fromStored(null, 0), [])
})
