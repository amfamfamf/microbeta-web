/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cleanProps, safeUrl } from './analyticsProps.ts'

test('props: primitives and word-like strings only; personal-data keys and free text are dropped', () => {
  assert.deepEqual(
    cleanProps({
      count: 3,
      ratio: 0.123456,
      ok: true,
      kind: 'image',
      email: 'a@b.c',
      user_name: 'Pat',
      note: 'my finger hurts',
      title: 'hello world', // a space: free text, dropped
      nested: { a: 1 },
      list: [1, 2],
      NaNv: Number.NaN,
      'Bad-Key': 1,
    }),
    { count: 3, ratio: 0.123, ok: true, kind: 'image' },
  )
})

test('props: long strings dropped, total stays under 4 KB', () => {
  assert.deepEqual(cleanProps({ id: 'x'.repeat(65) }), {})
  const many: Record<string, unknown> = {}
  for (let i = 0; i < 400; i++) many[`k${i}`] = 'y'.repeat(20)
  assert.ok(JSON.stringify(cleanProps(many)).length <= 4000)
})

test('urls: no query, share tokens hidden', () => {
  assert.equal(safeUrl('https://x.io/app/?a=1#/jobs/123?v=9'), 'https://x.io/app/#/jobs/123')
  assert.equal(safeUrl('https://x.io/app/#/s/abcDEF123'), 'https://x.io/app/#/s/:token')
  assert.equal(safeUrl('not a url'), '')
})
