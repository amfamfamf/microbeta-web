import { test } from 'node:test'
import assert from 'node:assert/strict'
import { climbOrder } from './climbOrder.ts'
import type { Job } from './types.ts'

const j = (id: string, outcome: 'send' | 'attempt', captured_at: string) => ({ id, outcome, captured_at, created_at: captured_at }) as Job

test('climbOrder: sends first, then attempts, newest first in each', () => {
  const list = [
    j('a1', 'attempt', '2026-11-30T10:00:00Z'),
    j('s1', 'send', '2026-11-30T10:05:00Z'),
    j('a2', 'attempt', '2026-11-30T10:10:00Z'),
    j('s2', 'send', '2026-11-30T10:20:00Z'),
  ]
  assert.deepEqual([...list].sort(climbOrder).map((x) => x.id), ['s2', 's1', 'a2', 'a1'])
})

test('climbOrder: falls back to created_at without captured_at', () => {
  const a = { id: 'a', outcome: 'attempt', captured_at: null, created_at: '2026-11-30T09:00:00Z' } as Job
  const b = { id: 'b', outcome: 'attempt', captured_at: null, created_at: '2026-11-30T11:00:00Z' } as Job
  assert.deepEqual([a, b].sort(climbOrder).map((x) => x.id), ['b', 'a'])
})
