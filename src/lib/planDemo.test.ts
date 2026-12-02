/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEMO_CLIMBERS, weekCounts } from './planDemo.ts'

// plan_rules: TRAIN_DAYS = {3: (1, 3, 5), 5: (1, 2, 4, 5, 6)}; sessions alternate climb, strength, climb, ...
const RULE_WEEK: Record<string, string[]> = {
  maya: ['climb', 'strength', 'rest', 'climb', 'strength', 'climb', 'rest'],
  sam: ['climb', 'rest', 'strength', 'rest', 'climb', 'rest', 'rest'],
}

test('each demo week is the week the plan rules build for that profile', () => {
  for (const c of DEMO_CLIMBERS) {
    assert.equal(c.week.length, 7)
    assert.deepEqual(c.week.map((x) => x.kind), RULE_WEEK[c.id], c.id)
    assert.deepEqual(c.week.map((x) => x.day), [1, 2, 3, 4, 5, 6, 7])
  }
})

test('the days-a-week row matches the week counts', () => {
  const maya = weekCounts(DEMO_CLIMBERS[0].week)
  assert.equal(DEMO_CLIMBERS[0].rows[0].so, `${maya.climb} climbing + ${maya.strength} strength days`)
  const sam = weekCounts(DEMO_CLIMBERS[1].week)
  assert.equal(DEMO_CLIMBERS[1].rows[0].so, `${sam.climb} climbing + ${sam.strength} strength day`)
})

test('no claim about goals; rest days never carry a "from" mark', () => {
  for (const c of DEMO_CLIMBERS) {
    assert.ok(!JSON.stringify(c).toLowerCase().includes('goal'))
    for (const day of c.week) if (day.kind === 'rest') assert.equal(day.from, null)
  }
})
