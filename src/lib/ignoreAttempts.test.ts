/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { IGNORE_ATTEMPTS_HELP, ignoreFrom, waitingForRebuild } from './ignoreAttempts.ts'

test('ignoreFrom: default ON; only a real boolean changes it', () => {
  assert.equal(ignoreFrom(undefined), true) // column missing
  assert.equal(ignoreFrom(null), true)
  assert.equal(ignoreFrom('false'), true)
  assert.equal(ignoreFrom(true), true)
  assert.equal(ignoreFrom(false), false)
})

test('waitingForRebuild: from a save until a newer plan row arrives', () => {
  assert.equal(waitingForRebuild(null, 'a'), false)
  assert.equal(waitingForRebuild('a', 'a'), true)
  assert.equal(waitingForRebuild('a', 'b'), false)
})

test('help text is the agreed line', () => {
  assert.equal(IGNORE_ATTEMPTS_HELP, 'Your plan skips feedback from your recent videos. Turn off to let recent video feedback shape the drills.')
})
