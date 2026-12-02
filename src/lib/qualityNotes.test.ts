/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { qualityNotes } from './qualityNotes.ts'
import type { QualityReport } from './types'

test('qualityNotes: every check with a message, ok or not, message then tip', () => {
  const q = {
    passed: true,
    checks: [
      { id: 'frame_rate', ok: true, message: null, tip: null },
      { id: 'target_hold', ok: true, message: 'Your hands reach the top of the frame at 0:01.5.', tip: 'Tilt the phone up.' },
      { id: 'full_body', ok: false, message: 'We could not find a climber in this video.', tip: ' ' },
    ],
  } as QualityReport
  assert.deepEqual(qualityNotes(q), [
    { id: 'target_hold', message: 'Your hands reach the top of the frame at 0:01.5.', tip: 'Tilt the phone up.' },
    { id: 'full_body', message: 'We could not find a climber in this video.', tip: null },
  ])
})

test('qualityNotes: no report or no checks → none', () => {
  assert.deepEqual(qualityNotes(null), [])
  assert.deepEqual(qualityNotes(undefined), [])
  assert.deepEqual(qualityNotes({ passed: true, checks: [] }), [])
})
