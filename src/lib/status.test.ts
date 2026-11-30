/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { appState, progressPct, worstState } from './status.ts'

test('appState: uploaded reads Analyzing (no Start), ready Analyzed', () => {
  assert.equal(appState('uploaded'), 'analyzing')
  assert.equal(appState('analyzing'), 'analyzing')
  assert.equal(appState('ready'), 'analyzed')
  assert.equal(appState('failed'), 'failed')
  assert.equal(appState('something_new'), 'analyzing')
})

test('worstState: failed > uploading > analyzing > analyzed', () => {
  assert.equal(worstState(['analyzed', 'analyzing']), 'analyzing')
  assert.equal(worstState(['analyzed', 'uploading', 'analyzing']), 'uploading')
  assert.equal(worstState(['analyzed', 'failed', 'uploading']), 'failed')
  assert.equal(worstState(['analyzed']), 'analyzed')
  assert.equal(worstState([]), 'analyzed')
})

test('progressPct clamps and rounds; null when missing', () => {
  assert.equal(progressPct(42.4), 42)
  assert.equal(progressPct(140), 100)
  assert.equal(progressPct(null), null)
  assert.equal(progressPct(undefined), null)
  assert.equal(progressPct(0), null) // old rows stay 0: no real number
})
