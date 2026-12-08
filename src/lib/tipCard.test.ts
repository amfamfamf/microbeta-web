/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { happenedParts, isFourPart } from './tipCard.ts'

test('isFourPart needs both the rule and the check', () => {
  assert.equal(isFourPart({ whyRule: 'Feet hold.', check: 'Watch.' }), true)
  assert.equal(isFourPart({ whyRule: 'Feet hold.' }), false)
  assert.equal(isFourPart({ check: 'Watch.' }), false)
  assert.equal(isFourPart({ whyRule: ' ', check: 'Watch.' }), false)
  assert.equal(isFourPart({}), false)
})

test('happenedParts: At m:ss, lowercase first letter; time floors like fmtClock', () => {
  assert.deepEqual(happenedParts(33.4, 'Feet cut when the move did not need it'), {
    lead: 'At 0:33',
    rest: ', feet cut when the move did not need it',
  })
  assert.deepEqual(happenedParts(65, 'Hips out'), { lead: 'At 1:05', rest: ', hips out' })
  assert.equal(happenedParts(5, undefined), null)
  assert.equal(happenedParts(5, '  '), null)
})

test('tipPartList: order What happened, Do this, Why, Check; no issue skips the first; plain card is null', async () => {
  const { tipPartList } = await import('./tipCard.ts')
  const p = { text: 'Do it.', time: 33, issue: 'Feet cut.', whyRule: 'Rule.', check: 'Check.' }
  assert.deepEqual(tipPartList(p)?.map((x) => x.key), ['happened', 'do', 'why', 'check'])
  assert.deepEqual(tipPartList({ ...p, issue: undefined })?.map((x) => x.key), ['do', 'why', 'check'])
  assert.equal(tipPartList({ ...p, check: undefined }), null)
  assert.equal(tipPartList({ ...p, time: null }), null)
})
