/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { areaGrades, gradeRank, rankStore, rankUps } from './rankUp.ts'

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
