import test from 'node:test'
import assert from 'node:assert/strict'
import { areaProgress, areaProgresses, bandProgress } from './ringProgress.ts'
import { rankUps } from './rankUp.ts'

const sg = (o: object) => ({ test: 'pullups_max', value: 8, grade: 'V4', percentile: 50, gap: false, target_for_your_grade: null, next_grade: 'V5', next_target: 12, grade_floor: 6, ...o }) as never
const area = (o: object = {}) => ({ area: 'general', weight: 1, grade: 'V4', score: 2, tests: ['pullups_max', 'pullup_1rm_added_kg'], ...o }) as never

test('bandProgress: inside the band, clamped, top grade full', () => {
  assert.equal(Math.round(bandProgress(sg({}))! * 100), 33) // (8-6)/(12-6)
  assert.equal(bandProgress(sg({ value: 3 })), 0) // below the floor never goes negative
  assert.equal(bandProgress(sg({ value: 99 })), 1)
  assert.equal(bandProgress(sg({ next_grade: null, next_target: null })), 1)
  assert.equal(bandProgress(sg({ next_grade: undefined })), null)
  assert.equal(bandProgress(sg({ next_target: null })), null)
  assert.equal(bandProgress(sg({ test: 'campus_level', value: 2, next_target: '1-3-5', grade_floor: 2 })), 0) // a step
  assert.equal(bandProgress(sg({ test: 'pullup_1rm_added_kg', value: 1.3, next_target: 1.5, grade_floor: 1.2 }))!.toFixed(2), '0.33')
  assert.equal(bandProgress(sg({ test: 'pullup_1rm_added_kg', value: 1.25, next_target: 1.5, grade_floor: undefined })), 0.5) // from 0 added
})

test('areaProgress: backend progress first, else the mean over the area tests with a value', () => {
  assert.equal(areaProgress(area({ progress: 0.7 }), []), 0.7)
  assert.equal(areaProgress(area({ progress: 3 }), []), 1)
  const rows = [sg({}), sg({ test: 'pullup_1rm_added_kg', value: 1.35, next_target: 1.5, grade_floor: 1.2 }), sg({ test: 'campus_level', value: 1, next_target: '1-2-3', grade_floor: 1 })]
  assert.equal(areaProgress(area(), rows)!.toFixed(2), '0.42') // (0.333 + 0.5) / 2; campus is not in this area
  assert.equal(areaProgress(area(), []), null)
  assert.deepEqual(areaProgresses({ areas: [area({ progress: 0.2 }), area({ area: 'max', tests: ['x'] })] } as never, []), { general: 0.2 })
})

test('rankUps carries the ring fills before and after', () => {
  const ups = rankUps({ general: 'V4' }, { general: 'V5' }, null, { before: { general: 0.9 }, after: { general: 0.1 } })
  assert.deepEqual(ups, [{ area: 'general', from: 'V4', to: 'V5', fromFill: 0.9, toFill: 0.1 }])
  assert.deepEqual(rankUps({ general: 'V4' }, { general: 'V5' }), [{ area: 'general', from: 'V4', to: 'V5' }])
})
