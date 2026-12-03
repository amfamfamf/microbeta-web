import { draftFromExtract, readExtract, TEXT_MAX, type Draft, type Extracted, type Injury } from './recovery.ts'

/**
 * Recovery flow state that outlives the page (bottom-nav switch, reload): the text in "Describe", the extract that is
 * running ("Reading…") and the "Is this right?" draft (new, or editing one injury). One small store per browser tab,
 * kept per user in sessionStorage. Never holds a recovery plan, an injury list or a red-flag result beyond the one
 * boolean the Confirm banner needs. Pure: the extract call is passed in, so it is testable without the network.
 */
export type RecoveryFlow =
  | { step: 'describe'; text: string }
  | { step: 'reading'; text: string }
  | { step: 'confirm'; drafts: Draft[]; redFlag: boolean; unread: boolean; replaces: string[]; saving: boolean }
  /** The injuries are saved; their plans are being written. Never saved to storage. */
  | { step: 'writing' }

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
    // `draft` (one) is the first version of this value.
    const list: unknown[] = Array.isArray(o?.drafts) ? o.drafts : o?.draft ? [o.draft] : []
    const drafts = list.filter((d): d is Draft => typeof (d as Draft)?.text === 'string').map((d) => ({ ...draftFromExtract(d.text, null), ...d }))
    if (o?.step === 'confirm' && drafts.length > 0)
      return {
        step: 'confirm',
        drafts,
        saving: false,
        redFlag: o.redFlag === true,
        unread: o.unread === true,
        replaces: Array.isArray(o.replaces) ? o.replaces.filter((x: unknown): x is string => typeof x === 'string') : [],
      }
  } catch {
    // Damaged value: ignore it.
  }
  return null
}

/** What the page gives the store: save one draft (returns the saved injury), then write the plans. */
export interface Io {
  save: (d: Draft) => Promise<Injury>
  plan: (saved: Injury[]) => Promise<void>
  /** Once every new injury is saved: drop the injuries (and plans) these ids name. */
  replace?: (ids: string[]) => Promise<void>
}
const msg = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.')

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
      // "Reading" is saved as plain "describe": after a reload the request is gone, but the words are not. "Writing"
      // means the injuries are saved: nothing to keep.
      const v = f?.step === 'reading' ? { step: 'describe', text: f.text } : f?.step === 'writing' ? null : f?.step === 'confirm' ? { ...f, saving: false } : f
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

  /** Save the drafts together (a saved one is never sent again), then the plans. A failure keeps the ones that failed. */
  const saveAll = async (k: string, mine: number, drafts: Draft[], io: Io, fail: (left: Draft[], error: string) => RecoverySnap, replaces: string[]) => {
    // Saved together; the ones that worked are kept (in order) and never sent again.
    const results = await Promise.allSettled(drafts.map((d) => io.save(d)))
    const saved = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
    const failed = results.flatMap((r, n) => (r.status === 'rejected' ? [{ d: drafts[n], e: r.reason }] : []))
    if (failed.length) {
      if (runs.get(k) === mine) set(k, fail(failed.map((f) => f.d), msg(failed[0].e)))
      if (saved.length) await io.plan(saved).catch(() => undefined)
      return
    }
    // All saved: the old injuries and plans go (a failed save above leaves them as they were).
    await io.replace?.(replaces).catch(() => undefined)
    if (runs.get(k) === mine) set(k, { flow: { step: 'writing' }, error: null })
    await io.plan(saved).catch(() => undefined)
    if (runs.get(k) === mine) set(k, EMPTY)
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
    /**
     * Continue: read the text. It keeps running when the page is gone; the result lands here. When every injury is
     * complete and there is no red flag, the injuries are saved and their plans written without Confirm; a failed save
     * falls back to Confirm with what is left and the error.
     */
    async startExtract(k: string, t: string, io: Io & { extract: (text: string) => Promise<Extracted>; replaces?: string[] }) {
      const mine = ++run
      runs.set(k, mine)
      set(k, { flow: { step: 'reading', text: t }, error: null })
      let r
      try {
        r = readExtract(t, await io.extract(t))
      } catch (e) {
        if (runs.get(k) !== mine) return
        set(k, { flow: { step: 'describe', text: t }, error: msg(e) })
        return
      }
      if (runs.get(k) !== mine) return
      const confirm = (drafts: Draft[], error: string | null): RecoverySnap => ({
        flow: { step: 'confirm', drafts, redFlag: r.redFlag, unread: r.unread, replaces: io.replaces ?? [], saving: false },
        error,
      })
      if (!r.auto) return set(k, confirm(r.drafts, null))
      await saveAll(k, mine, r.drafts, { ...io }, (left, e) => confirm(left, e), io.replaces ?? [])
    },
    /** "Make my recovery plan" on Confirm (new injuries): save them all, then write the plans. */
    async submit(k: string, io: Io) {
      const f = get(k).flow
      if (f?.step !== 'confirm' || f.saving) return
      const mine = ++run
      runs.set(k, mine)
      set(k, { flow: { ...f, saving: true }, error: null })
      await saveAll(k, mine, f.drafts, io, (left, e) => ({ flow: { ...f, drafts: left, saving: false }, error: e }), f.replaces)
    },
    /**
     * "Update my plan" with an empty field: remove every injury (their plans go with them; the server rebuilds the
     * training plan). No extract call. Runs on if the page is gone; a failure goes back to an empty Describe with the error.
     */
    async clearInjuries(k: string, remove: () => Promise<void>) {
      const mine = ++run
      runs.set(k, mine)
      set(k, { flow: { step: 'writing' }, error: null })
      try {
        await remove()
      } catch (e) {
        if (runs.get(k) === mine) set(k, { flow: { step: 'describe', text: '' }, error: msg(e) })
        return
      }
      if (runs.get(k) === mine) set(k, EMPTY)
    },
    setDrafts(k: string, drafts: Draft[]) {
      const f = get(k).flow
      if (f?.step === 'confirm' && !f.saving) set(k, { flow: { ...f, drafts }, error: null })
    },
    /** "Change what I wrote": back to Describe with the words. */
    rewrite(k: string) {
      const f = get(k).flow
      if (f?.step === 'confirm' && !f.saving) set(k, { flow: { step: 'describe', text: f.drafts[0]?.text ?? '' }, error: null })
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
