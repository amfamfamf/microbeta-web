import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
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

/** Share icon button for a job: makes a share link (once), then shares or copies it. */
export function ShareButton({ job, className }: { job: Job; className?: string }) {
  const [url, setUrl] = useState<string | null>(null)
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
  return (
    <ShareLink
      className={className}
      getLink={makeLink}
      title="My climbing fall, analyzed"
      note="The link works until you delete the video."
      failText={(e) =>
        // RLS 42501: the database still refuses links for videos saved before v1.21 as "not me" or a saved post,
        // until migration 20261208000000_drop_is_me_gating is applied.
        (e as { code?: string } | null)?.code === '42501'
          ? 'This video cannot be shared yet. Sharing for it turns on with the next update.'
          : 'We could not make a share link. Check your connection, then tap Share again.'
      }
    />
  )
}

interface ShareLinkProps {
  /** The link to share (made on tap). */
  getLink: () => Promise<string>
  title: string
  /** Added after "Shared." / "Link copied." */
  note?: string
  /** The error toast: fixed text, or text chosen from the error. */
  failText?: string | ((e: unknown) => string)
  className?: string
}

/** Share icon button: opens the system share sheet where there is one, else copies the link. Result in a toast. */
export function ShareLink({ getLink, title, note, failText, className = 'float-btn' }: ShareLinkProps) {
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
      show({ text: `Link copied.${note ? ` ${note}` : ''}` })
    } catch {
      show({ text: `Copy this link.${note ? ` ${note}` : ''}`, link })
    }
  }

  const share = async () => {
    setBusy(true)
    try {
      const link = await getLink()
      if (navigator.share) {
        try {
          await navigator.share({ title, url: link })
          show({ text: `Shared.${note ? ` ${note}` : ''}` })
          return
        } catch {
          /* user closed the share sheet: fall back to copy */
        }
      }
      await copy(link)
    } catch (e) {
      const text = typeof failText === 'function' ? failText(e) : failText
      show({ text: text ?? 'We could not share the link. Tap Share again.', error: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        type="button"
        className={className}
        aria-label="Share"
        title="Share"
        aria-busy={busy}
        disabled={busy}
        onClick={share}
      >
        <ShareIcon />
      </button>
      {toast &&
        // In <body>: the button may sit inside a moving clip (transform) or a clipped video box.
        createPortal(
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
        </div>,
        document.body,
      )}
    </>
  )
}
