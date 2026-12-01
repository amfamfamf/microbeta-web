/**
 * Contract v1.29 §5 (free limits): a random id for this browser, made once and kept in localStorage, sent as
 * `X-Device-Id` on the calls that make new videos (POST /uploads, POST /groups, POST /jobs/{id}/start). The API keeps
 * only a keyed hash. Storage blocked: no id (the API then applies the account limit only).
 */
const KEY = 'ss-device-id'

export function deviceId(): string | null {
  try {
    let id = localStorage.getItem(KEY)
    if (!id || !/^[0-9a-f-]{36}$/.test(id)) {
      id = crypto.randomUUID()
      localStorage.setItem(KEY, id)
    }
    return id
  } catch {
    return null
  }
}

/** The header for those calls (empty when there is no id). */
export const deviceHeader = (): Record<string, string> => {
  const id = deviceId()
  return id ? { 'X-Device-Id': id } : {}
}
