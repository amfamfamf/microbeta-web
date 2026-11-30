/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MB, cantShrinkMsg, noEncoder, planCompress, targetSize } from './compressPlan.ts'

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
