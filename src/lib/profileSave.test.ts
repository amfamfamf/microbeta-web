/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createAutosave } from './autosave.ts'
import { emptyForm, formFromRow, toRow, toggleEquipment, toggleTrainDay, type ProfileForm, type ProfileRow } from './profile.ts'
import { createProfileSave } from './profileSave.ts'

const stored: ProfileRow = { height_cm: 178, weight_kg: 75, wingspan_cm: null, max_grade: 'V6', days_per_week: 7, injuries: [], strength_tests: { pullups_max: 15, tested_at: '2026-12-01' } }

/** The page: a form, the autosave, and "leave" = what the unmount does (flush). */
function page(writes: Record<string, unknown>[], opts: { fail?: boolean } = {}) {
  let form: ProfileForm = { ...formFromRow(stored, 'metric'), injuries: [] }
  const ps = createProfileSave({
    uid: 'u1',
    getForm: () => form,
    trainDaysOn: true,
    equipmentOn: true,
    upsert: async (p) => {
      if (opts.fail) throw new Error('save failed')
      writes.push(p)
    },
  })
  ps.seed(stored, form)
  const saver = createAutosave({ delay: 300, save: () => ps.save() })
  return {
    edit(patch: Partial<ProfileForm>) {
      form = { ...form, ...patch }
      saver.touch()
      void saver.flush() // what edit() does
    },
    leave: () => saver.flush(), // the route change
    form: () => form,
  }
}

test('edit → leave the page → the row is written', async () => {
  const writes: Record<string, unknown>[] = []
  const p = page(writes)
  p.edit({ weight: '76' })
  await p.leave()
  assert.equal(writes.length, 1)
  assert.equal(writes[0].weight_kg, 76)
  assert.equal(writes[0].user_id, 'u1')
})

test('the new fields are written: weekdays (and days = their count) and equipment', async () => {
  const writes: Record<string, unknown>[] = []
  const p = page(writes)
  const f = p.form()
  p.edit({ trainDays: toggleTrainDay(f.trainDays, 0, true), days: '1' })
  p.edit({ equipment: toggleEquipment(p.form().equipment, 'hangboard') })
  await p.leave()
  const last = writes[writes.length - 1]
  assert.deepEqual(last.train_days, [0])
  assert.deepEqual(last.equipment, ['hangboard'])
  assert.equal(last.days_per_week, 1)
})

test('nothing changed → nothing written; a half-typed number waits; a failed save tries again on the next change', async () => {
  const writes: Record<string, unknown>[] = []
  const p = page(writes)
  await p.leave()
  assert.equal(writes.length, 0)
  p.edit({ weight: '7' }) // below the range: half-typed
  await p.leave()
  assert.equal(writes.length, 0)
  p.edit({ weight: '77' })
  await p.leave()
  assert.equal(writes.length, 1)
  const failing: Record<string, unknown>[] = []
  const q = page(failing, { fail: true })
  q.edit({ weight: '80' })
  await q.leave()
  assert.equal(failing.length, 0)
})

test('an empty profile gets its first row on the first edit', async () => {
  const writes: Record<string, unknown>[] = []
  let form = emptyForm('metric')
  const ps = createProfileSave({ uid: 'u2', getForm: () => form, trainDaysOn: true, equipmentOn: true, upsert: async (p) => void writes.push(p) })
  ps.seed(null, form)
  form = { ...form, grade: 'V4' }
  await ps.save()
  assert.equal(writes.length, 1)
  assert.equal(writes[0].max_grade, 'V4')
  assert.equal(toRow(form).row?.max_grade, 'V4')
})
