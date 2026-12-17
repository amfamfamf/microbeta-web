/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { inviteFor } from './inviteGate.ts'

test('waitlist off: every signed-in user is invited, no check needed', () => {
  assert.equal(inviteFor(false, 'u1', 'u1:0', null), 'invited')
  assert.equal(inviteFor(false, 'u1', 'u1:0', { key: 'u1:0', state: 'not_invited' }), 'invited')
  assert.equal(inviteFor(false, undefined, 'undefined:0', null), 'unknown')
})

test('waitlist on: the check decides; a stale check counts as checking', () => {
  assert.equal(inviteFor(true, 'u1', 'u1:0', null), 'checking')
  assert.equal(inviteFor(true, 'u1', 'u1:0', { key: 'u1:0', state: 'not_invited' }), 'not_invited')
  assert.equal(inviteFor(true, 'u1', 'u1:1', { key: 'u1:0', state: 'invited' }), 'checking')
  assert.equal(inviteFor(true, undefined, 'undefined:0', null), 'unknown')
})
