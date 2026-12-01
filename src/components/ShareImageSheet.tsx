import { useEffect, useState } from 'react'
import { logEvent } from '../lib/analytics'
import type { LoadedResult } from '../lib/jobResult'
import { drawOverlay, frameAt } from '../lib/overlay'
import { renderShareCard, siteUrl } from '../lib/shareCard'
import { Sheet } from './Sheet'

type State = { phase: 'making' } | { phase: 'ready'; file: File; url: string } | { phase: 'error'; message: string }

/**
 * "Share as image" (2026-12-01): renders the card (the key frame with the skeleton, the top tip, the Sendsei mark and
 * the app's address), shows it, then Share (the system sheet with the image and the app link, where the browser can
 * share files), Save image (download) and Copy link (the app's address). Share runs from its own tap, because the
 * system sheet needs a fresh tap after the image is made.
 */
export function ShareImageSheet({ data, onClose }: { data: LoadedResult; onClose: () => void }) {
  const [state, setState] = useState<State>({ phase: 'making' })
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    let url = ''
    let live = true
    renderShareCard({
      result: data.result,
      features: data.features,
      videoUrl: data.videoUrl,
      draw: (ctx, r, frame, unit) => drawOverlay(ctx, data.features, r, frame, unit),
      frameAt: (t) => frameAt(t, data.features),
    })
      .then((blob) => {
        if (!live) return
        url = URL.createObjectURL(blob)
        setState({ phase: 'ready', file: new File([blob], 'sendsei-climb.png', { type: 'image/png' }), url })
      })
      .catch((e: Error) => live && setState({ phase: 'error', message: e.message || 'We could not make the image.' }))
    return () => {
      live = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [data])

  const link = siteUrl()
  const canShareFile = state.phase === 'ready' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [state.file] })
  const share = async () => {
    if (state.phase !== 'ready') return
    try {
      await navigator.share({ files: [state.file], title: 'My climb on Sendsei', text: `Analyzed by Sendsei: ${link}` })
      logEvent('share', { kind: 'image', method: 'native' })
    } catch {
      // Cancelled, or the sheet failed: the other buttons are still there.
    }
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      logEvent('share', { kind: 'image', method: 'copy' })
    } catch {
      setCopied(false)
    }
  }

  return (
    <Sheet title="Share as image" onClose={onClose} className="share-image-sheet">
      {state.phase === 'making' && (
        <p className="muted" role="status">
          Making the image…
        </p>
      )}
      {state.phase === 'error' && (
        <p className="err" role="alert">
          {state.message}
        </p>
      )}
      {state.phase === 'ready' && (
        <>
          <img className="share-image-preview" src={state.url} alt="Your share image: a frame of your climb with the top tip and the Sendsei name." />
          <div className="share-image-actions">
            {canShareFile && (
              <button type="button" className="btn wide" onClick={share}>
                Share
              </button>
            )}
            <a className={'btn wide' + (canShareFile ? ' ghost' : '')} href={state.url} download="sendsei-climb.png" onClick={() => logEvent('share', { kind: 'image', method: 'save' })}>
              Save image
            </a>
            <button type="button" className="btn wide ghost" onClick={copy}>
              {copied ? 'Link copied' : 'Copy link to Sendsei'}
            </button>
          </div>
        </>
      )}
    </Sheet>
  )
}
