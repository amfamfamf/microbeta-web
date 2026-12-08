/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FinalUploadError, UploadQueue, stageShare, uploadedShare, type UploadMeta } from './uploadQueue.ts'

const meta: UploadMeta = { ext: 'mp4', size_bytes: 10, duration_s: 5, captured_at: '2026-11-30T10:00:00Z' }
const tick = () => new Promise((r) => setTimeout(r, 0))

/** Fake API: each send stays open until the test resolves or fails it. */
function fake(concurrency = 2) {
  const log: string[] = []
  const sends = new Map<string, { ok: () => void; fail: () => void; progress: (p: number) => void; aborted: boolean }>()
  let n = 0
  const q = new UploadQueue<string>({
    concurrency,
    create: async () => {
      const id = `u${++n}`
      log.push(`create ${id}`)
      return { upload_id: id, upload_path: `p/${id}` }
    },
    send: (file, path, onProgress) => {
      log.push(`send ${file} ${path}`)
      let ok = () => {}
      let fail = () => {}
      const promise = new Promise<void>((res, rej) => {
        ok = res
        fail = () => rej(new Error('x'))
      })
      const h = { ok, fail, progress: onProgress, aborted: false }
      sends.set(file, h)
      return {
        promise,
        abort: () => {
          h.aborted = true
          fail()
        },
      }
    },
    remove: async (id) => {
      log.push(`delete ${id}`)
    },
  })
  return { q, log, sends }
}

test('starts at most `concurrency` uploads, then the next when one finishes', async () => {
  const { q, sends } = fake(2)
  q.add('a', 'A', meta)
  q.add('b', 'B', meta)
  q.add('c', 'C', meta)
  await tick()
  assert.deepEqual([...sends.keys()], ['A', 'B'])
  assert.equal(q.getSnapshot().c.s, 'queued')
  sends.get('A')!.progress(0.4)
  assert.deepEqual(q.getSnapshot().a, { s: 'uploading', p: 0.4 })
  sends.get('A')!.ok()
  await tick()
  await tick()
  assert.equal(q.getSnapshot().a.s, 'uploaded')
  assert.equal(q.uploadId('a'), 'u1')
  assert.ok(sends.has('C'))
})

test('remove cancels the upload and deletes the server upload', async () => {
  const { q, log, sends } = fake()
  q.add('a', 'A', meta)
  await tick()
  q.remove('a')
  await tick()
  assert.equal(sends.get('A')!.aborted, true)
  assert.ok(log.includes('delete u1'))
  assert.equal(q.getSnapshot().a, undefined)
})

test('a failed upload retries on the same server upload', async () => {
  const { q, log, sends } = fake()
  q.add('a', 'A', meta)
  await tick()
  sends.get('A')!.fail()
  await tick()
  assert.equal(q.getSnapshot().a.s, 'failed')
  q.retry('a')
  await tick()
  assert.equal(log.filter((l) => l.startsWith('create')).length, 1)
  assert.equal(log.filter((l) => l === 'send A p/u1').length, 2)
})

test('settled waits for uploading videos and skips removed ones', async () => {
  const { q, sends } = fake()
  q.add('a', 'A', meta)
  q.add('b', 'B', meta)
  await tick()
  let done = false
  void q.settled(['a', 'b']).then(() => (done = true))
  sends.get('A')!.ok()
  await tick()
  await tick()
  assert.equal(done, false)
  q.remove('b')
  await tick()
  assert.equal(done, true)
})

test('cancelAll keeps attached videos', async () => {
  const { q, log } = fake()
  q.add('a', 'A', meta)
  q.add('b', 'B', meta)
  await tick()
  q.cancelAll(new Set(['a']))
  await tick()
  assert.ok(log.includes('delete u2'))
  assert.ok(!log.includes('delete u1'))
})

test('uploadedShare weighs by size', () => {
  const share = uploadedShare({ a: { s: 'uploaded' }, b: { s: 'uploading', p: 0.5 } }, ['a', 'b'], (k) => (k === 'a' ? 30 : 10))
  assert.equal(share, 35 / 40)
})

test('ready runs after the send; a failed ready retries without sending again', async () => {
  const log: string[] = []
  let fail = true
  let done: () => void = () => {}
  const q = new UploadQueue<string>({
    create: async () => ({ upload_id: 'u1', upload_path: 'p/u1' }),
    send: () => {
      log.push('send')
      return { promise: new Promise<void>((r) => (done = r)), abort: () => {} }
    },
    remove: async () => {},
    ready: async (id) => {
      log.push(`ready ${id}`)
      if (fail) throw new Error('limit')
    },
  })
  q.add('a', 'A', meta)
  await tick()
  assert.equal(q.getSnapshot().a.s, 'uploading')
  done()
  await tick()
  await tick()
  assert.deepEqual(q.getSnapshot().a, { s: 'failed', msg: 'limit' })
  fail = false
  q.retry('a')
  await tick()
  await tick()
  assert.equal(q.getSnapshot().a.s, 'uploaded')
  assert.deepEqual(log, ['send', 'ready u1', 'ready u1'])
})

test('a duplicate waits for the user; Upload anyway resends with allow_duplicate', async () => {
  const calls: boolean[] = []
  const q = new UploadQueue<string>({
    create: async (_m, { allowDuplicate }) => {
      calls.push(allowDuplicate)
      return allowDuplicate
        ? { upload_id: 'u9', upload_path: 'p/u9' }
        : { duplicate_of: { job_id: 'j1', upload_id: null, created_at: '2026-11-28T10:00:00Z', group_name: 'Blue V4' } }
    },
    send: () => ({ promise: Promise.resolve(), abort: () => {} }),
    remove: async () => {},
  })
  q.add('a', 'A', meta)
  await tick()
  await tick()
  const st = q.getSnapshot().a
  assert.equal(st.s, 'duplicate')
  assert.equal(q.busy, 0)
  let settled = false
  void q.settled(['a']).then(() => (settled = true))
  await tick()
  assert.equal(settled, true)
  q.allowDuplicate('a')
  await tick()
  await tick()
  await tick()
  assert.equal(q.getSnapshot().a.s, 'uploaded')
  assert.deepEqual(calls, [false, true])
})

test('phases: preparing until POST /uploads answers, uploading held at 99%, starting while /ready runs', async () => {
  let created: (v: { upload_id: string; upload_path: string }) => void = () => {}
  let sent: () => void = () => {}
  let readied: () => void = () => {}
  let progress: (p: number) => void = () => {}
  const q = new UploadQueue<string>({
    create: () => new Promise((r) => (created = r)),
    send: (_f, _p, onProgress) => {
      progress = onProgress
      return { promise: new Promise<void>((r) => (sent = r)), abort: () => {} }
    },
    remove: async () => {},
    ready: () => new Promise<void>((r) => (readied = r)),
  })
  q.add('a', 'A', meta)
  await tick()
  assert.deepEqual(q.getSnapshot().a, { s: 'preparing' })
  assert.equal(q.busy, 1)
  created({ upload_id: 'u1', upload_path: 'p/u1' })
  await tick()
  assert.deepEqual(q.getSnapshot().a, { s: 'uploading', p: 0 })
  progress(0.5)
  assert.deepEqual(q.getSnapshot().a, { s: 'uploading', p: 0.5 })
  progress(1)
  assert.deepEqual(q.getSnapshot().a, { s: 'uploading', p: 0.99 })
  sent()
  await tick()
  assert.deepEqual(q.getSnapshot().a, { s: 'starting' })
  assert.equal(q.uploadId('a'), undefined)
  readied()
  await tick()
  assert.deepEqual(q.getSnapshot().a, { s: 'uploaded' })
  assert.equal(q.uploadId('a'), 'u1')
})

test('a final failure (too_large, 413, today\'s limit) has no Retry: retry() does nothing', async () => {
  let n = 0
  const q = new UploadQueue<string>({
    create: async () => {
      n++
      throw new FinalUploadError('This video is over 50 MB.')
    },
    send: () => ({ promise: Promise.resolve(), abort: () => {} }),
    remove: async () => {},
  })
  q.add('a', 'A', meta)
  await tick()
  assert.deepEqual(q.getSnapshot().a, { s: 'failed', msg: 'This video is over 50 MB.', final: true })
  q.retry('a')
  await tick()
  assert.equal(n, 1)
})

test('ready() throwing a final error (today\'s limit) fails the video with no Retry', async () => {
  const q = new UploadQueue<string>({
    create: async () => ({ upload_id: 'u1', upload_path: 'p' }),
    send: () => ({ promise: Promise.resolve(), abort: () => {} }),
    remove: async () => {},
    ready: async () => {
      throw new FinalUploadError('You reached today’s limit of 100 videos.')
    },
  })
  q.add('a', 'A', meta)
  for (let i = 0; i < 5; i++) await tick()
  assert.deepEqual(q.getSnapshot().a, { s: 'failed', msg: 'You reached today’s limit of 100 videos.', final: true })
})

/** v1.26.1: a queue with `prepare` (shrink on the device); each prepare stays open until the test settles it. */
function fakePrep() {
  const log: string[] = []
  const preps = new Map<string, { ok: (size: number) => void; fail: (e: Error) => void; aborted: boolean }>()
  const sends = new Map<string, { ok: () => void; fail: (e: Error) => void }>()
  let n = 0
  let createErr: Error | null = null
  const q = new UploadQueue<string>({
    concurrency: 2,
    prepare: (file) => {
      log.push(`prep ${file}`)
      let ok: (size: number) => void = () => {}
      let fail: (e: Error) => void = () => {}
      const promise = new Promise<{ file: string; size: number; ext: string }>((res, rej) => {
        ok = (size) => res({ file: `${file}.small`, size, ext: 'mp4' })
        fail = rej
      })
      const h = { ok, fail, aborted: false }
      preps.set(file, h)
      return { promise, abort: () => ((h.aborted = true), fail(new Error('aborted'))) }
    },
    create: async (m, { file }) => {
      if (createErr) throw createErr
      log.push(`create ${file} ${m.ext} ${m.size_bytes}`)
      return { upload_id: `u${++n}`, upload_path: `p${n}` }
    },
    send: (file) => {
      log.push(`send ${file}`)
      let ok = () => {}
      let fail: (e: Error) => void = () => {}
      const promise = new Promise<void>((res, rej) => ((ok = res), (fail = rej)))
      sends.set(file, { ok, fail })
      return { promise, abort: () => fail(new Error('aborted')) }
    },
    remove: async () => {},
  })
  return { q, log, preps, sends, failCreate: (e: Error | null) => (createErr = e) }
}

test('prepare: one video shrinks at a time; create gets the original + the new size; send gets the new file', async () => {
  const { q, log, preps } = fakePrep()
  q.add('a', 'A', { ...meta, ext: 'mov', size_bytes: 900 })
  q.add('b', 'B', { ...meta, ext: 'mov', size_bytes: 800 })
  await tick()
  assert.deepEqual(log, ['prep A'])
  assert.equal(q.getSnapshot().a.s, 'compressing')
  assert.equal(q.getSnapshot().b.s, 'queued')
  assert.equal(q.busy, 2)
  preps.get('A')!.ok(90)
  await tick()
  await tick()
  // A uploads while B shrinks.
  assert.deepEqual(log, ['prep A', 'prep B', 'create A mp4 90', 'send A.small'])
  assert.equal(q.getSnapshot().b.s, 'compressing')
})

test('prepare: compression progress shows in the state and in stageShare', async () => {
  let report: (p: number) => void = () => {}
  const q = new UploadQueue<string>({
    concurrency: 2,
    prepare: (_file, onProgress) => {
      report = onProgress!
      return { promise: new Promise(() => {}), abort: () => {} }
    },
    create: async () => ({ upload_id: 'u', upload_path: 'p' }),
    send: () => ({ promise: new Promise<void>(() => {}), abort: () => {} }),
    remove: async () => {},
  })
  q.add('a', 'A', { ...meta, ext: 'mov', size_bytes: 900 })
  await tick()
  assert.deepEqual(q.getSnapshot().a, { s: 'compressing', p: 0 })
  report(0.4)
  assert.deepEqual(q.getSnapshot().a, { s: 'compressing', p: 0.4 })
  assert.equal(stageShare(q.getSnapshot().a), 0.2)
  assert.equal(stageShare({ s: 'preparing' }), 0.5)
  assert.equal(stageShare({ s: 'uploading', p: 0.5 }), 0.75)
  assert.equal(stageShare({ s: 'uploaded' }), 1)
})

test('prepare: a final failure has no Retry (retry() does nothing)', async () => {
  const { q, log, preps } = fakePrep()
  q.add('a', 'A', meta)
  await tick()
  preps.get('A')!.fail(new FinalUploadError("This video is 87 MB and this browser can't shrink it. Trim it, or film at 1080p."))
  await tick()
  assert.deepEqual(q.getSnapshot().a, {
    s: 'failed',
    msg: "This video is 87 MB and this browser can't shrink it. Trim it, or film at 1080p.",
    final: true,
  })
  q.retry('a')
  await tick()
  assert.equal(q.getSnapshot().a.s, 'failed')
  assert.deepEqual(log, ['prep A'])
})

test('prepare: too_large from POST /uploads is final; a send error after shrinking retries without shrinking again', async () => {
  const { q, log, preps, sends, failCreate } = fakePrep()
  q.add('a', 'A', meta)
  await tick()
  failCreate(Object.assign(new Error('This video is over 50 MB.'), { final: true }))
  preps.get('A')!.ok(60)
  await tick()
  await tick()
  assert.deepEqual(q.getSnapshot().a, { s: 'failed', msg: 'This video is over 50 MB.', final: true })

  failCreate(null)
  q.add('b', 'B', meta)
  await tick()
  preps.get('B')!.ok(30)
  await tick()
  await tick()
  sends.get('B.small')!.fail(new Error('network'))
  await tick()
  assert.equal(q.getSnapshot().b.s, 'failed')
  assert.equal((q.getSnapshot().b as { final?: boolean }).final, undefined)
  q.retry('b')
  await tick()
  await tick()
  assert.deepEqual(log.filter((l) => l.startsWith('prep')), ['prep A', 'prep B'])
  assert.equal(q.getSnapshot().b.s, 'uploading')
})

test('prepare: removing a shrinking video aborts it and starts the next', async () => {
  const { q, log, preps } = fakePrep()
  q.add('a', 'A', meta)
  q.add('b', 'B', meta)
  await tick()
  q.remove('a')
  await tick()
  assert.equal(preps.get('A')!.aborted, true)
  assert.deepEqual(log, ['prep A', 'prep B'])
})

test('v1.33: serverId is known mid-upload; registered waits for every id (or a failure)', async () => {
  const { q, sends } = fake(1)
  q.add('a', 'A', meta)
  q.add('b', 'B', meta)
  let done = false
  void q.registered(['a', 'b']).then(() => (done = true))
  await tick()
  assert.equal(q.serverId('a'), 'u1') // uploading, not uploaded
  assert.equal(q.uploadId('a'), undefined)
  assert.equal(q.serverId('b'), undefined) // still queued (concurrency 1)
  assert.equal(done, false)
  sends.get('A')!.ok()
  await tick()
  await tick()
  await tick()
  assert.equal(q.serverId('b'), 'u2')
  assert.equal(done, true)
})
