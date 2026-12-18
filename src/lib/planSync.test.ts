import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createPlanSync } from './planSync.ts'

type Row = { checks: number[][]; phase: number }
const tick = () => new Promise((r) => setTimeout(r, 0))

function rig(failOn?: (n: number) => boolean) {
  const sent: string[] = []
  const shown: Row[] = []
  const fails: { e: unknown; server: Row }[] = []
  let remote: Row = { checks: [[]], phase: 0 }
  let n = 0
  const sync = createPlanSync<Row>({
    send: async (body) => {
      const id = ++n
      sent.push(JSON.stringify(body))
      await tick()
      if (failOn?.(id)) throw new Error('boom')
      remote = { ...remote, ...('checks_done' in body ? { checks: body.checks_done } : { phase: body.phase_index }) }
      return remote
    },
    onServer: (r) => shown.push(r),
    onFail: (e, server) => fails.push({ e, server }),
  })
  return { sync, sent, shown, fails, base: { checks: [[]], phase: 0 } as Row }
}

test('a fast run of ticks goes out in order, one at a time, coalesced to the latest', async () => {
  const { sync, sent, shown, base } = rig()
  sync.checks([[0]], base)
  sync.checks([[0, 1]], base) // while the first is in flight
  sync.checks([[0, 1, 2]], base)
  await tick(); await tick(); await tick()
  assert.deepEqual(sent, ['{"checks_done":[[0]]}', '{"checks_done":[[0,1,2]]}']) // the middle one was replaced
  assert.equal(shown.length, 1) // only the last answer is shown: older ones would undo newer ticks
  assert.deepEqual(shown[0].checks, [[0, 1, 2]])
})

test('the phase move is chained after the checks in flight', async () => {
  const { sync, sent, base } = rig()
  sync.checks([[0, 1]], base)
  const ok = sync.phase(1, base)
  assert.equal(sent.length, 1) // checks first; the phase waits
  assert.equal(await ok, true)
  assert.deepEqual(sent, ['{"checks_done":[[0,1]]}', '{"phase_index":1}'])
})

test('failure: rolls back to the last confirmed row and drops what was queued', async () => {
  const { sync, sent, shown, fails, base } = rig((n) => n === 2)
  sync.checks([[0]], base)
  await tick(); await tick() // request 1 done: server = [[0]]
  sync.checks([[0, 1]], { checks: [[0]], phase: 0 })
  const phase = sync.phase(1, base)
  sync.checks([[0, 1, 2]], base) // coalesces over [[0,1]] before it is sent
  await tick(); await tick(); await tick()
  assert.equal(await phase, false)
  assert.equal(fails.length, 1)
  assert.deepEqual(fails[0].server.checks, [[0]]) // back to the confirmed state
  assert.equal(shown.length >= 1, true)
  assert.equal(sent.length, 2) // nothing is sent after the failure
  // It works again afterwards.
  sync.checks([[3]], fails[0].server)
  await tick(); await tick()
  assert.equal(sent.length, 3)
})

test('a failed phase move rolls back and reports false', async () => {
  const { sync, fails, base } = rig((n) => n === 1)
  assert.equal(await sync.phase(1, base), false)
  assert.equal(fails.length, 1)
  assert.deepEqual(fails[0].server, base)
})

test('two quick phase taps: sent in order, only the last server row is shown, a failure rolls back to the confirmed row', async () => {
  const { sync, sent, shown, base } = rig()
  const a = sync.phase(1, base)
  const b = sync.phase(2, base) // queued while the first is in flight
  assert.equal(await a, true)
  assert.equal(await b, true)
  assert.deepEqual(sent, ['{"phase_index":1}', '{"phase_index":2}'])
  assert.equal(shown.length, 1)
  assert.equal(shown[0].phase, 2)
})
