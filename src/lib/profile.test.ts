/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { emptyForm, formFromRow, GRADES, newInjury, switchUnits, toRow, type ProfileRow } from './profile.ts'

const row: ProfileRow = {
  height_cm: 178,
  weight_kg: 70,
  wingspan_cm: 183,
  max_grade: 'V5',
  days_per_week: 3,
  injuries: [{ area: 'finger', side: 'left', status: 'current', severity: 'mild', note: null }],
  strength_tests: { pullups_max: 10, tested_at: '2026-11-01' },
}

test('grades: VB, V0..V17', () => {
  assert.equal(GRADES[0], 'VB')
  assert.equal(GRADES.at(-1), 'V17')
  assert.equal(GRADES.length, 19)
})

test('row → form → row, metric and imperial', () => {
  const m = formFromRow(row, 'metric')
  assert.deepEqual([m.height, m.weight, m.wingspan], ['178', '70', '183'])
  assert.deepEqual(toRow(m, '2026-12-01').row, row)
  const i = formFromRow(row, 'imperial')
  assert.deepEqual([i.height, i.heightIn, i.weight], ['5', '10', '154.3'])
  const back = toRow(i, '2026-12-01').row!
  assert.equal(back.height_cm, 178)
  assert.equal(back.weight_kg, 70)
  assert.equal(back.wingspan_cm, 183)
})

test('switching units keeps the values (and keeps half-typed text)', () => {
  const f = switchUnits({ ...emptyForm('metric'), height: '170', weight: '60', hang: '-10' }, 'imperial')
  assert.deepEqual([f.height, f.heightIn, f.weight, f.hang], ['5', '7', '132.3', '-22'])
  assert.equal(switchUnits({ ...emptyForm('metric'), height: 'abc' }, 'imperial').height, 'abc')
})

test('empty form is a valid, empty profile', () => {
  assert.deepEqual(toRow(emptyForm()).row, {
    height_cm: null, weight_kg: null, wingspan_cm: null, max_grade: null, days_per_week: null, injuries: [], strength_tests: null,
  })
})

test('out of range and bad input give a message per field', () => {
  const { row: r, errors } = toRow(
    { ...emptyForm('metric'), height: '90', weight: 'x', pullups: '2.5', lockoff: '200', testedAt: '2999-01-01', injuries: [{ ...newInjury(), note: 'n'.repeat(201) }] },
    '2026-12-01',
  )
  assert.equal(r, null)
  assert.deepEqual(Object.keys(errors).sort(), ['height', 'lockoff', 'note0', 'pullups', 'testedAt', 'weight'])
  assert.equal(errors.height, 'Enter 100–230 cm.')
  assert.equal(toRow({ ...emptyForm('imperial'), height: '2' }).errors.height, 'Enter 3 ft 3 in to 7 ft 7 in.')
})

test('injury notes are trimmed; empty note → null', () => {
  const r = toRow({ ...emptyForm(), injuries: [{ ...newInjury(), note: '  sore  ' }, { ...newInjury(), note: '' }] }).row!
  assert.deepEqual(r.injuries.map((j) => j.note), ['sore', null])
})
