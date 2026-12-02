import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { canNotify, finishedJobs, jobLink, noticeText, type Finished } from '../lib/readyNotice'
import { requireSupabase } from '../lib/supabase'
import type { Job, JobStatus } from '../lib/types'

const SHOW_MS = 8000

/**
 * Job-ready notice (2026-12-01), mounted once for a signed-in user: when a video this tab saw pending finishes, a
 * toast says so with View (unless the page already shows that video), and when the tab is hidden and the user
 * allowed it, a system notification does too (a tap focuses the tab and opens the video).
 */
export function ReadyNotice({ userId }: { userId: string }) {
  const nav = useNavigate()
  const { pathname } = useLocation()
  const here = useRef(pathname)
  useEffect(() => {
    here.current = pathname
  }, [pathname])
  const [notice, setNotice] = useState<{ text: string; to: string; error: boolean } | null>(null)
  const timer = useRef(0)

  useEffect(() => {
    const sb = requireSupabase()
    const seen = new Map<string, JobStatus>()
    let cancelled = false
    sb.from('jobs')
      .select('id,status,group_id')
      .eq('user_id', userId)
      .in('status', ['uploaded', 'analyzing'])
      .then(({ data }) => {
        if (cancelled) return
        for (const j of (data ?? []) as Pick<Job, 'id' | 'status'>[]) if (!seen.has(j.id)) seen.set(j.id, j.status)
      })
    const announce = (f: Finished) => {
      const text = noticeText(f)
      if (!text) return
      const first = f.ready[0] ?? f.failed[0]
      const to = f.ready.length + f.failed.length === 1 ? jobLink(first) : '/jobs'
      const onPage = here.current === to.split('?')[0] && (!first.group_id || f.ready.length + f.failed.length === 1)
      if (document.hidden && canNotify()) {
        const n = new Notification('Sendsei', { body: text, icon: `${import.meta.env.BASE_URL}apple-touch-icon.png`, tag: `ready-${first.id}` })
        n.onclick = () => {
          window.focus()
          nav(to)
          n.close()
        }
      }
      if (onPage) return
      window.clearTimeout(timer.current)
      setNotice({ text, to, error: f.ready.length === 0 })
      timer.current = window.setTimeout(() => setNotice(null), SHOW_MS)
    }
    const channel = sb
      .channel(`jobs-ready-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'jobs', filter: `user_id=eq.${userId}` }, (p) => {
        if (p.eventType === 'DELETE') return
        announce(finishedJobs(seen, [p.new as Job]))
      })
      .subscribe()
    return () => {
      cancelled = true
      window.clearTimeout(timer.current)
      sb.removeChannel(channel)
    }
  }, [userId, nav])

  if (!notice) return null
  return createPortal(
    <div className={'toast' + (notice.error ? ' error' : '')} role="status">
      <p>{notice.text}</p>
      <button
        type="button"
        className="link-btn"
        onClick={() => {
          setNotice(null)
          nav(notice.to)
        }}
      >
        View
      </button>
    </div>,
    document.body,
  )
}

/**
 * "Notify me when it's ready" (upload step 4): asks for the system notification permission, from a tap. Hidden where
 * the browser has no notifications, or once the user allowed or blocked them.
 */
export function NotifyOptIn() {
  const [perm, setPerm] = useState(() => (typeof Notification === 'function' ? Notification.permission : 'denied'))
  if (perm !== 'default') return perm === 'granted' ? <p className="muted small">We will notify you when your videos are ready.</p> : null
  return (
    <button type="button" className="link-btn small" onClick={() => Notification.requestPermission().then(setPerm)}>
      Notify me when they are ready
    </button>
  )
}

/**
 * Account page (2026-12-01): the same browser permission as a setting line. Off: a button that asks. On: says so.
 * Blocked: where to change it. Hidden where the browser has no notifications.
 */
export function NotifySetting() {
  const [perm, setPerm] = useState(() => (typeof Notification === 'function' ? Notification.permission : null))
  if (perm === null) return null
  return (
    <div className="account-row">
      <div>
        <p className="account-row-title">Notify me when my videos are ready</p>
        <p className="muted small">
          {perm === 'granted' ? 'On for this browser.' : perm === 'denied' ? 'Blocked. Turn notifications on in your browser settings.' : 'Off.'}
        </p>
      </div>
      {perm === 'default' && (
        <button type="button" className="btn small ghost" onClick={() => Notification.requestPermission().then(setPerm)}>
          Turn on
        </button>
      )}
    </div>
  )
}
