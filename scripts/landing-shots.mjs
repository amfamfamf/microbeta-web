#!/usr/bin/env node
// Regenerates the landing page phone screenshots (public/landing/*.webp) from the running dev server.
//   1. npm run dev            (localhost:5173; the demo screens are DEV only: dev-shots.html, invented data, no real account)
//   2. node scripts/landing-shots.mjs
// Needs Google Chrome (CHROME=/path to override) and `cwebp` (brew install webp). Output: 390x844 at 3x (1170x2532), dark, WebP.
import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const BASE = process.env.BASE ?? 'http://localhost:5173'
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const OUT = new URL('../public/landing/', import.meta.url).pathname
// Per-screen viewport height (default 844): the profile card is short, so its image is too (no empty half).
// The bottom nav is hidden in every shot (it would overlap the content). name, url, ms to wait for the page to settle (animations, fetches), optional script run once it has settled (then 600 ms more)
const SCREENS = [
  // The profile page: the estimated grade, "Your limiter" (Fingers) and the grade-bars list.
  ['profile', `${BASE}/dev-shots.html#/account`, 3000, "document.querySelectorAll('.bottom-nav').forEach((e) => (e.style.display = 'none')); for (let e = document.querySelector('.area-bars'); e && e.tagName !== 'MAIN' && e.tagName !== 'BODY'; e = e.parentElement) for (let n = e.nextElementSibling; n; n = n.nextElementSibling) if (!n.matches('script,style')) n.style.display = 'none'", 560],
  ['recovery', `${BASE}/dev-shots.html#/recovery`, 2500, "document.querySelectorAll('.bottom-nav').forEach((e) => (e.style.display = 'none'))"],
  ['plan', `${BASE}/dev-shots.html#/plan`, 2500, "document.querySelectorAll('.bottom-nav').forEach((e) => (e.style.display = 'none'))"],
  // The result / video analysis screen on the public demo clip: the tip card and the skeleton overlay (demo clip only).
  ['video', `${BASE}/dev-shots.html#/video`, 4500, "document.querySelectorAll('.bottom-nav').forEach((e) => (e.style.display = 'none'))"],
]
const only = process.argv.slice(2)
mkdirSync(OUT, { recursive: true })
const dir = mkdtempSync(join(tmpdir(), 'landing-shots-'))
const port = 9300 + Math.floor(Math.random() * 500)
const chrome = spawn(CHROME, [`--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', 'about:blank'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
try {
  let targets
  for (let i = 0; i < 50; i++) {
    try {
      targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
      if (targets.some((t) => t.type === 'page')) break
    } catch { /* not up yet */ }
    await sleep(200)
  }
  const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl)
  await new Promise((r) => (ws.onopen = r))
  let id = 0
  const pending = new Map()
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data)
    if (d.id && pending.has(d.id)) pending.get(d.id)(d)
  }
  const send = (method, params = {}) => new Promise((res) => { const n = ++id; pending.set(n, res); ws.send(JSON.stringify({ id: n, method, params })) })
  await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true })
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] })
  for (const [name, url, wait, js, height = 844] of SCREENS) {
    if (only.length && !only.includes(name)) continue
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height, deviceScaleFactor: 3, mobile: true })
    await send('Page.navigate', { url: 'about:blank' })
    await send('Page.navigate', { url })
    await sleep(wait)
    if (js) {
      await send('Runtime.evaluate', { expression: js })
      await sleep(600)
    }
    const r = await send('Page.captureScreenshot', { format: 'png' })
    const png = join(dir, `${name}.png`)
    writeFileSync(png, Buffer.from(r.result.data, 'base64'))
    const out = join(OUT, `${name}.webp`)
    // Quality steps down until the file is under ~200 KB.
    for (const q of [82, 74, 66, 58, 50]) {
      execFileSync('cwebp', ['-quiet', '-q', String(q), '-m', '6', png, '-o', out])
      if (statSync(out).size <= 200 * 1024) break
    }
    console.log(name, `${height === 844 ? '1170x2532' : '1170x' + height * 3}`, `${Math.round(statSync(out).size / 1024)} KB`)
  }
  ws.close()
} finally {
  chrome.kill()
  await sleep(800)
  try { rmSync(dir, { recursive: true, force: true, maxRetries: 5 }) } catch { /* temp folder: the OS cleans it */ }
}
