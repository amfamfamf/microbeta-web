/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ResultJson } from './types'
import { cleanGroupName, clipLabel, fileKey, fitToLimit, forDisplay, GRADES, keepWall, KILTER_ANGLES, MAX_AT_ONCE, missingField, missingHint, WALL_OPTIONS, newFiles, pickTargetClip, poseShare, routeList, routeNames, suggestGroups } from './groups.ts'

const min = 60 * 1000

test('suggestGroups splits at gaps of 10 minutes or more, in time order', () => {
  const items = [
    { key: 'c', capturedAt: 40 * min },
    { key: 'a', capturedAt: 0 },
    { key: 'b', capturedAt: 5 * min },
    { key: 'd', capturedAt: 48 * min },
  ]
  assert.deepEqual(suggestGroups(items), [['a', 'b'], ['c', 'd']])
  assert.deepEqual(suggestGroups(items, 60 * min), [['a', 'b', 'c', 'd']])
  assert.deepEqual(suggestGroups([]), [])
})

test('suggestGroups chains: each gap is measured from the previous video', () => {
  const items = [0, 5, 10, 15].map((m, i) => ({ key: String(i), capturedAt: m * min }))
  assert.deepEqual(suggestGroups(items), [['0', '1', '2', '3']])
})

test('suggestGroups: 9 minutes apart is one route, 10 minutes starts a new one', () => {
  const items = [0, 9, 19].map((m, i) => ({ key: String(i), capturedAt: m * min }))
  assert.deepEqual(suggestGroups(items), [['0', '1'], ['2']])
})

test('newFiles drops a file picked or handed over twice', () => {
  const a = { name: 'a.mov', size: 10, lastModified: 1 }
  const b = { name: 'b.mov', size: 20, lastModified: 2 }
  const seen = new Set<string>()
  assert.deepEqual(newFiles([a, b, { ...a }], seen), [a, b])
  assert.deepEqual(newFiles([a, b], seen), [])
  seen.delete(fileKey(a))
  assert.deepEqual(newFiles([a], seen), [a])
  assert.deepEqual(newFiles([{ ...a, size: 11 }], seen), [{ ...a, size: 11 }])
})

test('pickTargetClip opens on the first attempt, else the first video', () => {
  assert.equal(
    pickTargetClip([
      { key: 's', outcome: 'send' },
      { key: 'a1', outcome: 'attempt' },
      { key: 'a2', outcome: 'attempt' },
    ]),
    'a1',
  )
  assert.equal(pickTargetClip([{ key: 's', outcome: 'send' }]), 's')
  assert.equal(pickTargetClip([]), null)
})

test('cleanGroupName trims, caps at 80, empty is null', () => {
  assert.equal(cleanGroupName('  The blue one '), 'The blue one')
  assert.equal(cleanGroupName('   '), null)
  assert.equal(cleanGroupName('x'.repeat(100))?.length, 80)
})

test('forDisplay hides fall, ghost and tips on a send only', () => {
  const base = {
    fall: { time: 3 },
    cues: [{ title: 't' }],
    ghosts: [{ label: 'g' }],
    attempts: [{ index: 0, fall: { time: 3 }, cues: [{ title: 't' }] }],
  } as unknown as ResultJson
  assert.equal(forDisplay(base), base)
  assert.equal(forDisplay({ ...base, outcome: 'attempt' }).cues.length, 1)
  const s = forDisplay({ ...base, outcome: 'send' })
  assert.equal(s.fall, null)
  assert.deepEqual(s.cues, [])
  assert.deepEqual(s.ghosts, [])
  assert.equal(forDisplay({ ...base, outcome: 'send', fall_vs_send: [] } as ResultJson).fall_vs_send, undefined)
  assert.equal(s.attempts?.[0].fall, null)
  assert.deepEqual(s.attempts?.[0].cues, [])
})

test('forDisplay treats a video as a send when its job says send, even if the result does not', () => {
  const base = { fall: { time: 3 }, cues: [{ title: 't' }], ghosts: [] } as unknown as ResultJson
  assert.equal(forDisplay(base, 'attempt'), base)
  assert.equal(forDisplay(base, null), base)
  const s = forDisplay(base, 'send')
  assert.equal(s.outcome, 'send')
  assert.equal(s.fall, null)
  assert.deepEqual(s.cues, [])
})

test('fitToLimit keeps up to 20 videos per upload and lists the rest', () => {
  assert.equal(MAX_AT_ONCE, 20)
  const n = (k: number) => Array.from({ length: k }, (_, i) => i)
  assert.deepEqual(fitToLimit(n(20), 0), { kept: n(20), over: [] })
  const r = fitToLimit(n(22), 0)
  assert.equal(r.kept.length, 20)
  assert.deepEqual(r.over, [20, 21])
  assert.deepEqual(fitToLimit(n(5), 18), { kept: [0, 1], over: [2, 3, 4] })
  assert.deepEqual(fitToLimit(n(3), 25), { kept: [], over: [0, 1, 2] })
})

test('clipLabel adds the date only for videos not filmed today', () => {
  const now = new Date(2026, 10, 30, 18, 0).getTime()
  const today = new Date(2026, 10, 30, 12, 6).getTime()
  const earlier = new Date(2026, 10, 14, 12, 6).getTime()
  assert.equal(clipLabel(today, 17, now, 'en-US'), '12:06 PM · 0:17')
  assert.equal(clipLabel(earlier, 17, now, 'en-US'), 'Nov 14 · 12:06 PM · 0:17')
  assert.equal(clipLabel(earlier, null, now, 'en-US'), 'Nov 14 · 12:06 PM')
})

test('routeNames: colour and optional grade, Kilter, repeats get · N', () => {
  assert.deepEqual(
    routeNames([
      { colour: 'blue', grade: 'V4' },
      { colour: 'blue', grade: null },
      { colour: 'kilter', grade: 'V5' },
      { colour: 'blue', grade: 'V4' },
      { colour: null, grade: 'V2' },
      { colour: null, grade: null },
    ]),
    ['Blue V4', 'Blue', 'Kilter V5', 'Blue V4 · 2', 'New route', 'New route · 2'],
  )
})

test('GRADES runs VB, V0 … V11', () => {
  assert.equal(GRADES[0], 'VB')
  assert.equal(GRADES[1], 'V0')
  assert.equal(GRADES.at(-1), 'V11')
  assert.equal(GRADES.length, 13)
})

test('routeList collapses "Route N" names and lists real names in full', () => {
  assert.equal(routeList(['Route 1']), 'Route 1')
  assert.equal(routeList(['Route 1', 'Route 2']), 'Route 1 and 2')
  assert.equal(routeList(['Route 1', 'Route 2', 'Route 3']), 'Route 1, 2 and 3')
  assert.equal(routeList(['Blue V4', 'Green V3']), 'Blue V4 and Green V3')
  assert.equal(routeList(['Route 1', 'Blue V4']), 'Route 1 and Blue V4')
})

test('poseShare puts the pose run on the job scale (0–60); 0 means no number', () => {
  assert.equal(poseShare(0), null)
  assert.equal(poseShare(null), null)
  assert.equal(poseShare(50), 30)
  assert.equal(poseShare(100), 60)
})

test('wall options: gym bands and Kilter angles, both end with Not sure', () => {
  assert.deepEqual(WALL_OPTIONS.map((o) => o.value), [-10, 0, 15, 30, 45, 70, 'guess'])
  assert.equal(WALL_OPTIONS.at(-1)!.label, 'Not sure')
  assert.equal(KILTER_ANGLES.length, 16)
  assert.deepEqual([KILTER_ANGLES[0].label, KILTER_ANGLES[14].label, KILTER_ANGLES[15].label], ['0°', '70°', 'Not sure'])
})

test('keepWall: a colour change keeps answers that exist on the new wall type', () => {
  assert.equal(keepWall(30, 'kilter'), 30)
  assert.equal(keepWall(-10, 'kilter'), null)
  assert.equal(keepWall(5, 'blue'), null)
  assert.equal(keepWall('guess', 'kilter'), 'guess')
  assert.equal(keepWall(null, 'blue'), null)
})

test('missingField / missingHint: Color, then Grade, then Wall angle; Not sure counts as an answer', () => {
  assert.equal(missingField({ colour: null, grade: null, wall: null }), 'colour')
  assert.equal(missingField({ colour: 'blue', grade: null, wall: 30 }), 'grade')
  assert.equal(missingField({ colour: 'blue', grade: 'V4', wall: null }), 'wall')
  assert.equal(missingField({ colour: 'blue', grade: 'V4', wall: 'guess' }), null)
  assert.equal(missingHint('grade', 'Route 2'), 'Pick a grade for Route 2.')
  assert.equal(missingHint('colour', 'Route 1'), 'Pick a hold color for Route 1.')
  assert.equal(missingHint('wall', 'Blue V4'), 'Pick a wall angle for Blue V4.')
})
