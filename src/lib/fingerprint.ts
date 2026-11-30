/** v1.26: 2 MB = 2 097 152 bytes; files of 4 MB (4 194 304 bytes) or less are hashed whole. */
export const FP_PART = 2 * 1024 * 1024

/**
 * Duplicate-upload fingerprint (contract v1.26): "v1:" + size + ":" + lowercase hex SHA-256 of the first 2 MB followed
 * by the last 2 MB (the whole file when it is 4 MB or less). Reads at most 4 MB with `slice`, never the whole file.
 */
export async function fingerprint(file: Blob): Promise<string> {
  const size = file.size
  const parts = size <= 2 * FP_PART ? [file] : [file.slice(0, FP_PART), file.slice(size - FP_PART, size)]
  const bufs = await Promise.all(parts.map((p) => p.arrayBuffer()))
  const joined = new Uint8Array(bufs.reduce((n, b) => n + b.byteLength, 0))
  let at = 0
  for (const b of bufs) {
    joined.set(new Uint8Array(b), at)
    at += b.byteLength
  }
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', joined))
  const hex = Array.from(digest, (x) => x.toString(16).padStart(2, '0')).join('')
  return `v1:${size}:${hex}`
}
