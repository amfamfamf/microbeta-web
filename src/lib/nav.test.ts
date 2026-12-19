/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { activeTab, TABS } from './nav.ts'

test('four tabs in order: Video analysis, Training plan, Recovery, Profile', () => {
  assert.deepEqual(TABS.map((t) => t.label), ['Video analysis', 'Training plan', 'Recovery plan', 'Profile'])
})

test('activeTab: each page, upload under Video analysis, unknown pages none', () => {
  assert.equal(activeTab('/jobs'), 'climbs')
  assert.equal(activeTab('/groups/new'), 'climbs')
  assert.equal(activeTab('/plan'), 'plan')
  assert.equal(activeTab('/recovery'), 'recovery')
  assert.equal(activeTab('/account'), 'account')
  assert.equal(activeTab('/login'), null)
  assert.equal(activeTab('/'), null)
  assert.equal(activeTab('/planner'), null) // a prefix is not enough
})
