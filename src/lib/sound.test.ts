/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hasAudio } from './sound.ts'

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
