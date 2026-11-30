import { useRef } from 'react'
import { useNavigate } from 'react-router-dom'

interface Props {
  /** Called with the chosen file. Without it, the button opens the upload screen with the file. */
  onPick?: (file: File) => void
  label?: string
  variant?: 'primary' | 'ghost'
  size?: 'small' | 'medium' | 'wide'
  disabled?: boolean
}

/**
 * The one way to start an upload, with no menu of our own (fewest taps):
 * - "Add videos" opens the file input directly (accept="video/*", multiple, no capture). iOS then shows its own sheet
 *   (Photo Library / Take Video / Choose File): no accept value skips it, a web page cannot open the library
 *   directly. Android opens its photo/video picker, desktop the file dialog.
 * - "Record" (secondary) opens the camera directly (capture="environment"). Touch devices only: CSS shows it for
 *   (any-pointer: coarse); no user-agent sniffing.
 * 2 or more files go to the group upload (it adds them once and clears location.state), 1 to the single upload.
 */
export function AddVideo({ onPick, label = 'Add videos', variant = 'primary', size = 'medium', disabled }: Props) {
  const nav = useNavigate()
  const pickRef = useRef<HTMLInputElement>(null)
  const recordRef = useRef<HTMLInputElement>(null)

  const chosen = (files: FileList | null) => {
    const list = Array.from(files ?? [])
    if (!list.length) return
    // Several videos at once: the group upload sorts them into routes (it reads location.state.files).
    if (list.length > 1) return nav('/groups/new', { state: { files: list } })
    if (onPick) onPick(list[0])
    else nav('/upload', { state: { file: list[0] } })
  }

  const cls = (base: string) =>
    ['btn', base, size === 'small' ? 'small' : '', size === 'wide' ? 'wide' : ''].filter(Boolean).join(' ')

  return (
    <div className={'add-video' + (size === 'wide' ? ' wide' : '')}>
      {/* A click on the button clicks the hidden input inside the same tap, so the OS picker opens directly. */}
      <button type="button" className={cls(variant === 'ghost' ? 'ghost' : '')} disabled={disabled} onClick={() => pickRef.current?.click()}>
        {label}
      </button>
      <button
        type="button"
        className="btn ghost small record-btn"
        disabled={disabled}
        onClick={() => recordRef.current?.click()}
      >
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden focusable="false" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="6" width="13" height="12" rx="2" />
          <path d="m16 10 5-3v10l-5-3z" />
        </svg>
        Record
      </button>
      <input
        ref={pickRef}
        type="file"
        accept="video/*"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          chosen(e.target.files)
          e.target.value = ''
        }}
      />
      <input
        ref={recordRef}
        type="file"
        accept="video/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          chosen(e.target.files)
          e.target.value = ''
        }}
      />
    </div>
  )
}
