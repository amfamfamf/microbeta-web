import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseDrills, safeVideoUrl } from './drills.ts'

test('safeVideoUrl: only https YouTube links', () => {
  assert.equal(safeVideoUrl('https://www.youtube.com/watch?v=abc'), 'https://www.youtube.com/watch?v=abc')
  assert.equal(safeVideoUrl('https://youtu.be/abc'), 'https://youtu.be/abc')
  for (const bad of ['http://www.youtube.com/watch?v=abc', 'https://youtube.com.evil.com/x', 'https://evil.com/youtu.be/', 'javascript:alert(1)', 'nope', '', null, undefined])
    assert.equal(safeVideoUrl(bad as string), null)
})

test('parseDrills: keeps drills with steps, drops bad links and malformed rows', () => {
  const m = parseDrills({
    drills: [
      { id: 'a', name: 'Silent feet', steps: ['One', 'Two', ''], cue: 'Quiet', mistake: 'Stomping', video_url: 'https://youtu.be/x' },
      { id: 'b', name: 'No video', steps: ['One'], cue: 'c', mistake: 'm', video_url: 'https://evil.com/v' },
      { id: 'c', name: 'No steps', steps: [], cue: 'c', mistake: 'm', video_url: null },
      { name: 'No id', steps: ['x'] },
    ],
  })
  assert.deepEqual([...m.keys()], ['a', 'b'])
  assert.deepEqual(m.get('a')?.steps, ['One', 'Two'])
  assert.equal(m.get('b')?.video_url, null)
  assert.equal(parseDrills(null).size, 0)
  assert.equal(parseDrills({ drills: 'x' }).size, 0)
})
