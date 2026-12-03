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
const redX: Extracted = { ...X, red_flag: true } // red flag: always Confirm
const calls = { saved: [] as string[], planned: [] as string[][] }
const io = (extract: (t: string) => Promise<Extracted>, failAt = -1) => ({
  extract,
  save: async (d: { title: string }) => {
    if (calls.saved.length === failAt) throw new Error('Save failed')
    calls.saved.push(d.title)
    return { id: `id-${calls.saved.length}`, title: d.title } as unknown as Injury
  },
  plan: async (list: Injury[]) => void calls.planned.push(list.map((i) => i.id)),
})
const item = (title: string, over: object = {}) => ({ area: 'ankle', side: 'left', severity: 'mild', movements: 'x', status: 'current', title, story: null, complete: true, ...over }) as never
const resp = (injuries: unknown[], over: object = {}) => ({ ...X, injuries, ...over }) as unknown as Extracted
const fresh = () => { calls.saved = []; calls.planned = [] }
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
  const run = s.startExtract('u1', 'ankle hurts', io(() => d.p))
  assert.equal(s.get('u1').flow?.step, 'reading')
  s.setText('u1', 'ignored while reading')
  assert.equal(s.get('u1').flow?.step, 'reading')
  // A reload during Reading keeps the words as Describe.
  assert.deepEqual(createRecoveryStore(() => st as never).get('u1').flow, { step: 'describe', text: 'ankle hurts' })
  d.ok(redX)
  await run
  const f = s.get('u1').flow
  assert.equal(f?.step, 'confirm')
  assert.equal(f?.step === 'confirm' && f.drafts[0].title, 'Left ankle')
})

test('extract fails while away: Describe with the text intact and the error', async () => {
  const s = createRecoveryStore(() => mkStorage() as never)
  await s.startExtract('u1', 'ankle hurts', io(() => Promise.reject(new Error('Offline'))))
  assert.deepEqual(s.get('u1'), { flow: { step: 'describe', text: 'ankle hurts' }, error: 'Offline' })
})

test('Cancel or clear during Reading voids the result', async () => {
  const s = createRecoveryStore(() => mkStorage() as never)
  const d = later<Extracted>()
  const run = s.startExtract('u1', 'x', io(() => d.p))
  s.clear('u1')
  d.ok(X)
  await run
  assert.equal(s.get('u1').flow, null)
})

test('Confirm keeps the draft and edits across a nav switch and a reload; editing an injury too', async () => {
  const st = mkStorage()
  const s = createRecoveryStore(() => st as never)
  await s.startExtract('u1', 'ankle hurts', io(async () => redX))
  const f = s.get('u1').flow
  assert.equal(f?.step, 'confirm')
  if (f?.step !== 'confirm') return
  s.setDrafts('u1', [{ ...f.drafts[0], title: 'My title' }])
  const back = createRecoveryStore(() => st as never).get('u1').flow
  assert.equal(back?.step === 'confirm' && back.drafts[0].title, 'My title')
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

test('auto: one complete injury is saved and planned with no Confirm', async () => {
  fresh()
  const s = createRecoveryStore(() => mkStorage() as never)
  await s.startExtract('u1', 'my ankle', io(async () => resp([item('Left ankle')])))
  assert.deepEqual(calls.saved, ['Left ankle'])
  assert.deepEqual(calls.planned, [['id-1']])
  assert.equal(s.get('u1').flow, null)
})

test('auto: three injuries, saved in order, plans for all three', async () => {
  fresh()
  const s = createRecoveryStore(() => mkStorage() as never)
  const run = s.startExtract('u1', 'a b c', io(async () => resp([item('A'), item('B'), item('C')])))
  await run
  assert.deepEqual(calls.saved, ['A', 'B', 'C'])
  assert.deepEqual(calls.planned, [['id-1', 'id-2', 'id-3']])
  assert.equal(s.get('u1').flow, null)
})

test('one incomplete injury, or a red flag, or a missing severity: Confirm, nothing saved', async () => {
  for (const r of [resp([item('A'), item('B', { complete: false, area: null })]), resp([item('A')], { red_flag: true }), resp([item('A', { red_flag: true })]), resp([item('A', { severity: null })]), resp([item('A')], { source: 'none' })]) {
    fresh()
    const s = createRecoveryStore(() => mkStorage() as never)
    await s.startExtract('u1', 'x', io(async () => r))
    assert.equal(s.get('u1').flow?.step, 'confirm')
    assert.deepEqual(calls.saved, [])
  }
  const s = createRecoveryStore(() => mkStorage() as never)
  await s.startExtract('u1', 'x', io(async () => resp([item('A'), item('B', { complete: false })])))
  const f = s.get('u1').flow
  assert.equal(f?.step === 'confirm' && f.drafts.length, 2)
  assert.equal(f?.step === 'confirm' && f.redFlag, false)
})

test('old response shape (no "injuries"): one item from the top-level fields', async () => {
  fresh()
  const s = createRecoveryStore(() => mkStorage() as never)
  await s.startExtract('u1', 'ankle', io(async () => ({ ...X }))) // llm, area + title set -> auto
  assert.deepEqual(calls.saved, ['Left ankle'])
  fresh()
  await s.startExtract('u1', 'ankle', io(async () => ({ ...X, area: null, title: null }))) // llm, incomplete -> Confirm
  const f = s.get('u1').flow
  assert.equal(f?.step === 'confirm' && f.drafts.length, 1)
  assert.deepEqual(calls.saved, [])
  await s.startExtract('u1', 'ankle', io(async () => ({ ...X, area: null, title: null, source: 'none' }))) // nothing read
  const g = s.get('u1').flow
  assert.equal(g?.step === 'confirm' && g.unread, true)
})

test('empty "injuries": Confirm with the "could not read" line', async () => {
  const s = createRecoveryStore(() => mkStorage() as never)
  await s.startExtract('u1', 'hmm', io(async () => resp([])))
  const f = s.get('u1').flow
  assert.equal(f?.step === 'confirm' && f.unread, true)
})

test('save failure: Confirm with the drafts that are left and the error; a saved one is not sent again', async () => {
  fresh()
  const s = createRecoveryStore(() => mkStorage() as never)
  await s.startExtract('u1', 'a b c', io(async () => resp([item('A'), item('B'), item('C')]), 1))
  const f = s.get('u1')
  assert.deepEqual(calls.saved, ['A'])
  const left = f.flow?.step === 'confirm' ? f.flow.drafts.map((d) => d.title) : null
  assert.deepEqual(left, ['B', 'C'])
  assert.equal(f.error, 'Save failed')
  assert.deepEqual(calls.planned, [['id-1']]) // the one that saved still gets its plan
  // Make my recovery plan again: the rest is saved.
  await s.submit('u1', io(async () => X, -1))
  assert.deepEqual(calls.saved, ['A', 'B', 'C'])
  assert.equal(s.get('u1').flow, null)
})

test('Confirm drafts (several) survive nav and reload; the old one-draft value still loads', () => {
  const st = mkStorage()
  const s = createRecoveryStore(() => st as never)
  s.edit('u1', inj)
  st.setItem('ss-recovery-draft:u2', JSON.stringify({ step: 'confirm', draft: { text: 'old', title: 'T' }, redFlag: false, unread: false, editingId: null }))
  const r = createRecoveryStore(() => st as never)
  const g = r.get('u2').flow
  assert.equal(g?.step === 'confirm' && g.drafts[0].title, 'T')
})

test('injuries are saved together (not one after another); order kept; only the failed ones stay', async () => {
  const s = createRecoveryStore(() => mkStorage() as never)
  const started: string[] = []
  const finished: string[] = []
  const slow = (ms: number, fail = false) => async (d: { title: string }) => {
    started.push(d.title)
    await new Promise((r) => setTimeout(r, ms))
    if (fail) throw new Error('nope')
    finished.push(d.title)
    return { id: d.title, title: d.title } as unknown as Injury
  }
  const planned: string[][] = []
  const run = s.startExtract('u1', 'x', {
    extract: async () => resp([item('A'), item('B'), item('C')]),
    save: (d) => ({ A: slow(30), B: slow(5), C: slow(15, true) })[d.title as 'A']!(d),
    plan: async (l) => void planned.push(l.map((i) => i.id)),
  })
  await new Promise((r) => setTimeout(r, 2))
  await new Promise((r) => setTimeout(r, 2))
  assert.deepEqual(started, ['A', 'B', 'C']) // all started before any finished
  await run
  assert.deepEqual(finished, ['B', 'A']) // B finished first
  assert.deepEqual(planned, [['A', 'B']]) // plans for the saved ones, in draft order
  const f = s.get('u1').flow
  assert.deepEqual(f?.step === 'confirm' && f.drafts.map((d) => d.title), ['C'])
})
