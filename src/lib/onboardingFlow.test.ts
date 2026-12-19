/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { advance, answer, back, canGoBack, canSkip, finishedFlow, flowFromServer, flowToServer, initialFlow, mergeFlow, isAboutComplete, landing, parseFlow, serializeFlow, skip, STEPS, strengthsSkipped, type FlowState } from './onboardingFlow.ts'
import { loadFlow, saveFlow } from './onboardingFlowStore.ts'

const upTo = (n: number): FlowState => {
  let s = initialFlow()
  for (let i = 0; i < n; i++) s = advance(s)
  return s
}

test('starts on the intro, no back button', () => {
  const s = initialFlow()
  assert.equal(s.step, 'intro')
  assert.equal(canGoBack(s), false)
  assert.equal(s.done, false)
})

test('continue walks the 7 steps in order and records them done', () => {
  let s = initialFlow()
  const seen = [s.step]
  while (s.step !== 'injured') {
    s = advance(s)
    seen.push(s.step)
  }
  assert.deepEqual(seen, [...STEPS])
  assert.equal(s.status.intro, 'done')
  assert.equal(s.status['learn-injuries'], 'done')
  // Continue on the last step does nothing: only an answer ends the flow.
  assert.deepEqual(advance(s), s)
})

test('back goes one screen earlier and keeps what was recorded', () => {
  const s = upTo(3)
  assert.equal(s.step, 'strengths')
  const b = back(s)
  assert.equal(b.step, 'learn-strength')
  assert.equal(b.status.about, 'done')
  assert.equal(back(initialFlow()).step, 'intro')
})

test('only Strengths and Injuries education can be skipped', () => {
  for (let i = 0; i < STEPS.length; i++) {
    const s = upTo(i)
    assert.equal(canSkip(s), s.step === 'strengths' || s.step === 'learn-injuries', s.step)
  }
  const intro = initialFlow()
  assert.deepEqual(skip(intro), intro)
  const sk = skip(upTo(3))
  assert.equal(sk.step, 'payoff')
  assert.equal(sk.status.strengths, 'skipped')
  assert.equal(strengthsSkipped(sk), true)
  assert.equal(skip(upTo(5)).step, 'injured')
})

test('going back then continuing replaces a skip with done', () => {
  let s = skip(upTo(3))
  s = back(s)
  assert.equal(s.step, 'strengths')
  s = advance(s)
  assert.equal(s.status.strengths, 'done')
  assert.equal(strengthsSkipped(s), false)
})

test('the answer ends the flow and picks the landing page', () => {
  const last = upTo(6)
  assert.equal(last.step, 'injured')
  const yes = answer(last, true)
  assert.equal(yes.done, true)
  assert.equal(yes.injured, true)
  assert.equal(landing(true), '/recovery')
  assert.equal(landing(false), '/plan')
  assert.equal(answer(last, false).injured, false)
  // An answer from another step is ignored.
  assert.equal(answer(upTo(2), true).done, false)
  // A finished flow does not move.
  assert.deepEqual(advance(yes), yes)
  assert.equal(canGoBack(yes), false)
})

test('serialize and parse round-trip (resume)', () => {
  const s = skip(upTo(3))
  assert.deepEqual(parseFlow(serializeFlow(s)), s)
})

test('parse survives junk', () => {
  for (const raw of [null, undefined, '', 'nope', '[]', '{"step":"zzz","status":{"x":"done","about":"maybe"},"injured":"yes","done":"true"}']) {
    const s = parseFlow(raw)
    assert.equal(s.step, 'intro')
    assert.deepEqual(s.status, {})
    assert.equal(s.injured, null)
    assert.equal(s.done, false)
  }
})

test('local store: per user, missing is null, survives a throwing storage', () => {
  const m = new Map<string, string>()
  const st = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
  assert.equal(loadFlow('a', st), null)
  const s = upTo(2)
  saveFlow('a', s, st)
  assert.deepEqual(loadFlow('a', st), s)
  assert.equal(loadFlow('b', st), null)
  const bad = {
    getItem: () => {
      throw new Error('x')
    },
    setItem: () => {
      throw new Error('x')
    },
  }
  assert.equal(loadFlow('a', bad), null)
  assert.doesNotThrow(() => saveFlow('a', s, bad))
})

test('an existing climber has a finished flow', () => {
  const f = finishedFlow()
  assert.equal(f.done, true)
  assert.equal(canGoBack(f), false)
})

test('About you complete: grade, training days, height, weight, sex; equipment does not count', () => {
  const full = { max_grade: 'V5', days_per_week: 3, train_days: [0, 2], height_cm: 178, weight_kg: 70, sex: 'male' as const }
  assert.equal(isAboutComplete(full, true), true)
  for (const patch of [{ max_grade: null }, { train_days: [] }, { height_cm: null }, { weight_kg: null }, { sex: null }]) assert.equal(isAboutComplete({ ...full, ...patch }, true), false)
  assert.equal(isAboutComplete({ ...full, train_days: [], days_per_week: 3 }, false), true)
  assert.equal(isAboutComplete(null, true), false)
})

test('server flow: empty gives null, a step gives a resumable flow, an injured answer means done', () => {
  assert.equal(flowFromServer({ step: null, status: {}, injured: null }), null)
  assert.equal(flowFromServer(null), null)
  const mid = flowFromServer({ step: 'strengths', status: { intro: 'done', about: 'done', bogus: 'done' }, injured: null })
  assert.equal(mid?.step, 'strengths')
  assert.deepEqual(mid?.status, { intro: 'done', about: 'done' })
  assert.equal(mid?.done, false)
  assert.equal(flowFromServer({ step: 'injured', status: {}, injured: false })?.done, true)
  assert.deepEqual(flowToServer(upTo(2)), { step: 'learn-strength', status: { intro: 'done', about: 'done' }, injured: null })
})

test('merge: finished wins, then the further step, a tie keeps local', () => {
  const a = upTo(1)
  const b = upTo(3)
  assert.equal(mergeFlow(a, b), b)
  assert.equal(mergeFlow(b, a), b)
  assert.equal(mergeFlow(a, null), a)
  const fin = answer(upTo(6), true)
  assert.equal(mergeFlow(b, fin), fin)
  assert.equal(mergeFlow(fin, b), fin)
  const t = upTo(3)
  assert.equal(mergeFlow(b, t), b)
})
