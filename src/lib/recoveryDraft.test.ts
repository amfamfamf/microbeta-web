import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createRecoveryStore } from './recoveryDraft.ts'
import type { Extracted, Injury } from './recovery.ts'

const mkStorage = () => {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    get length() { return m.size },
    key: (i: number) => [...m.keys()][i] ?? null,
    _m: m,
  }
}
const X: Extracted = { area: 'ankle', side: 'left', severity: 'mild', movements: 'landing', status: 'current', title: 'Left ankle', story: null, red_flag: false, source: 'llm' }
const later = <T,>() => { let ok!: (v: T) => void; let no!: (e: unknown) => void; const p = new Promise<T>((a, b) => ((ok = a), (no = b))); return { p, ok, no } }
const inj = { id: 'i1', title: 'Left ankle', text: 'it hurts', story: null, area: 'ankle', side: 'left', severity: 'mild', movements: null, status: 'current' } as unknown as Injury

test('typed text survives leaving the page, also after a reload (new store, same storage)', () => {
  const st = mkStorage()
  const a = createRecoveryStore(() => st as never)
  a.setText('u1', 'my left ankle')
  assert.deepEqual(a.get('u1').flow, { step: 'describe', text: 'my left ankle' })
  const b = createRecoveryStore(() => st as never) // reload
  assert.deepEqual(b.get('u1').flow, { step: 'describe', text: 'my left ankle' })
  assert.equal(b.get('u2').flow, null) // per user
})

test('leaving while "Reading…": the extract finishes into the store; return lands on Confirm', async () => {
  const st = mkStorage()
  const s = createRecoveryStore(() => st as never)
  const d = later<Extracted>()
  const run = s.startExtract('u1', 'ankle hurts', () => d.p)
  assert.equal(s.get('u1').flow?.step, 'reading')
  s.setText('u1', 'ignored while reading')
  assert.equal(s.get('u1').flow?.step, 'reading')
  // A reload during Reading keeps the words as Describe.
  assert.deepEqual(createRecoveryStore(() => st as never).get('u1').flow, { step: 'describe', text: 'ankle hurts' })
  d.ok(X)
  await run
  const f = s.get('u1').flow
  assert.equal(f?.step, 'confirm')
  assert.equal(f?.step === 'confirm' && f.draft.title, 'Left ankle')
})

test('extract fails while away: Describe with the text intact and the error', async () => {
  const s = createRecoveryStore(() => mkStorage() as never)
  await s.startExtract('u1', 'ankle hurts', () => Promise.reject(new Error('Offline')))
  assert.deepEqual(s.get('u1'), { flow: { step: 'describe', text: 'ankle hurts' }, error: 'Offline' })
})

test('Cancel or clear during Reading voids the result', async () => {
  const s = createRecoveryStore(() => mkStorage() as never)
  const d = later<Extracted>()
  const run = s.startExtract('u1', 'x', () => d.p)
  s.clear('u1')
  d.ok(X)
  await run
  assert.equal(s.get('u1').flow, null)
})

test('Confirm keeps the draft and edits across a nav switch and a reload; editing an injury too', async () => {
  const st = mkStorage()
  const s = createRecoveryStore(() => st as never)
  await s.startExtract('u1', 'ankle hurts', async () => X)
  const f = s.get('u1').flow
  assert.equal(f?.step, 'confirm')
  if (f?.step !== 'confirm') return
  s.setDraft('u1', { ...f.draft, title: 'My title' })
  const back = createRecoveryStore(() => st as never).get('u1').flow
  assert.equal(back?.step === 'confirm' && back.draft.title, 'My title')
  s.edit('u1', inj)
  const e = createRecoveryStore(() => st as never).get('u1').flow
  assert.equal(e?.step === 'confirm' && e.editingId, 'i1')
  s.rewrite('u1') // no-op for edit? it goes to describe with the words
  assert.equal(s.get('u1').flow?.step, 'describe')
})

test('clear (saved / cancel) and clearAll (sign out) remove the saved flow', () => {
  const st = mkStorage()
  const s = createRecoveryStore(() => st as never)
  s.setText('u1', 'a'); s.setText('u2', 'b')
  s.clear('u1')
  assert.equal(s.get('u1').flow, null)
  assert.equal(createRecoveryStore(() => st as never).get('u1').flow, null)
  s.clearAll()
  assert.equal(s.get('u2').flow, null)
})

test('blocked or damaged storage never throws', () => {
  const s = createRecoveryStore(() => ({ getItem: () => { throw new Error('x') }, setItem: () => { throw new Error('x') }, removeItem: () => { throw new Error('x') } }))
  s.setText('u1', 'hi')
  assert.equal(s.get('u1').flow?.step, 'describe')
  const bad = mkStorage(); bad.setItem('ss-recovery-draft:u1', '{nope')
  assert.equal(createRecoveryStore(() => bad as never).get('u1').flow, null)
})
