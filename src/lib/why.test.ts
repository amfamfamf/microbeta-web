/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { swapsFromDiff, whySections } from './why.ts'

const blk = (name: string) => ({ name, sets: 1 })
const sess = (day: number, names: string[]) => ({ day, kind: 'climb', title: 'T', minutes: 60, blocks: names.map(blk), note: '' })
const plan = (over: Record<string, unknown> = {}) =>
  ({ days_per_week: 3, sessions: [sess(1, ['Band wrist work', 'Lower-impact drills']), sess(2, [])], focus: [], strength: [], excluded: [], ...over }) as never
const inputs = { profile: { max_grade: 'V6', injuries: [{ title: 'Ring finger', status: 'current' }, { title: 'Right wrist', status: 'current' }] } }
const by = (s: ReturnType<typeof whySections>, k: string) => s.find((x) => x.key === k)!

test('order: attempts, limiters, injuries, climbing profile', () => {
  assert.deepEqual(whySections(plan(), inputs).map((s) => s.key), ['attempts', 'limiters', 'injuries', 'profile'])
})

test('no recent tips: the upload line and a ghost Upload video button', () => {
  const a = by(whySections(plan(), inputs), 'attempts')
  assert.match(a.text, /haven't uploaded any videos recently/)
  assert.deepEqual(a.cta, { label: 'Upload video', to: '/groups/new' })
})

test('limiters: BE structured data wins; the fallback uses the gap rows', () => {
  const s = whySections(plan({ why: { limiters: [{ area: 'general', label: 'pulling', added: ['Weighted pull-ups'] }, { area: 'max', label: 'finger strength', added: ['Hangboard'] }] } }), inputs)
  assert.equal(by(s, 'limiters').text, "Your physical limiters are pulling and finger strength, so we've added weighted pull-ups and hangboard to the plan.")
  const gap = whySections(plan({ strength: [{ test: 'pullup_1rm_added_kg', gap: true }, { test: 'finger_1rm_added_kg', gap: false }] }), inputs)
  assert.match(by(gap, 'limiters').text, /^1 of your 2 tests is below the target for your grade/)
  const ok = whySections(plan({ strength: [{ test: 'pullup_1rm_added_kg', gap: false }] }), inputs)
  assert.equal(by(ok, 'limiters').text, 'Your strength matches your grade, so the plan balances it.')
})

test('injuries: structured swaps, else a diff of the healed plan, else the plain sentence', () => {
  const swaps = whySections(plan({ why: { injuries: [{ title: 'Ring finger' }, { title: 'Right wrist' }, { title: 'Ankle' }], swaps: [{ from: 'Hangboard', to: 'Band wrist work' }, { from: 'Campusing', to: 'Lower-impact drills' }] } }), inputs)
  assert.equal(by(swaps, 'injuries').text, "Due to your ring finger, right wrist and ankle injuries, we've replaced hangboard and campusing exercises with band wrist work and lower-impact drills. Remember, the fastest way to progress is to not get reinjured!")
  const diff = plan({ without_injuries: { sessions: [sess(1, ['Hangboard', 'Campusing']), sess(2, [])] } })
  assert.deepEqual(swapsFromDiff(diff), { from: ['hangboard', 'campusing'], to: ['band wrist work', 'lower-impact drills'] })
  assert.match(by(whySections(diff, inputs), 'injuries').text, /we've replaced hangboard and campusing exercises with band wrist work and lower-impact drills/)
  assert.equal(by(whySections(plan(), inputs), 'injuries').text, 'Your plan avoids some exercises and lowers the intensity so your ring finger and right wrist can heal.')
})

test('no current injury: the general line, and the Edit injuries button stays', () => {
  const s = by(whySections(plan(), { profile: { max_grade: 'V6', injuries: [] } }), 'injuries')
  assert.match(s.text, /^The first rule of climbing progress/)
  assert.equal(s.cta?.label, 'Edit injuries')
})

test('climbing profile: grade and training days, with its button', () => {
  const p = by(whySections(plan(), inputs), 'profile')
  assert.equal(p.text, 'The plan is built for V6. This week has 2 training days.')
  assert.equal(p.cta?.label, 'Edit climbing profile')
})

test('BE v1.74 shapes: limiters without added, swaps whose to is null', () => {
  const lim = whySections(plan({ why: { limiters: [{ area: 'max', label: 'finger strength' }] } }), inputs)
  assert.equal(by(lim, 'limiters').text, 'Your physical limiters are finger strength, so the plan trains them.')
  const drop = whySections(plan({ why: { injuries: [{ injury_id: 'a', title: 'Ankle' }], swaps: [{ from: 'Campusing', to: null, injury_id: 'a' }] } }), inputs)
  assert.equal(by(drop, 'injuries').text, "Due to your ankle injuries, we've dropped campusing exercises. Remember, the fastest way to progress is to not get reinjured!")
  const empty = whySections(plan({ why: {} }), inputs)
  assert.match(by(empty, 'injuries').text, /^Your plan avoids some exercises/)
})

test('v1.82: the second focus is its own section after the limiters; ignored when the flag is off', () => {
  const limiters = [{ area: 'max', label: 'Finger strength', added: ['Max hangs'] }, { area: 'power', label: 'Power', added: ['Limit moves'], secondary: true }]
  const p = plan({ why: { limiters, injuries: [], swaps: [] } })
  const on = whySections(p, inputs as never, true)
  assert.deepEqual(on.map((s) => s.key).slice(0, 3), ['attempts', 'limiters', 'secondary'])
  assert.equal(on[2].title, 'Second focus')
  assert.match(on[2].text, /^Power is close behind, so about one session in three works on it: limit moves\.$/)
  assert.doesNotMatch(on[1].text, /power/i) // the first section names only the primary
  const off = whySections(p, inputs as never, false)
  assert.equal(off.some((s) => s.key === 'secondary'), false)
  assert.doesNotMatch(off[1].text, /power/i)
})
