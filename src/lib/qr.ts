import qrcode from 'qrcode-generator'

/**
 * The link the desktop QR code carries (2026-12-18): the public site with `?src=qr`, so a scan can be counted.
 * `origin` is `location.origin`, `base` is Vite's `BASE_URL` ("/" or "/microbeta-web/"). The query comes BEFORE the
 * hash route, so the phone lands on the landing page ("#/").
 */
export function qrLink(origin: string, base: string): string {
  const path = base.startsWith('/') ? base : `/${base}`
  return `${origin.replace(/\/$/, '')}${path.endsWith('/') ? path : `${path}/`}?src=qr`
}

/** True when this page load came from a QR scan (`?src=qr`). */
export const cameFromQr = (search: string): boolean => new URLSearchParams(search).get('src') === 'qr'

/**
 * QR code as a grid of dark modules (true = dark), made in the browser by the `qrcode-generator` package.
 * Error correction M. No network request, nothing leaves the page.
 */
export function qrModules(text: string): boolean[][] {
  const qr = qrcode(0, 'M') // type 0 = smallest version that fits
  qr.addData(text)
  qr.make()
  const n = qr.getModuleCount()
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)))
}

/** One SVG path for all dark modules, in module units. `quiet` modules of white border are added by the viewBox. */
export function qrPath(modules: boolean[][]): string {
  let d = ''
  modules.forEach((row, r) => {
    let c = 0
    while (c < row.length) {
      if (!row[c]) {
        c++
        continue
      }
      const start = c
      while (c < row.length && row[c]) c++
      d += `M${start} ${r}h${c - start}v1h-${c - start}z`
    }
  })
  return d
}
