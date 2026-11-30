/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ResultJson } from './types'
import { cleanGroupName, forDisplay, isPrivateOther, pickTargetClip, suggestGroups } from './groups.ts'

const min = 60 * 1000

test('suggestGroups splits at gaps of 15 minutes or more, in time order', () => {
  const items = [
    { key: 'c', capturedAt: 40 * min },
    { key: 'a', capturedAt: 0 },
    { key: 'b', capturedAt: 5 * min },
    { key: 'd', capturedAt: 50 * min },
  ]
  assert.deepEqual(suggestGroups(items), [['a', 'b'], ['c', 'd']])
  assert.deepEqual(suggestGroups(items, 60 * min), [['a', 'b', 'c', 'd']])
  assert.deepEqual(suggestGroups([]), [])
})

test('suggestGroups chains: each gap is measured from the previous video', () => {
  const items = [0, 10, 20, 30].map((m, i) => ({ key: String(i), capturedAt: m * min }))
  assert.deepEqual(suggestGroups(items), [['0', '1', '2', '3']])
})

test('pickTargetClip prefers an attempt that shows the user', () => {
  assert.equal(
    pickTargetClip([
      { key: 's', outcome: 'send', isMe: true },
      { key: 'o', outcome: 'attempt', isMe: false },
      { key: 'm', outcome: 'attempt', isMe: true },
    ]),
    'm',
  )
  assert.equal(pickTargetClip([{ key: 's', outcome: 'send', isMe: true }, { key: 'o', outcome: 'attempt', isMe: false }]), 'o')
  assert.equal(pickTargetClip([{ key: 's', outcome: 'send', isMe: true }]), 's')
  assert.equal(pickTargetClip([]), null)
})

test('cleanGroupName trims, caps at 80, empty is null', () => {
  assert.equal(cleanGroupName('  The blue one '), 'The blue one')
  assert.equal(cleanGroupName('   '), null)
  assert.equal(cleanGroupName('x'.repeat(100))?.length, 80)
})

test('isPrivateOther: not me, or a saved public post', () => {
  assert.equal(isPrivateOther({ is_me: true, source: 'own' }), false)
  assert.equal(isPrivateOther({}), false)
  assert.equal(isPrivateOther({ is_me: false, source: 'own' }), true)
  assert.equal(isPrivateOther({ is_me: true, source: 'public' }), true)
})

test('forDisplay hides fall, ghost and tips on a send only', () => {
  const base = {
    fall: { time: 3 },
    cues: [{ title: 't' }],
    ghosts: [{ label: 'g' }],
    attempts: [{ index: 0, fall: { time: 3 }, cues: [{ title: 't' }] }],
  } as unknown as ResultJson
  assert.equal(forDisplay(base), base)
  assert.equal(forDisplay({ ...base, outcome: 'attempt' }).cues.length, 1)
  const s = forDisplay({ ...base, outcome: 'send' })
  assert.equal(s.fall, null)
  assert.deepEqual(s.cues, [])
  assert.deepEqual(s.ghosts, [])
  assert.equal(s.attempts?.[0].fall, null)
  assert.deepEqual(s.attempts?.[0].cues, [])
})
