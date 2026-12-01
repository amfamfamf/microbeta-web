/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cardContent, cardSize, wrapLines } from './shareCard.ts'
import type { ResultJson } from './types'

const f = { fps: 30, keypoints: new Array(300).fill(null), width: 720, height: 1280 }
const base = { cues: [], fall: null, outcome: 'attempt' } as unknown as ResultJson

test('card shows the top tip at its moment', () => {
  const r = { ...base, cues: [{ title: 'Keep your hips in', text: 'Your hips swung out.', time: 4.2 }] } as unknown as ResultJson
  assert.deepEqual(cardContent(r, f), { title: 'Keep your hips in', text: 'Your hips swung out.', time: 4.2 })
})

test('a send says Sent. at the middle; no tips and no reason: Climb analyzed', () => {
  assert.deepEqual(cardContent({ ...base, outcome: 'send' } as ResultJson, f), { title: 'Sent.', text: 'Analyzed by Sendsei.', time: 5 })
  assert.equal(cardContent(base, f).title, 'Climb analyzed')
})

test('no tips: the fall reason at the fall', () => {
  const r = { ...base, fall: { kind: 'swing_off', kind_confidence: 0.8, time: 3, evidence: [] } } as unknown as ResultJson
  assert.deepEqual(cardContent(r, f), { title: 'Swung off', text: 'Why you fell, from your video.', time: 3 })
})

test('wrapLines: greedy, at most N lines, ellipsis when cut', () => {
  const m = (s: string) => s.length // 1 px per char
  assert.deepEqual(wrapLines('aa bb cc dd', 5, m, 3), ['aa bb', 'cc dd'])
  assert.deepEqual(wrapLines('aa bb cc dd ee ff', 5, m, 2), ['aa bb', 'cc…'])
  assert.deepEqual(wrapLines('', 5, m, 2), [])
})

test('card size follows the video, 1080 wide, capped at 1920 tall', () => {
  assert.deepEqual(cardSize({ width: 720, height: 1280 }), { w: 1080, h: 1920 })
  assert.deepEqual(cardSize({ width: 1280, height: 720 }), { w: 1080, h: 608 })
  assert.deepEqual(cardSize({ width: 600, height: 1600 }), { w: 1080, h: 1920 })
})
