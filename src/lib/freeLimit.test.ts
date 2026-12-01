/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { limitMessage } from './freeLimit.ts'

test('free limit shows the server message; unverified email has its own line; others: null', () => {
  assert.equal(limitMessage('free_limit', 'You used your 60 free videos.'), 'You used your 60 free videos.')
  assert.equal(limitMessage('free_limit', undefined), 'You have used your free videos. Contact the owner for more.')
  assert.equal(limitMessage('email_not_verified', undefined), 'Confirm your email address first, then try again.')
  assert.equal(limitMessage('not_invited', 'x'), null)
  assert.equal(limitMessage(undefined, undefined), null)
})
