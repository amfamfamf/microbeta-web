/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clearInjuriesWith } from './clearInjuries.ts'

const http = (status: number) => Object.assign(new Error('http ' + status), { status })

test('the v1.72 call works: one DELETE /injuries, no per-id calls', async () => {
  const calls: string[] = []
  await clearInjuriesWith(async () => void calls.push('all'), async (id) => void calls.push(id), ['a', 'b'])
  assert.deepEqual(calls, ['all'])
})

test('an older backend (404/405) falls back to one delete per injury', async () => {
  for (const status of [404, 405]) {
    const calls: string[] = []
    await clearInjuriesWith(async () => { throw http(status) }, async (id) => void calls.push(id), ['a', 'b'])
    assert.deepEqual(calls, ['a', 'b'])
  }
})

test('other errors are thrown and nothing else is deleted', async () => {
  const calls: string[] = []
  await assert.rejects(clearInjuriesWith(async () => { throw http(500) }, async (id) => void calls.push(id), ['a']), /http 500/)
  await assert.rejects(clearInjuriesWith(async () => { throw new Error('offline') }, async (id) => void calls.push(id), ['a']), /offline/)
  assert.deepEqual(calls, [])
})

test('a failed fallback delete is reported', async () => {
  await assert.rejects(clearInjuriesWith(async () => { throw http(404) }, async (id) => { if (id === 'b') throw http(500) }, ['a', 'b']), /http 500/)
})
