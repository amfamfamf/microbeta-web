/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { HELPER_VISITS, parseHelper, readHelper, showHelper, writeHelper } from './helperLine.ts'

test('showHelper: first 3 visits, then gone; dismissed is gone at once', () => {
  assert.equal(showHelper({ visits: 1, dismissed: false }), true)
  assert.equal(showHelper({ visits: HELPER_VISITS, dismissed: false }), true)
  assert.equal(showHelper({ visits: HELPER_VISITS + 1, dismissed: false }), false)
  assert.equal(showHelper({ visits: 1, dismissed: true }), false)
})

test('parseHelper: bad or missing data counts as a first visit', () => {
  assert.deepEqual(parseHelper(null), { visits: 0, dismissed: false })
  assert.deepEqual(parseHelper('not json'), { visits: 0, dismissed: false })
  assert.deepEqual(parseHelper('{"visits":"x"}'), { visits: 0, dismissed: false })
  assert.deepEqual(parseHelper('{"visits":2,"dismissed":true}'), { visits: 2, dismissed: true })
})

test('read/write round trip per page id', () => {
  const m = new Map<string, string>()
  const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
  writeHelper('upload', { visits: 2, dismissed: false }, store)
  assert.deepEqual(readHelper('upload', store), { visits: 2, dismissed: false })
  assert.deepEqual(readHelper('other', store), { visits: 0, dismissed: false })
})
