/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SOUND_KEY, hasAudio, mutedFor, readSoundOn, writeSoundOn } from './sound.ts'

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

test('readSoundOn: on by default; only a remembered mute turns it off', () => {
  const g = globalThis as { localStorage?: unknown }
  const old = g.localStorage
  try {
    g.localStorage = undefined // no storage (blocked): on
    assert.equal(readSoundOn(), true)
    const m = new Map<string, string>()
    g.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
    assert.equal(readSoundOn(), true) // unset
    writeSoundOn(false)
    assert.equal(m.get(SOUND_KEY), '0')
    assert.equal(readSoundOn(), false)
    writeSoundOn(true)
    assert.equal(readSoundOn(), true)
  } finally {
    g.localStorage = old
  }
})
