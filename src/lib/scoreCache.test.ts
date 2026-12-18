/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clearScoreCache, readScoreCache, writeScoreCache } from './scoreCache.ts'

const fake = () => {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() {
      return m.size
    },
  }
}

test('score cache: per user, survives a round trip, junk reads as none, sign-out clears all users', () => {
  const s = fake()
  const score = { strength: [], grade_estimate: null }
  assert.equal(readScoreCache('a', s), null)
  writeScoreCache('a', score, s)
  writeScoreCache('b', score, s)
  s.setItem('other', 'keep')
  assert.deepEqual(readScoreCache('a', s), score)
  s.setItem('sendsei.score.c', '{not json')
  assert.equal(readScoreCache('c', s), null)
  clearScoreCache(s)
  assert.equal(readScoreCache('a', s), null)
  assert.equal(readScoreCache('b', s), null)
  assert.equal(s.getItem('other'), 'keep')
  assert.equal(readScoreCache('a', null), null) // no storage at all
})
