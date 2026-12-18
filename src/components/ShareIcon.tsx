/** iOS Share glyph (box with an arrow up), for the "Add to Home Screen" steps. */
export function ShareIcon({ size = 16 }: { size?: number }) {
  return (
    <svg className="install-share" viewBox="0 0 24 24" width={size} height={size} aria-label="Share" role="img" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v12M8 7l4-4 4 4M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
    </svg>
  )
}

/** "Add to Home Screen" glyph (rounded square with a plus). */
export function AddIcon({ size = 16 }: { size?: number }) {
  return (
    <svg className="install-share" viewBox="0 0 24 24" width={size} height={size} aria-label="Add to Home Screen" role="img" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M12 8v8M8 12h8" />
    </svg>
  )
}
