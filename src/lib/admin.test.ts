/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { alertLabel, gpuTime, isAdmin, rerunError, total, usd } from './admin.ts'

test('admin role comes from app_metadata only', () => {
  assert.equal(isAdmin({ app_metadata: { role: 'admin' } }), true)
  assert.equal(isAdmin({ app_metadata: {} }), false)
  assert.equal(isAdmin(null), false)
})

test('money, GPU time, totals, alert names', () => {
  assert.equal(usd(1.234), '$1.23')
  assert.equal(usd(0.0042), '$0.004')
  assert.equal(usd(0), '$0.00')
  assert.equal(usd(null), '–')
  assert.equal(gpuTime(45), '45 s')
  assert.equal(gpuTime(750), '12.5 min')
  assert.equal(gpuTime(7560), '2.1 h')
  assert.equal(total([{ v: 1 }, { v: null }, { v: 2.5 }], (r) => r.v), 3.5)
  assert.equal(alertLabel('gpu_budget'), 'GPU budget')
})

test('rerun errors', () => {
  assert.match(rerunError(409, 'video_gone'), /30 days/)
  assert.match(rerunError(409, 'busy'), /already/)
  assert.match(rerunError(404, 'job_not_found'), /no longer/)
})
