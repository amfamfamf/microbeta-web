import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { isAdmin } from '../lib/admin'
import { useAuth } from '../lib/auth'
import { MoreMenu, type MoreItem } from './MoreMenu'

const PersonIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden focusable="false" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
  </svg>
)

/** The first letter of the first name, or null when there is no name. */
function initialOf(name: unknown): string | null {
  if (typeof name !== 'string') return null
  const first = Array.from(name.trim())[0]
  return first ? first.toLocaleUpperCase() : null
}

/** 32 px circle: the Google avatar, else the first initial, else a person icon. */
function Avatar({ url, name }: { url: string | null; name: unknown }) {
  const [broken, setBroken] = useState(false)
  const initial = initialOf(name)
  return (
    <span className="avatar" aria-hidden>
      {url && !broken ? (
        <img src={url} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
      ) : initial ? (
        initial
      ) : (
        <PersonIcon />
      )}
    </span>
  )
}

/**
 * Header account button (signed in only): the avatar opens a menu (the MoreMenu pattern: keyboard, Escape, outside
 * tap). Items in order; "Settings" and "Help" go above "Sign out" when they exist.
 */
export function AccountMenu() {
  const { session, signOut } = useAuth()
  const meta = (session?.user.user_metadata ?? {}) as Record<string, unknown>
  const url = typeof meta.avatar_url === 'string' ? meta.avatar_url : typeof meta.picture === 'string' ? meta.picture : null
  const nav = useNavigate()
  const items: MoreItem[] = [
    { label: 'Climber profile', onSelect: () => nav('/profile') },
    { label: 'Training plan', onSelect: () => nav('/plan') },
    ...(isAdmin(session?.user) ? [{ label: 'Admin', onSelect: () => nav('/admin') }] : []),
    { label: 'Sign out', onSelect: () => void signOut() },
  ]
  return (
    <MoreMenu
      label="Account"
      buttonClass="account-btn"
      icon={<Avatar url={url} name={meta.full_name ?? meta.name} />}
      items={items}
    />
  )
}
