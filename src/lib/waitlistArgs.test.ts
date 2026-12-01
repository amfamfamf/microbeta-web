/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cleanName, joinArgs, NAME_MAX } from './waitlistArgs.ts'

test('cleanName: trimmed, spaces collapsed, at most 80 characters, empty = null', () => {
  assert.equal(cleanName('  Alex   Fong '), 'Alex Fong')
  assert.equal(cleanName('   '), null)
  assert.equal(cleanName(''), null)
  assert.equal(cleanName('x'.repeat(100))!.length, NAME_MAX)
  assert.equal(cleanName('Jo' + ' '.repeat(10) + 'Ann'), 'Jo Ann')
})

test('joinArgs: p_name only when there is a name', () => {
  assert.deepEqual(joinArgs('a@b.co', '+14155550100', 'homepage', null), { p_email: 'a@b.co', p_phone: '+14155550100', p_source: 'homepage' })
  assert.deepEqual(joinArgs('a@b.co', '+14155550100', 'feed_end', 'Sam'), {
    p_email: 'a@b.co',
    p_phone: '+14155550100',
    p_source: 'feed_end',
    p_name: 'Sam',
  })
})
