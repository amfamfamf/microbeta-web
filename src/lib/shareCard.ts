import { attemptAt, attemptsOf, viewFor } from './attempts.ts'
import { fallReason } from './fall.ts'
import type { FeaturesJson, ResultJson } from './types'

/** Card width (px). The height follows the video (portrait 9:16 → 1920), capped to 16:9 tall. */
export const CARD_W = 1080
const MAX_H = 1920

export interface CardContent {
  title: string
  text: string
  /** Moment of the frame (s). */
  time: number
}

/**
 * Shareable result card (2026-12-01): what it shows. The top tip and its moment; a send: "Sent." at the middle of
 * the clip; no tips: the fall reason at the fall; else the middle with "Climb analyzed".
 */
export function cardContent(r: ResultJson, f: Pick<FeaturesJson, 'fps' | 'keypoints'>): CardContent {
  const mid = f.keypoints.length / (f.fps || 30) / 2
  const cue = r.cues[0]
  if (cue) return { title: cue.title, text: cue.text, time: cue.time }
  if (r.outcome === 'send') return { title: 'Sent.', text: 'Analyzed by Sendsei.', time: mid }
  if (r.fall) {
    const reason = fallReason(r.fall, r.wall?.class)
    if (reason.shown) return { title: reason.label, text: 'Why you fell, from your video.', time: r.fall.time }
  }
  return { title: 'Climb analyzed', text: 'Analyzed by Sendsei.', time: mid }
}

/** Greedy word wrap into at most `max` lines (the last one ends in "…" when cut). `measure` gives a string's width. */
export function wrapLines(text: string, width: number, measure: (s: string) => number, max: number): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let line = ''
  for (let k = 0; k < words.length; k++) {
    const next = line ? `${line} ${words[k]}` : words[k]
    if (measure(next) <= width || !line) {
      line = next
      continue
    }
    lines.push(line)
    line = words[k]
    if (lines.length === max) {
      line = ''
      break
    }
  }
  if (line) lines.push(line)
  if (lines.length > max || (lines.length === max && words.join(' ') !== lines.join(' '))) {
    lines.length = max
    let last = lines[max - 1]
    while (last && measure(`${last}…`) > width) last = last.replace(/\s*\S+$/, '')
    lines[max - 1] = `${last}…`
  }
  return lines
}

export const cardSize = (f: Pick<FeaturesJson, 'width' | 'height'>) => ({
  w: CARD_W,
  h: Math.min(MAX_H, Math.round((CARD_W * f.height) / f.width)),
})

/** Where the app lives (og:url from index.html, so a custom domain is one change there). */
export function siteUrl(): string {
  const og = document.querySelector('meta[property="og:url"]')?.getAttribute('content')
  return og && /^https?:/.test(og) ? og : new URL(import.meta.env.BASE_URL, location.origin).href
}

/** Token value from the design system (the canvas cannot read var()). */
const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('image'))
    img.src = src
  })
}

/** One frame of the video at `t`, from its own CORS-enabled element (so the canvas is not tainted). */
function grabFrame(url: string, t: number): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video')
    v.crossOrigin = 'anonymous'
    v.muted = true
    v.playsInline = true
    v.preload = 'auto'
    const fail = () => reject(new Error('We could not read the video for the image. Reload the page, then try again.'))
    const timer = window.setTimeout(fail, 15000)
    v.onerror = fail
    v.onloadeddata = () => {
      v.currentTime = Math.max(0.05, Math.min(t, (v.duration || t) - 0.05))
    }
    v.onseeked = () => {
      window.clearTimeout(timer)
      resolve(v)
    }
    v.src = url
  })
}

/**
 * Draws the card: the frame at the top tip's moment with the skeleton (`draw`, the player's overlay), a dark panel at
 * the bottom with the tip, and the Sendsei mark with the app's address. Returns a PNG.
 */
export async function renderShareCard(opts: {
  result: ResultJson
  features: FeaturesJson
  videoUrl: string
  draw: (ctx: CanvasRenderingContext2D, r: ResultJson, frame: number, unit: number) => void
  frameAt: (t: number) => number
}): Promise<Blob> {
  const { result, features: f, videoUrl } = opts
  const content = cardContent(result, f)
  const { w, h } = cardSize(f)
  const [video, head] = await Promise.all([grabFrame(videoUrl, content.time), loadImage(`${import.meta.env.BASE_URL}favicon.svg`)])
  await document.fonts.ready
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  ctx.fillStyle = token('--vc-stage-bg')
  ctx.fillRect(0, 0, w, h)
  // Frame: cover the card (crop the overflow, centered).
  const s = Math.max(w / f.width, h / f.height)
  const dx = (w - f.width * s) / 2
  const dy = (h - f.height * s) / 2
  ctx.drawImage(video, dx, dy, f.width * s, f.height * s)
  // Skeleton at that frame, in the video's own coordinates (lines about 2.5 px per css px, as on a phone).
  const atts = attemptsOf(result, video.duration || 0)
  const view = viewFor(result, atts[attemptAt(atts, content.time, 0)])
  ctx.save()
  ctx.setTransform(s, 0, 0, s, dx, dy)
  opts.draw(ctx, view, opts.frameAt(content.time), 2.5 / s)
  ctx.restore()
  video.removeAttribute('src')
  video.load()

  const ui = token('--font-ui')
  const glyph = token('--font-glyph')
  const fg = token('--vc-fg')
  const pad = 64
  // Bottom panel: tip title and text over a dark fade.
  ctx.font = `600 54px ${ui}`
  const titleLines = wrapLines(content.title, w - pad * 2, (x) => ctx.measureText(x).width, 2)
  ctx.font = `500 38px ${ui}`
  const textLines = wrapLines(content.text, w - pad * 2, (x) => ctx.measureText(x).width, 4)
  const panelH = 120 + titleLines.length * 64 + textLines.length * 50 + 150
  const grad = ctx.createLinearGradient(0, h - panelH - 160, 0, h)
  grad.addColorStop(0, 'transparent')
  grad.addColorStop(0.3, token('--vc-card'))
  grad.addColorStop(1, token('--vc-card'))
  ctx.fillStyle = grad
  ctx.fillRect(0, h - panelH - 160, w, panelH + 160)
  let y = h - panelH + 60
  ctx.fillStyle = fg
  ctx.textBaseline = 'top'
  ctx.font = `600 54px ${ui}`
  for (const l of titleLines) {
    ctx.fillText(l, pad, y)
    y += 64
  }
  y += 12
  ctx.font = `500 38px ${ui}`
  for (const l of textLines) {
    ctx.fillText(l, pad, y)
    y += 50
  }
  // Mark: the sensei head, SENDSEI, and the address.
  const markY = h - 120
  ctx.drawImage(head, pad, markY - 8, 64, 64)
  ctx.font = `400 40px ${glyph}`
  ctx.fillText('SENDSEI', pad + 84, markY + 4)
  ctx.font = `500 30px ${ui}`
  ctx.fillStyle = token('--cog')
  const address = siteUrl().replace(/^https?:\/\//, '').replace(/\/$/, '')
  ctx.textAlign = 'right'
  ctx.fillText(address, w - pad, markY + 12)
  ctx.textAlign = 'left'
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('We could not make the image.'))), 'image/png'))
}
