import { useEffect, useRef, useState } from 'react'
import { siteRoot } from '../lib/env'
import { requireSupabase } from '../lib/supabase'
import { randomToken } from '../lib/token'
import type { Job } from '../lib/types'

const TOAST_MS = 4000

interface Toast {
  text: string
  error?: boolean
  /** Shown when the clipboard is blocked, so the viewer can copy the link by hand. */
  link?: string
}

const ShareIcon = () => (
  <svg
    viewBox="0 0 24 24"
    width="22"
    height="22"
    aria-hidden
    focusable="false"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" />
    <path d="M8 11H6.5A1.5 1.5 0 0 0 5 12.5v7A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-7a1.5 1.5 0 0 0-1.5-1.5H16" />
  </svg>
)

/** Share icon button: makes a share link, then opens the share sheet or copies the link. Result shows in a toast. */
export function ShareButton({ job }: { job: Job }) {
  const [url, setUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState<Toast | null>(null)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const show = (t: Toast) => {
    window.clearTimeout(timer.current)
    setToast(t)
    // A link to copy by hand stays until the viewer closes it.
    if (!t.link) timer.current = window.setTimeout(() => setToast(null), TOAST_MS)
  }

  const copy = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link)
      show({ text: 'Link copied. It works until you delete the video.' })
    } catch {
      show({ text: 'Copy this link. It works until you delete the video.', link })
    }
  }

  const makeLink = async (): Promise<string> => {
    if (url) return url
    const token = randomToken(32)
    const { error } = await requireSupabase().from('share_links').insert({
      token,
      job_id: job.id,
      user_id: job.user_id,
    })
    if (error) throw error
    const link = `${siteRoot()}#/s/${token}`
    setUrl(link)
    return link
  }

  const share = async () => {
    setBusy(true)
    try {
      const link = await makeLink()
      if (navigator.share) {
        try {
          await navigator.share({ title: 'My climbing fall, analyzed', url: link })
          show({ text: 'Shared. The link works until you delete the video.' })
          return
        } catch {
          /* user closed the share sheet: fall back to copy */
        }
      }
      await copy(link)
    } catch {
      show({ text: 'We could not make a share link. Check your connection, then tap Share again.', error: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        type="button"
        className="icon-btn"
        aria-label="Share"
        title="Share"
        aria-busy={busy}
        disabled={busy}
        onClick={share}
      >
        <ShareIcon />
      </button>
      {toast && (
        <div className={'toast' + (toast.error ? ' error' : '')} role={toast.error ? 'alert' : 'status'}>
          <p className={toast.error ? 'err' : undefined}>{toast.text}</p>
          {toast.link && (
            <>
              <input
                className="share-url"
                readOnly
                value={toast.link}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="Share link"
              />
              <button type="button" className="link-btn small" onClick={() => setToast(null)}>
                Close
              </button>
            </>
          )}
        </div>
      )}
    </>
  )
}
