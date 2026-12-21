/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sentenceCase } from './sentence.ts'

test('capitalises the first letter only; keeps the rest', () => {
  assert.equal(sentenceCase('keep the finger straight, then slowly bend it'), 'Keep the finger straight, then slowly bend it')
  assert.equal(sentenceCase('rest the hand on a table with the COG neutral'), 'Rest the hand on a table with the COG neutral')
  assert.equal(sentenceCase('Already fine, V7 and mm stay'), 'Already fine, V7 and mm stay')
})

test('every sentence starts with a capital', () => {
  assert.equal(sentenceCase('slow reps. pain under 3/10! stop if it hurts? ok'), 'Slow reps. Pain under 3/10! Stop if it hurts? Ok')
})

test('numbers, units, abbreviations and quotes', () => {
  assert.equal(sentenceCase('1-2-3-4 on 20 mm'), '1-2-3-4 on 20 mm')
  assert.equal(sentenceCase('3 sets of 10'), '3 sets of 10')
  assert.equal(sentenceCase('lb added'), 'lb added')
  assert.equal(sentenceCase('"slow" tempo'), '"Slow" tempo')
  assert.equal(sentenceCase('- tap the wall, e.g. a hold'), '- Tap the wall, e.g. a hold')
  assert.equal(sentenceCase('hold for 2.5 mm. then rest'), 'Hold for 2.5 mm. Then rest')
})

test('empty and already capitalised text is unchanged', () => {
  assert.equal(sentenceCase(''), '')
  assert.equal(sentenceCase('Wrist grip control'), 'Wrist grip control')
  assert.equal(sentenceCase('Éleve the hand'), 'Éleve the hand')
  assert.equal(sentenceCase('élever la main'), 'Élever la main')
})
