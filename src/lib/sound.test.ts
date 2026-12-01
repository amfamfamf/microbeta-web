/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hasAudio, mutedFor } from './sound.ts'

test('mutedFor: only a signed-in page with sound turned on plays sound, and only the current clip', () => {
  assert.equal(mutedFor(true, true, true), false)
  // Share page and demo (no sound button): muted even when the viewer turned sound on elsewhere.
  assert.equal(mutedFor(false, true, true), true)
  assert.equal(mutedFor(true, false, true), true)
  assert.equal(mutedFor(true, true, false), true)
})

test('hasAudio: each browser signal; unknown shows the button', () => {
  assert.equal(hasAudio({ mozHasAudio: false, played: 0 }), false)
  assert.equal(hasAudio({ mozHasAudio: true, played: 0 }), true)
  assert.equal(hasAudio({ audioTracks: { length: 0 }, played: 0 }), false)
  assert.equal(hasAudio({ audioTracks: { length: 1 }, played: 0 }), true)
  assert.equal(hasAudio({ webkitAudioDecodedByteCount: 0, played: 0.4 }), null)
  assert.equal(hasAudio({ webkitAudioDecodedByteCount: 0, played: 1.2 }), false)
  assert.equal(hasAudio({ webkitAudioDecodedByteCount: 812, played: 0.2 }), true)
  assert.equal(hasAudio({ played: 5 }), null)
})
