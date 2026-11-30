/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { FallVsSend, Ghost, ResultJson } from './types'
import { comparisons, hasAlignedPair, hasSenderGhost, notComparedText, senderGhostFor, statusOf } from './fallVsSend.ts'

const ghost = (label: string) => ({ kind: 'sender', label, cue_index: null, start_frame: 0, end_frame: 0, keypoints: [], cog: [], confidence: 1 }) as Ghost
const pair = (p: Partial<FallVsSend>): FallVsSend => ({
  send_job_id: 's1', attempt: 0, status: 'aligned', moment_t: 1, send_t: 1, differences: [], ghost: null, ...p,
})
const res = (fvs?: FallVsSend[]) => ({ fall_vs_send: fvs }) as unknown as ResultJson

test('statusOf maps unknown statuses to unavailable', () => {
  assert.equal(statusOf(pair({ status: 'aligned' })), 'aligned')
  assert.equal(statusOf(pair({ status: 'no_overlap' })), 'no_overlap')
  assert.equal(statusOf(pair({ status: 'something_new' })), 'unavailable')
})

test('missing or [] means nothing to show; comparisons are in attempt order', () => {
  assert.deepEqual(comparisons(res()), [])
  assert.deepEqual(comparisons(res([])), [])
  assert.deepEqual(comparisons(res([pair({ attempt: 2 }), pair({ attempt: 0 })])).map((p) => p.attempt), [0, 2])
})

test('hasAlignedPair and hasSenderGhost', () => {
  assert.equal(hasAlignedPair(res([pair({ status: 'no_overlap' })])), false)
  assert.equal(hasAlignedPair(res([pair({})])), true)
  assert.equal(hasSenderGhost(res([pair({})])), false)
  assert.equal(hasSenderGhost(res([pair({ ghost: ghost('a') })])), true)
  assert.equal(hasSenderGhost(res([pair({ status: 'walls_differ', ghost: ghost('a') })])), false)
})

test('senderGhostFor picks the attempt, then the chosen send, else the first', () => {
  const r = res([
    pair({ attempt: 0, send_job_id: 's1', ghost: ghost('one') }),
    pair({ attempt: 0, send_job_id: 's2', ghost: ghost('two') }),
    pair({ attempt: 1, send_job_id: 's1', ghost: null }),
  ])
  assert.equal(senderGhostFor(r, 0)?.label, 'one')
  assert.equal(senderGhostFor(r, 0, 's2')?.label, 'two')
  assert.equal(senderGhostFor(r, 1), null)
  assert.equal(senderGhostFor(r, 5), null)
})

test('notComparedText', () => {
  assert.equal(notComparedText(pair({})), null)
  assert.match(notComparedText(pair({ status: 'no_overlap' }))!, /different parts of the route/)
  assert.match(notComparedText(pair({ status: 'walls_differ' }))!, /walls/)
  assert.match(notComparedText(pair({ status: 'odd' }))!, /couldn't compare/)
})
