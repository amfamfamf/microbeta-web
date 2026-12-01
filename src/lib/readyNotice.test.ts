/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { finishedJobs, jobLink, noticeText } from './readyNotice.ts'
import type { Job, JobStatus } from './types'

const job = (id: string, status: JobStatus, group_id: string | null = null) => ({ id, status, group_id }) as Job

test('only a job seen pending, then finished, counts', () => {
  const seen = new Map<string, JobStatus>()
  assert.deepEqual(finishedJobs(seen, [job('a', 'ready')]).ready, []) // first sight, already done: quiet
  finishedJobs(seen, [job('b', 'uploaded')])
  assert.deepEqual(finishedJobs(seen, [job('b', 'analyzing')]).ready, [])
  assert.deepEqual(finishedJobs(seen, [job('b', 'ready')]).ready.map((j) => j.id), ['b'])
  assert.deepEqual(finishedJobs(seen, [job('b', 'ready')]).ready, []) // again: no second notice
  finishedJobs(seen, [job('c', 'analyzing')])
  assert.deepEqual(finishedJobs(seen, [job('c', 'failed')]).failed.map((j) => j.id), ['c'])
})

test('words and links', () => {
  assert.equal(noticeText({ ready: [job('a', 'ready')], failed: [] }), 'Your video is ready.')
  assert.equal(noticeText({ ready: [job('a', 'ready'), job('b', 'ready')], failed: [job('c', 'failed')] }), '2 videos are ready. A video could not be analyzed.')
  assert.equal(noticeText({ ready: [], failed: [] }), null)
  assert.equal(jobLink(job('a', 'ready', 'g')), '/climbs/g?v=a')
  assert.equal(jobLink(job('a', 'ready')), '/jobs/a')
})
