// Renders the link preview card and the app icons into public/ (run: npm run og).
// - og.png (1200×630) from scripts/og/og.html (the real SenseiClimb still frame + wordmark).
// - apple-touch-icon.png (180), icon-192.png, icon-512.png (head on --bg) and favicon-32.png (transparent)
//   from scripts/og/icon.html (public/favicon.svg).
// Needs Google Chrome (CHROME=/path/to/chrome to override) and macOS `sips` for the downscale; network for fonts.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { build, preview } from 'vite'

const root = resolve(import.meta.dirname, '../..')
const pub = join(root, 'public')
const chrome = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const tmp = mkdtempSync(join(tmpdir(), 'og-'))

// Build the two pages (static: the dev server's client keeps a connection open, so Chrome's virtual time never ends),
// then serve the build with `vite preview`.
const outDir = join(tmp, 'dist')
await build({
  root,
  base: '/',
  logLevel: 'error',
  build: { outDir, emptyOutDir: true, rollupOptions: { input: { og: join(root, 'scripts/og/og.html'), icon: join(root, 'scripts/og/icon.html') } } },
})
const server = await preview({ root, base: '/', logLevel: 'error', build: { outDir }, preview: { port: 0, host: '127.0.0.1' } })
const base = server.resolvedUrls.local[0].replace(/\/$/, '')
// Fail early (not with a blank PNG) if the page does not load.
const probe = await fetch(`${base}/scripts/og/og.html`)
if (!probe.ok) throw new Error(`og.html: HTTP ${probe.status} from ${base}`)

// Chrome writes the screenshot but does not always exit afterwards, so wait for the file, then stop it.
async function shot(path, out, w, h, transparent = false) {
  rmSync(out, { force: true })
  const proc = spawn(chrome, [
    '--headless=new',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--force-prefers-reduced-motion',
    '--blink-settings=preferredColorScheme=1', // light (the card and the icons are light, whatever the OS theme)
    '--virtual-time-budget=10000', // let modules, fonts and the still frame settle before the capture
    `--user-data-dir=${join(tmp, 'profile')}`,
    `--window-size=${w},${h}`,
    ...(transparent ? ['--default-background-color=00000000'] : []),
    `--screenshot=${out}`,
    `${base}${path}`,
  ], { stdio: 'ignore' })
  const t0 = Date.now()
  let last = -1
  try {
    for (;;) {
      await new Promise((r) => setTimeout(r, 500))
      const size = existsSync(out) ? statSync(out).size : 0
      if (size > 0 && size === last) return
      last = size
      if (Date.now() - t0 > 60000) throw new Error(`no screenshot of ${path} after 60 s`)
    }
  } finally {
    proc.kill('SIGKILL')
  }
}
const resize = (src, size, out) => execFileSync('sips', ['-z', String(size), String(size), src, '--out', out], { stdio: 'ignore' })

try {
  await shot('/scripts/og/og.html', join(pub, 'og.png'), 1200, 630)
  const big = join(tmp, 'icon-1024.png')
  await shot('/scripts/og/icon.html', big, 1024, 1024)
  resize(big, 512, join(pub, 'icon-512.png'))
  resize(big, 192, join(pub, 'icon-192.png'))
  resize(big, 180, join(pub, 'apple-touch-icon.png'))
  const clear = join(tmp, 'icon-clear.png')
  await shot('/scripts/og/icon.html?bg=0', clear, 1024, 1024, true)
  resize(clear, 32, join(pub, 'favicon-32.png'))
  for (const f of ['og.png', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'favicon-32.png'])
    console.log(f.padEnd(22), `${Math.round(statSync(join(pub, f)).size / 1024)} KB`)
} finally {
  await new Promise((r) => server.httpServer.close(r))
}
