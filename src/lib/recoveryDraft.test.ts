import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createRecoveryStore } from './recoveryDraft.ts'
import { sameWords, type Extracted, type Injury } from './recovery.ts'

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
  s.rewrite('u1') // "Change what I wrote" / Cancel: back to the words
  assert.deepEqual(s.get('u1').flow, { step: 'describe', text: 'ankle hurts' })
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
  st.setItem('ss-recovery-draft:u2', JSON.stringify({ step: 'confirm', draft: { text: 'old', title: 'T' }, redFlag: false, unread: false }))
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

test('resave replaces: the old injuries are dropped after the new ones save, before the plans', async () => {
  fresh()
  const order: string[] = []
  const s = createRecoveryStore(() => mkStorage() as never)
  await s.startExtract('u1', 'new words', {
    extract: async () => resp([item('New')]),
    save: async (d) => (order.push('save ' + d.title), { id: 'n1', title: d.title } as unknown as Injury),
    replace: async (ids) => void order.push('replace ' + ids.join(',')),
    plan: async (l) => void order.push('plan ' + l.map((i) => i.id).join(',')),
    replaces: ['old1', 'old2'],
  })
  assert.deepEqual(order, ['save New', 'replace old1,old2', 'plan n1'])
  assert.equal(s.get('u1').flow, null)
})

test('a failed save keeps the old plans (nothing is dropped) and Confirm resave replaces them later', async () => {
  const order: string[] = []
  const s = createRecoveryStore(() => mkStorage() as never)
  const base = {
    save: async (d: { title: string }) => {
      if (order.includes('fail')) return { id: 'n-' + d.title, title: d.title } as unknown as Injury
      order.push('fail')
      throw new Error('Save failed')
    },
    replace: async (ids: string[]) => void order.push('replace ' + ids.join(',')),
    plan: async () => undefined,
  }
  await s.startExtract('u1', 'x', { ...base, extract: async () => resp([item('A')]), replaces: ['old1'] })
  assert.deepEqual(order, ['fail']) // old ones untouched
  const f = s.get('u1').flow
  assert.equal(f?.step === 'confirm' && f.replaces.join(), 'old1') // remembered, also after a reload
  await s.submit('u1', base)
  assert.deepEqual(order, ['fail', 'replace old1'])
})

test('red flag from a resave: Confirm first, the old plans stay until Make my plan', async () => {
  const order: string[] = []
  const s = createRecoveryStore(() => mkStorage() as never)
  const io2 = { save: async (d: { title: string }) => ({ id: 'n', title: d.title }) as unknown as Injury, replace: async (ids: string[]) => void order.push('replace ' + ids), plan: async () => undefined }
  await s.startExtract('u1', 'x', { ...io2, extract: async () => redX, replaces: ['old1'] })
  assert.deepEqual(order, [])
  await s.submit('u1', io2)
  assert.deepEqual(order, ['replace old1'])
})

test('sameWords: unchanged text (ignoring outer spaces) is a no-op', () => {
  assert.equal(sameWords('  my ankle ', 'my ankle'), true)
  assert.equal(sameWords('my ankle', 'my ankle hurts'), false)
  assert.equal(sameWords('', ''), false) // nothing to resave
})

test('clearInjuries: writing while it runs, then empty; no extract call', async () => {
  const st = mkStorage()
  const s = createRecoveryStore(() => st as never)
  const d = later<void>()
  const run = s.clearInjuries('u1', () => d.p)
  assert.deepEqual(s.get('u1').flow, { step: 'writing' })
  assert.equal(st._m.size, 0) // "writing" is never saved
  d.ok()
  await run
  assert.deepEqual(s.get('u1'), { flow: null, error: null })
})

test('clearInjuries: a failure goes back to an empty Describe with the error; a newer start voids a late result', async () => {
  const s = createRecoveryStore(() => mkStorage() as never)
  await s.clearInjuries('u1', async () => { throw new Error('Delete failed') })
  assert.deepEqual(s.get('u1'), { flow: { step: 'describe', text: '' }, error: 'Delete failed' })
  const d = later<void>()
  const first = s.clearInjuries('u1', () => d.p)
  s.open('u1') // voids the running clear
  d.ok()
  await first
  assert.deepEqual(s.get('u1').flow, { step: 'describe', text: '' })
})
