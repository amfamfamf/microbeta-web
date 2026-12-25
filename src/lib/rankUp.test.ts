/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gradesWithOverall, areaGrades, areaPercentiles, gradeRank, rankLine, rankStore, rankUps, validPct } from './rankUp.ts'

test('gradeRank orders below V3 < V3 < V9 < V10 < V10+', () => {
  assert.ok(gradeRank('below V3')! < gradeRank('V3')!)
  assert.ok(gradeRank('V9')! < gradeRank('V10')!)
  assert.ok(gradeRank('V10')! < gradeRank('V10+')!)
  assert.equal(gradeRank('??'), null)
})

test('rankUps: only increases; not decreases, unchanged, or first-ever entries', () => {
  const prev = { general: 'V6', max: 'V4', power: 'V5', power_endurance: 'below V3' }
  const next = { general: 'V7', max: 'V3', power: 'V5', power_endurance: 'V3', extra: 'V5' }
  assert.deepEqual(rankUps(prev, next), [
    { area: 'general', from: 'V6', to: 'V7' },
    { area: 'power_endurance', from: 'below V3', to: 'V3' },
  ])
})

test('rankUps: nothing before or after means nothing to show', () => {
  assert.deepEqual(rankUps(null, { general: 'V7' }), [])
  assert.deepEqual(rankUps({ general: 'V6' }, undefined), [])
  assert.deepEqual(rankUps({}, { general: 'V7' }), [])
  assert.deepEqual(rankUps({ general: 'V6' }, { general: 'V6' }), [])
})

test('areaGrades and the queue store', () => {
  assert.deepEqual(areaGrades({ areas: [{ area: 'general', grade: 'V6' }] }), { general: 'V6' })
  assert.deepEqual(areaGrades(null), {})
  let n = 0
  const off = rankStore.subscribe(() => n++)
  rankStore.push([])
  assert.equal(n, 0)
  rankStore.push([{ area: 'general', from: 'V6', to: 'V7' }])
  assert.equal(rankStore.get().length, 1)
  rankStore.clear()
  assert.equal(rankStore.get().length, 0)
  assert.equal(n, 2)
  off()
})

test('percentile: only a real 0-100 number is carried; the line falls back to the grade', () => {
  assert.equal(validPct(72.4), true)
  for (const bad of [null, undefined, NaN, -1, 101, '72']) assert.equal(validPct(bad), false)
  const ups = rankUps({ general: 'V6', max: 'V3' }, { general: 'V7', max: 'V4' }, { general: 72.4, max: 150 })
  assert.equal(ups[0].percentile, 72.4)
  assert.equal(ups[1].percentile, undefined)
  assert.equal(rankLine('Pulling strength', 'V7', 72.4), "You're mogging 72% of climbers.")
  assert.equal(rankLine('Pulling strength', 'V7', undefined), 'Pulling strength is now V7')
  assert.deepEqual(areaPercentiles({ areas: [{ area: 'general', percentile: 40 }, { area: 'max', percentile: null }, { area: 'power' }] }), { general: 40 })
})

test('grades past V10 (v1.79 bands up to V13+) rank in order', () => {
  assert.equal(gradeRank('V12'), 12)
  assert.equal(gradeRank('V13+'), 13.5)
  assert.deepEqual(rankUps({ max: 'V12' }, { max: 'V13+' }), [{ area: 'max', from: 'V12', to: 'V13+' }])
  assert.deepEqual(rankUps({ max: 'V13+' }, { max: 'V12' }), [])
})

test('overall boulder grade ranks up last, after the areas', () => {
  const prev = gradesWithOverall({ grade: 'V5', areas: [{ area: 'general', grade: 'V5' }, { area: 'max', grade: 'V6' }] })
  const next = gradesWithOverall({ grade: 'V6', areas: [{ area: 'general', grade: 'V6' }, { area: 'max', grade: 'V7' }] })
  assert.deepEqual(rankUps(prev, next).map((u) => u.area), ['general', 'max', 'overall'])
  assert.deepEqual(gradesWithOverall({ areas: [] }), {})
  assert.deepEqual(rankUps(prev, gradesWithOverall({ grade: 'V5', areas: [{ area: 'general', grade: 'V5' }, { area: 'max', grade: 'V6' }] })), [])
})

test('rankUps (v1.97): the old board `tension` grade is never compared with the new core `tension`; a new key is no rank-up', () => {
  // Before v1.97 `tension` was the board grade (V4). After it, `tension` is core and the board grade lives in `board`.
  const prev = { max: 'V4', general: 'V5', tension: 'V4' }
  // Same key, lower or equal: nothing. A new `board` key (missing in prev) never counts as a rank-up.
  assert.deepEqual(rankUps(prev, { max: 'V4', general: 'V5', tension: 'V3', board: 'V6' }), [])
  // A core tension that is higher than the old board grade IS a same-key increase (only the cache prefix keeps the old value from being used).
  assert.deepEqual(rankUps(prev, { max: 'V4', general: 'V5', tension: 'V5' }), [{ area: 'tension', from: 'V4', to: 'V5' }])
})

test('rankUps (v1.97): a missing key is not a drop and an unrated area counts as nothing, not zero', () => {
  const next = areaGrades({ areas: [{ area: 'max', grade: 'V4' }] })
  assert.deepEqual(next, { max: 'V4' })
  assert.deepEqual(rankUps({ max: 'V4', board: 'V6' }, next), [])
  // Rated later: the first time an area appears there is nothing to compare, so no animation.
  assert.deepEqual(rankUps(next, { max: 'V4', board: 'V6' }), [])
})
