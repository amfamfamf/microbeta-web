/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AUDIO_BITRATE, BUDGET_BYTES, MB, TARGET_BITRATE, bitrateFor, cantShrinkMsg, noEncoder, planCompress, targetSize } from './compressPlan.ts'

test('targetSize: short side 720, aspect kept, even, no upscaling', () => {
  assert.deepEqual(targetSize(1920, 1080), { width: 1280, height: 720 })
  assert.deepEqual(targetSize(1080, 1920), { width: 720, height: 1280 })
  assert.deepEqual(targetSize(3840, 2160), { width: 1280, height: 720 })
  assert.deepEqual(targetSize(640, 480), { width: 640, height: 480 })
  assert.deepEqual(targetSize(1440, 1080), { width: 960, height: 720 })
  assert.deepEqual(targetSize(721, 1281), { width: 720, height: 1280 })
})

test('planCompress: small 720p keeps the original', () => {
  assert.deepEqual(planCompress({ size: 2 * MB, width: 720, height: 1280, canEncode: true }), { do: 'keep', why: 'small' })
  assert.deepEqual(planCompress({ size: 45 * MB, width: 1280, height: 720, canEncode: false }), { do: 'keep', why: 'small' })
})

test('planCompress: 1080p or a big 720p file is re-encoded', () => {
  assert.deepEqual(planCompress({ size: 10 * MB, width: 1080, height: 1920, canEncode: true }), { do: 'encode', width: 720, height: 1280 })
  assert.deepEqual(planCompress({ size: 46 * MB, width: 720, height: 1280, canEncode: true }), { do: 'encode', width: 720, height: 1280 })
})

test('planCompress: no encoder uploads up to 50 MB, else fails with the size', () => {
  assert.deepEqual(planCompress({ size: 41.6 * MB, width: 1920, height: 1080, canEncode: false }), { do: 'keep', why: 'no-encoder' })
  assert.deepEqual(planCompress({ size: 86_669_668, width: 1920, height: 1080, canEncode: false }), {
    do: 'fail',
    msg: "This video is 87 MB and this browser can't shrink it. Trim it, or film at 1080p.",
  })
  assert.equal(noEncoder(50 * MB).do, 'keep')
  assert.equal(noEncoder(50 * MB + 1).do, 'fail')
  assert.equal(cantShrinkMsg(86_669_668), "This video is 87 MB and this browser can't shrink it. Trim it, or film at 1080p.")
})

test('bitrateFor: 3.5 Mbps for short clips, less for long ones, so 3 minutes still fits 50 MB', () => {
  assert.equal(bitrateFor(30), TARGET_BITRATE)
  assert.equal(bitrateFor(99), TARGET_BITRATE)
  assert.ok(bitrateFor(120) < TARGET_BITRATE)
  const b180 = bitrateFor(180)
  assert.ok(b180 > 1_850_000 && b180 < 1_950_000, String(b180))
  // Video and audio together fit the budget.
  for (const d of [60, 99, 101, 120, 168, 180]) assert.ok(((bitrateFor(d) + AUDIO_BITRATE) * d) / 8 <= BUDGET_BYTES, `fits at ${d} s`)
  assert.equal(bitrateFor(null), TARGET_BITRATE)
  assert.equal(bitrateFor(0), TARGET_BITRATE)
})
