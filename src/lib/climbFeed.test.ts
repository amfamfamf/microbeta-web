/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { badgeName, feedItemKeys, feedStart, feedVideos, tileItems, tileProgress } from './climbFeed.ts'
import type { Job } from './types'

const job = (id: string, created: string, extra: Partial<Job> = {}): Job =>
  ({ id, created_at: `2026-11-${created}T10:00:00Z`, status: 'ready', group_id: null, outcome: null, ...extra }) as Job

// Grid order (newest first): route R (latest 20), single S1 (18), route P pending (17), single S2 failed (15), route A
// analyzing one video (12), single S3 (10).
const jobs: Job[] = [
  job('r1', '19', { group_id: 'R', outcome: 'attempt' as Job['outcome'] }),
  job('r2', '20', { group_id: 'R', outcome: 'send' as Job['outcome'] }),
  job('s1', '18'),
  job('p1', '17', { group_id: 'P', status: 'uploaded' }),
  job('s2', '15', { status: 'failed' }),
  job('a1', '12', { group_id: 'A' }),
  job('a2', '11', { group_id: 'A', status: 'analyzing' }),
  job('s3', '10'),
]

test('tileItems: grid order, newest activity first', () => {
  assert.deepEqual(tileItems(jobs, []).map((t) => t.key), ['R', 's1', 'P', 's2', 'A', 's3'])
})

test('feedItemKeys: only finished tiles (analyzed or failed) in grid order, plus the opened one', () => {
  assert.deepEqual(feedItemKeys(jobs, 's1'), ['R', 's1', 's2', 's3'])
  // Opened on a route still analyzing a video: it joins (it opens a player today); the others stay out.
  assert.deepEqual(feedItemKeys(jobs, 'A'), ['R', 's1', 's2', 'A', 's3'])
})

test('feedVideos: a route gives its videos in climb order (sends first) with "i of n"; singles give themselves', () => {
  const v = feedVideos(jobs, feedItemKeys(jobs, 's1'))
  assert.deepEqual(v.map((x) => x.job.id), ['r2', 'r1', 's1', 's2', 's3'])
  assert.deepEqual(v.map((x) => `${x.pos + 1}/${x.count}`), ['1/2', '2/2', '1/1', '1/1', '1/1'])
  assert.deepEqual(v.map((x) => x.url), ['/climbs/R?v=r2', '/climbs/R?v=r1', '/jobs/s1', '/jobs/s2', '/jobs/s3'])
})

test('feedVideos: a deleted video leaves; a tile with none left drops out', () => {
  const keys = feedItemKeys(jobs, 's1')
  const left = jobs.filter((j) => j.id !== 's1' && j.id !== 'r2')
  assert.deepEqual(feedVideos(left, keys).map((x) => x.job.id), ['r1', 's2', 's3'])
})

test('feedStart: the ?v= video of the opened route, else its first video', () => {
  const v = feedVideos(jobs, feedItemKeys(jobs, 'R'))
  assert.equal(feedStart(v, 'R', 'r1'), 1)
  assert.equal(feedStart(v, 'R', null), 0)
  assert.equal(feedStart(v, 's2', null), 3)
  assert.equal(feedStart(v, 'R', 's3'), 0) // ?v= of another tile is ignored
  assert.equal(feedStart(v, 'zzz', null), 0)
})

test('badgeName: drops only the server suffix " 2"', () => {
  assert.equal(badgeName('Blue V5 2'), 'Blue V5')
  assert.equal(badgeName('Blue V10 12'), 'Blue V10')
  assert.equal(badgeName('Blue V5'), 'Blue V5')
  assert.equal(badgeName('Route'), 'Route')
  assert.equal(badgeName('42'), '42')
  assert.equal(badgeName('Dec 1, 3:23 PM'), 'Dec 1, 3:23 PM')
})

test('tileProgress: mean of unfinished videos; null when none are open or any has no real number', () => {
  const j = (status: string, progress?: number | null) => job('x', '10', { status, progress } as Partial<Job>)
  assert.equal(tileProgress([j('ready'), j('failed')]), null)
  assert.equal(tileProgress([j('analyzing', 40)]), 40)
  assert.equal(tileProgress([j('analyzing', 20), j('uploaded', 61), j('ready')]), 41)
  assert.equal(tileProgress([j('analyzing', 80), j('uploaded', 0)]), null)
  assert.equal(tileProgress([j('analyzing', null)]), null)
  assert.equal(tileProgress([j('analyzing')]), null)
})
