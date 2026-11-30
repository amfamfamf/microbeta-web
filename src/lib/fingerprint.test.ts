/// <reference types="node" />
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { FP_PART, fingerprint } from './fingerprint.ts'

const bytes = (n: number) => Uint8Array.from({ length: n }, (_, i) => (i * 31 + 7) % 251)
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex')

test('small file (≤ 4 MB): SHA-256 of the whole file', async () => {
  const b = bytes(1000)
  assert.equal(await fingerprint(new Blob([b])), `v1:1000:${sha(b)}`)
})

test('exactly 4 MB is hashed whole', async () => {
  const b = bytes(2 * FP_PART)
  assert.equal(await fingerprint(new Blob([b])), `v1:${2 * FP_PART}:${sha(b)}`)
})

test('large file: first 2 MB then last 2 MB', async () => {
  const n = 2 * FP_PART + 12345
  const b = bytes(n)
  const joined = new Uint8Array(2 * FP_PART)
  joined.set(b.subarray(0, FP_PART), 0)
  joined.set(b.subarray(n - FP_PART), FP_PART)
  const fp = await fingerprint(new Blob([b]))
  assert.equal(fp, `v1:${n}:${sha(joined)}`)
  assert.match(fp, /^v1:\d+:[0-9a-f]{64}$/)
})
