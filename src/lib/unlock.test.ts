/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { computeUnlocked, fromServer, gatedTab, isAboutComplete, newlyUnlocked, noFlags } from './unlock.ts'
import { emptyLocal, loadLocal, saveLocal } from './unlockStore.ts'

const base = { aboutDone: false, seen: noFlags(), legacy: false, stored: noFlags() }

test('a new user: nothing open; About you opens Recovery; viewing Recovery opens Plan; viewing Plan opens Video analysis', () => {
  assert.deepEqual(computeUnlocked(base), { recovery: false, plan: false, climbs: false })
  assert.deepEqual(computeUnlocked({ ...base, aboutDone: true }), { recovery: true, plan: false, climbs: false })
  // Viewing a page that is still locked changes nothing.
  assert.deepEqual(computeUnlocked({ ...base, seen: { recovery: true, plan: true, climbs: true } }), { recovery: false, plan: false, climbs: false })
  assert.deepEqual(computeUnlocked({ ...base, aboutDone: true, seen: { ...noFlags(), recovery: true } }), { recovery: true, plan: true, climbs: false })
  assert.deepEqual(computeUnlocked({ ...base, aboutDone: true, seen: { recovery: true, plan: true, climbs: false } }), { recovery: true, plan: true, climbs: true })
})

test('an unlock is never taken back; an existing user has everything', () => {
  assert.deepEqual(computeUnlocked({ ...base, stored: { recovery: true, plan: false, climbs: false } }).recovery, true) // About you cleared later
  assert.deepEqual(computeUnlocked({ ...base, legacy: true }), { recovery: true, plan: true, climbs: true })
})

test('About you complete: grade, training days, height, weight, sex; equipment does not count', () => {
  const full = { max_grade: 'V5', days_per_week: 3, train_days: [0, 2], height_cm: 178, weight_kg: 70, sex: 'male' as const }
  assert.equal(isAboutComplete(full, true), true)
  for (const patch of [{ max_grade: null }, { train_days: [] }, { height_cm: null }, { weight_kg: null }, { sex: null }]) assert.equal(isAboutComplete({ ...full, ...patch }, true), false)
  assert.equal(isAboutComplete({ ...full, train_days: [], days_per_week: 3 }, false), true) // weekday picker off: max days count
  assert.equal(isAboutComplete(null, true), false)
})

test('which tab a path belongs to', () => {
  assert.equal(gatedTab('/recovery'), 'recovery')
  assert.equal(gatedTab('/plan'), 'plan')
  for (const p of ['/jobs', '/jobs/abc', '/groups/new', '/climbs/x']) assert.equal(gatedTab(p), 'climbs')
  for (const p of ['/account', '/account/about', '/', '/login', '/demo', '/s/tok']) assert.equal(gatedTab(p), null)
})

test('animations play once: only unlocked tabs not yet played', () => {
  assert.deepEqual(newlyUnlocked({ recovery: true, plan: false, climbs: false }, []), ['recovery'])
  assert.deepEqual(newlyUnlocked({ recovery: true, plan: true, climbs: false }, ['recovery']), ['plan'])
  assert.deepEqual(newlyUnlocked({ recovery: true, plan: true, climbs: true }, ['recovery', 'plan', 'climbs']), [])
})

test('local state: per user round trip; junk reads as empty', () => {
  const m = new Map<string, string>()
  const s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
  assert.deepEqual(loadLocal('a', s), emptyLocal())
  saveLocal('a', { stored: { recovery: true, plan: false, climbs: false }, seen: noFlags(), played: ['recovery'], legacy: false }, s)
  assert.deepEqual(loadLocal('a', s).played, ['recovery'])
  assert.equal(loadLocal('a', s).legacy, false)
  assert.deepEqual(loadLocal('b', s), emptyLocal())
  m.set('sendsei.unlock.c', '{nope')
  assert.deepEqual(loadLocal('c', s), emptyLocal())
  assert.deepEqual(loadLocal('a', null), emptyLocal())
})

test('server state: a timestamp means open or seen', () => {
  const r = fromServer({ unlocked: { recovery: '2026-12-18T10:00:00Z', plan: null, climbs: null }, seen: { recovery: null, plan: null } })
  assert.deepEqual(r.stored, { recovery: true, plan: false, climbs: false })
  assert.deepEqual(r.seen, noFlags())
  const all = fromServer({ unlocked: { recovery: 'a', plan: 'b', climbs: 'c' }, seen: { recovery: 'a', plan: 'b' } })
  assert.deepEqual(all.stored, { recovery: true, plan: true, climbs: true })
  assert.deepEqual(all.seen, { recovery: true, plan: true, climbs: false })
})
