/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { activeTab, tabIndex, TABS } from './nav.ts'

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

test('tabIndex: the bubble slot comes from the route', () => {
  assert.equal(tabIndex('/jobs'), 0)
  assert.equal(tabIndex('/groups/new'), 0)
  assert.equal(tabIndex('/plan'), 1)
  assert.equal(tabIndex('/recovery'), 2)
  assert.equal(tabIndex('/account/about'), 3)
  assert.equal(tabIndex('/jobs/abc'), 0)
  assert.equal(tabIndex('/somewhere-else'), -1)
})
