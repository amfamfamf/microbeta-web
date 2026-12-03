import { draftFromExtract, draftFromInjury, TEXT_MAX, type Draft, type Extracted, type Injury } from './recovery.ts'

/**
 * Recovery flow state that outlives the page (bottom-nav switch, reload): the text in "Describe", the extract that is
 * running ("Reading…") and the "Is this right?" draft (new, or editing one injury). One small store per browser tab,
 * kept per user in sessionStorage. Never holds a recovery plan, an injury list or a red-flag result beyond the one
 * boolean the Confirm banner needs. Pure: the extract call is passed in, so it is testable without the network.
 */
export type RecoveryFlow =
  | { step: 'describe'; text: string }
  | { step: 'reading'; text: string }
  | { step: 'confirm'; draft: Draft; redFlag: boolean; unread: boolean; editingId: string | null }

export interface RecoverySnap {
  flow: RecoveryFlow | null
  /** Why the last "Continue" failed; the text stays. */
  error: string | null
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> & Partial<Pick<Storage, 'length' | 'key'>>

const PREFIX = 'ss-recovery-draft:'
const EMPTY: RecoverySnap = { flow: null, error: null }

const text = (v: unknown) => (typeof v === 'string' ? v.slice(0, TEXT_MAX) : '')

/** Only what the Confirm step needs; anything unexpected reads as "no saved flow". */
function parse(raw: string | null): RecoveryFlow | null {
  if (!raw) return null
  try {
    const o = JSON.parse(raw)
    if (o?.step === 'describe' && typeof o.text === 'string') return { step: 'describe', text: text(o.text) }
    if (o?.step === 'confirm' && o.draft && typeof o.draft.text === 'string')
      return {
        step: 'confirm',
        draft: { ...draftFromExtract(o.draft.text, null), ...o.draft },
        redFlag: o.redFlag === true,
        unread: o.unread === true,
        editingId: typeof o.editingId === 'string' ? o.editingId : null,
      }
  } catch {
    // Damaged value: ignore it.
  }
  return null
}

export function createRecoveryStore(storage: () => Store | null) {
  const mem = new Map<string, RecoverySnap>()
  const subs = new Set<() => void>()
  /** Per user: the extract that may still write its result (a newer start, Cancel or Clear voids it). */
  const runs = new Map<string, number>()
  let run = 0

  const read = (k: string): string | null => {
    try {
      return storage()?.getItem(PREFIX + k) ?? null
    } catch {
      return null
    }
  }
  const write = (k: string, f: RecoveryFlow | null) => {
    try {
      const s = storage()
      if (!s) return
      // "Reading" is saved as plain "describe": after a reload the request is gone, but the words are not.
      const v = f?.step === 'reading' ? { step: 'describe', text: f.text } : f
      if (v) s.setItem(PREFIX + k, JSON.stringify(v))
      else s.removeItem(PREFIX + k)
    } catch {
      // Storage blocked or full: the in-memory copy still works.
    }
  }
  const set = (k: string, snap: RecoverySnap) => {
    mem.set(k, snap)
    write(k, snap.flow)
    subs.forEach((f) => f())
  }

  const get = (k: string): RecoverySnap => {
    let s = mem.get(k)
    if (!s) {
      const flow = parse(read(k))
      s = flow ? { flow, error: null } : EMPTY
      mem.set(k, s)
    }
    return s
  }

  return {
    get,
    subscribe(f: () => void) {
      subs.add(f)
      return () => void subs.delete(f)
    },
    /** "Add another injury": an empty Describe. */
    open(k: string) {
      runs.delete(k)
      set(k, { flow: { step: 'describe', text: '' }, error: null })
    },
    setText(k: string, t: string) {
      if (get(k).flow?.step === 'reading') return
      set(k, { flow: { step: 'describe', text: t }, error: null })
    },
    /** Continue: read the text. It keeps running when the page is gone; the result lands here. */
    async startExtract(k: string, t: string, extract: (text: string) => Promise<Extracted>) {
      const mine = ++run
      runs.set(k, mine)
      set(k, { flow: { step: 'reading', text: t }, error: null })
      try {
        const x = await extract(t)
        if (runs.get(k) !== mine) return
        set(k, { flow: { step: 'confirm', draft: draftFromExtract(t, x), redFlag: x.red_flag, unread: x.source === 'none', editingId: null }, error: null })
      } catch (e) {
        if (runs.get(k) !== mine) return
        set(k, { flow: { step: 'describe', text: t }, error: e instanceof Error ? e.message : 'Something went wrong. Try again.' })
      }
    },
    setDraft(k: string, draft: Draft) {
      const f = get(k).flow
      if (f?.step === 'confirm') set(k, { flow: { ...f, draft }, error: null })
    },
    /** Edit an existing injury. */
    edit(k: string, injury: Injury) {
      runs.delete(k)
      set(k, { flow: { step: 'confirm', draft: draftFromInjury(injury), redFlag: false, unread: false, editingId: injury.id }, error: null })
    },
    /** "Change what I wrote": back to Describe with the words. */
    rewrite(k: string) {
      const f = get(k).flow
      if (f?.step === 'confirm') set(k, { flow: { step: 'describe', text: f.draft.text }, error: null })
    },
    setError(k: string, error: string | null) {
      set(k, { ...get(k), error })
    },
    /** Saved, cancelled or signed out. Also voids a running extract. */
    clear(k: string) {
      runs.delete(k)
      set(k, EMPTY)
    },
    /** Sign out: every user's saved flow on this device. */
    clearAll() {
      runs.clear()
      mem.clear()
      try {
        const s = storage()
        if (s?.key && typeof s.length === 'number') {
          const keys: string[] = []
          for (let i = 0; i < s.length; i++) keys.push(s.key(i) ?? '')
          for (const key of keys) if (key.startsWith(PREFIX)) s.removeItem(key)
        }
      } catch {
        // Ignore.
      }
      subs.forEach((f) => f())
    },
  }
}

export const recoveryDraft = createRecoveryStore(() => {
  try {
    return sessionStorage
  } catch {
    return null
  }
})
