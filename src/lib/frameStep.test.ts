/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { frameStepDir, stepTime } from './frameStep.ts'

const key = (k: string, p: Record<string, boolean> = {}) => ({
  key: k, defaultPrevented: false, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, ...p,
})

test('stepTime moves 2 frames at the clip fps', () => {
  assert.equal(stepTime(1, 1, 30, 10), 1 + 2 / 30)
  assert.equal(stepTime(1, -1, 60, 10), 1 - 2 / 60)
})
test('stepTime falls back to 30 fps', () => {
  assert.equal(stepTime(1, 1, 0, 10), 1 + 2 / 30)
  assert.equal(stepTime(1, 1, NaN, 10), 1 + 2 / 30)
})
test('stepTime clamps to 0 and the duration', () => {
  assert.equal(stepTime(0.01, -1, 30, 10), 0)
  assert.equal(stepTime(9.99, 1, 30, 10), 10)
  assert.equal(stepTime(5, 1, 30, 0), 0)
})
test('frameStepDir maps plain arrows', () => {
  assert.equal(frameStepDir(key('ArrowLeft'), null, false), -1)
  assert.equal(frameStepDir(key('ArrowRight'), { tagName: 'DIV' }, false), 1)
  assert.equal(frameStepDir(key('a'), null, false), 0)
})
test('frameStepDir ignores modifiers, handled keys and dialogs', () => {
  assert.equal(frameStepDir(key('ArrowLeft', { shiftKey: true }), null, false), 0)
  assert.equal(frameStepDir(key('ArrowLeft', { metaKey: true }), null, false), 0)
  assert.equal(frameStepDir(key('ArrowLeft', { defaultPrevented: true }), null, false), 0)
  assert.equal(frameStepDir(key('ArrowRight'), null, true), 0)
})
test('frameStepDir ignores inputs, editables and the scrubber', () => {
  assert.equal(frameStepDir(key('ArrowLeft'), { tagName: 'INPUT' }, false), 0)
  assert.equal(frameStepDir(key('ArrowLeft'), { tagName: 'textarea' }, false), 0)
  assert.equal(frameStepDir(key('ArrowLeft'), { tagName: 'DIV', isContentEditable: true }, false), 0)
  assert.equal(frameStepDir(key('ArrowLeft'), { tagName: 'DIV', closest: () => ({}) }, false), 0)
})
