import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cleanNote, NOTE_MAX, noteState } from './planNote.ts'

test('cleanNote trims and normalises line breaks', () => {
  assert.equal(cleanNote('  a\r\nb \n\n'), 'a\nb')
})
test('noteState: counter, limit, dirty', () => {
  assert.deepEqual(noteState('', ''), { count: 0, over: false, dirty: false, canSave: false })
  assert.equal(noteState('hi', '').canSave, true)
  assert.equal(noteState('hi ', 'hi').canSave, false) // only outer spaces differ
  assert.equal(noteState('', 'old').canSave, true) // clearing a note is a save
  const long = 'x'.repeat(NOTE_MAX + 1)
  assert.deepEqual(noteState(long, ''), { count: NOTE_MAX + 1, over: true, dirty: true, canSave: false })
  assert.equal(noteState('x'.repeat(NOTE_MAX), '').canSave, true)
})
