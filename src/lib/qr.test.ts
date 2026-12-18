import test from 'node:test'
import assert from 'node:assert/strict'
import { cameFromQr, qrLink, qrModules, qrPath } from './qr.ts'
import { QR_CARD_INITIAL, qrCardOpen, qrCardReduce, type QrCardEvent } from './qrCard.ts'

test('qrLink: public site with ?src=qr before the hash route', () => {
  assert.equal(qrLink('https://amfamfamf.github.io', '/microbeta-web/'), 'https://amfamfamf.github.io/microbeta-web/?src=qr')
  assert.equal(qrLink('https://sendsei.app/', '/'), 'https://sendsei.app/?src=qr')
  assert.equal(qrLink('https://sendsei.app', 'x'), 'https://sendsei.app/x/?src=qr')
})

test('cameFromQr reads src=qr only', () => {
  assert.equal(cameFromQr('?src=qr'), true)
  assert.equal(cameFromQr('?a=1&src=qr'), true)
  assert.equal(cameFromQr('?src=other'), false)
  assert.equal(cameFromQr(''), false)
})

test('qrModules: square grid with finder patterns; path is drawn', () => {
  const m = qrModules('https://amfamfamf.github.io/microbeta-web/?src=qr')
  assert.ok(m.length >= 21)
  assert.ok(m.every((row) => row.length === m.length))
  // Top-left finder: 7x7 ring, dark corners.
  assert.ok(m[0][0] && m[0][6] && m[6][0] && m[6][6])
  assert.ok(!m[1][1] && m[2][2] && m[3][3])
  assert.match(qrPath(m), /^M\d+ \d+h\d+v1h-\d+z/)
})

const run = (events: QrCardEvent[]) => events.reduce(qrCardReduce, QR_CARD_INITIAL)

test('card: opens on hover and on focus, closes when both are gone', () => {
  assert.equal(qrCardOpen(run([])), false)
  assert.equal(qrCardOpen(run(['enter'])), true)
  assert.equal(qrCardOpen(run(['focus'])), true)
  assert.equal(qrCardOpen(run(['enter', 'leave'])), false)
  assert.equal(qrCardOpen(run(['focus', 'blur'])), false)
  assert.equal(qrCardOpen(run(['enter', 'focus', 'leave'])), true) // focus keeps it open
  assert.equal(qrCardOpen(run(['enter', 'focus', 'leave', 'blur'])), false)
})

test('card: Esc closes it until the next enter or focus', () => {
  assert.equal(qrCardOpen(run(['focus', 'escape'])), false)
  assert.equal(qrCardOpen(run(['enter', 'escape'])), false)
  assert.equal(qrCardOpen(run(['enter', 'escape', 'leave', 'enter'])), true)
  assert.equal(qrCardOpen(run(['focus', 'escape', 'blur', 'focus'])), true)
  assert.equal(qrCardOpen(run(['enter', 'focus', 'escape', 'leave'])), false) // still focused, still closed
})
