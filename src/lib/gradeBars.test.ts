import assert from 'node:assert/strict'
import { test } from 'node:test'
import { barFill, gradeNumber, gradePosition, sharedMax, sortByGrade } from './gradeBars.ts'

test('sharedMax is the smallest top grade, default V10, at least V3', () => {
  assert.equal(sharedMax([{ max_grade: 'V13+' }, { max_grade: 'V11+' }, { max_grade: 'V10+' }]), 10)
  assert.equal(sharedMax([{ max_grade: 'V13+' }, { max_grade: 'V12' }]), 12)
  assert.equal(sharedMax([{}, { max_grade: null }]), 10)
  assert.equal(sharedMax(null), 10)
  assert.equal(sharedMax([{ max_grade: 'V1' }]), 3)
})
test('gradeNumber reads V grades only', () => {
  assert.equal(gradeNumber('V10+'), 10)
  assert.equal(gradeNumber('below V3'), null)
  assert.equal(gradeNumber(5), null)
})
test('barFill is on one scale V1..VX', () => {
  assert.equal(barFill('V1', 0, 10), 0)
  assert.equal(barFill('V5', 0, 9), 0.5)
  assert.equal(barFill('V5', 0.5, 9), 4.5 / 8)
  assert.equal(barFill('V12', 0.5, 10), 1) // above the scale end: full
  assert.equal(barFill('below V3', 0.5, 10), 0.5 / 9)
  assert.equal(barFill('??', 0, 10), 0)
  assert.equal(gradePosition('V10+', null), 10)
})
test('sortByGrade: lowest first, unrated last, stable', () => {
  const a = [{ n: 'a', g: 'V6' }, { n: 'b', g: null }, { n: 'c', g: 'below V3' }, { n: 'd', g: 'V6' }, { n: 'e', g: 'V3' }]
  assert.deepEqual(sortByGrade(a, (x) => x.g).map((x) => x.n), ['c', 'e', 'a', 'd', 'b'])
})

test('sharedMax prefers the backend scale_max_grade', () => {
  assert.equal(sharedMax([{ max_grade: 'V13+' }], 'V11+'), 11)
  assert.equal(sharedMax([{ max_grade: 'V13+' }], null), 13)
})
