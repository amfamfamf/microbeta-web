export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL ?? '').replace(/\/$/, '')
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY ?? ''
export const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')

export const isConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY && API_URL)

/** Site root (origin + Vite base), without the hash. Used for OAuth redirect and share links. */
export function siteRoot(): string {
  return window.location.origin + import.meta.env.BASE_URL
}

/** v1.27: up to 3 minutes (was 60 s). */
export const MAX_SECONDS = 180
/**
 * Pick-time sanity guard only (2 GB, decimal as phones show it): a 3-minute 4K60 iPhone clip is about 1.2–1.5 GB and
 * shrinks on the device (the file is streamed, never read whole). The real limits: 180 s here, 50 MB after
 * compression (POST /uploads).
 */
export const MAX_BYTES = 2_000_000_000
