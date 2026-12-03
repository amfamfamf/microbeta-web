import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createTabStore, createViewStore, parseView, pickPhase, pickTab } from './recoveryView.ts'

const mem = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

test('the tab and each injury\'s viewed phase survive a reload, per user', () => {
  const st = mem()
  const a = createViewStore(() => st)
  a.setTab('u1', 'i2')
  a.setPhase('u1', 'i2', 2)
  a.setPhase('u1', 'i1', 1)
  const b = createViewStore(() => st) // reload
  assert.deepEqual(b.get('u1'), { tab: 'i2', phases: { i2: 2, i1: 1 } })
  assert.deepEqual(b.get('u2'), { tab: null, phases: {} })
  b.setPhase('u1', 'i2', null) // back to the current phase
  assert.deepEqual(b.get('u1').phases, { i1: 1 })
})

test('stale or damaged values fall back: missing injury → first tab; phase out of range → current', () => {
  assert.equal(pickTab('gone', ['a', 'b']), 'a')
  assert.equal(pickTab('b', ['a', 'b']), 'b')
  assert.equal(pickTab(null, []), null)
  assert.equal(pickPhase(5, 3), null)
  assert.equal(pickPhase(2, 3), 2)
  assert.equal(pickPhase(undefined, 3), null)
  assert.deepEqual(parseView('{nope'), { tab: null, phases: {} })
  assert.deepEqual(parseView(JSON.stringify({ tab: 3, phases: { a: -1, b: 'x', c: 1 } })), { tab: null, phases: { c: 1 } })
})

test('blocked storage never throws', () => {
  const s = createViewStore(() => ({ getItem: () => { throw new Error('x') }, setItem: () => { throw new Error('x') } }))
  s.setTab('u1', 'a')
  assert.deepEqual(s.get('u1'), { tab: null, phases: {} })
})

test('createTabStore: one tab per user; blocked storage is fine', () => {
  const st = mem()
  const a = createTabStore(() => st, 'p:')
  a.set('u1', '4')
  assert.equal(createTabStore(() => st, 'p:').get('u1'), '4')
  assert.equal(a.get('u2'), null)
  const bad = createTabStore(() => ({ getItem: () => { throw new Error('x') }, setItem: () => { throw new Error('x') } }), 'p:')
  bad.set('u1', 'a')
  assert.equal(bad.get('u1'), null)
})
