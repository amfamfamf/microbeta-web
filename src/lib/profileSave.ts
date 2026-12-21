import { isSettled, planInputsKey, profileUpsert, toRow, type ProfileForm, type ProfileRow, type StrengthTests } from './profile.ts'

/**
 * The profile save step the autosave runs (2026-12-17): turn the form into a row, skip it when nothing changed since the
 * last write, write it, remember it. Pure of React so it can be tested: edit → leave the page → the row is written.
 * `upsert` throws on failure (the autosave reports it and the next change tries again).
 */
export function createProfileSave({
  uid,
  getForm,
  upsert,
  trainDaysOn,
  equipmentOn,
  edgeOn = false,
  repeatersEdgeOn = false,
  onSaving,
  onSaved,
}: {
  uid: string
  getForm: () => ProfileForm | null
  upsert: (payload: Record<string, unknown>) => Promise<void>
  trainDaysOn: boolean
  equipmentOn: boolean
  /** v1.60: send `finger_edge_mm` / `campus_rung_mm` (EDGE_ON). */
  edgeOn?: boolean
  /** v1.77: send `repeaters_edge_mm` (REPEATERS_EDGE_ON). */
  repeatersEdgeOn?: boolean
  onSaving?: () => void
  onSaved?: (row: ProfileRow, planChanged: boolean) => void
}) {
  let savedTests: StrengthTests | null = null
  let lastPayload: string | null = null
  let latest: ProfileRow | null = null
  const payloadOf = (row: ProfileRow) => ({ user_id: uid, ...profileUpsert(row, trainDaysOn, equipmentOn, edgeOn, repeatersEdgeOn) })
  return {
    /** What is stored now (the form was just loaded from it): the baseline "nothing changed" is measured against. */
    seed(stored: ProfileRow | null, form: ProfileForm) {
      savedTests = stored?.strength_tests ?? null
      const { row } = toRow(form, undefined, savedTests)
      if (row) {
        lastPayload = JSON.stringify(payloadOf(row))
        latest = row
      }
      return row
    },
    latestRow: () => latest,
    async save() {
      const f = getForm()
      if (!f || !isSettled(f)) return // half-typed: the blur will normalize it, then it saves
      const { row } = toRow(f, undefined, savedTests)
      if (!row) return
      const payload = payloadOf(row)
      const key = JSON.stringify(payload)
      if (key === lastPayload) return // nothing really changed
      onSaving?.()
      await upsert(payload)
      lastPayload = key
      savedTests = row.strength_tests
      const planChanged = planInputsKey(row) !== (latest ? planInputsKey(latest) : null)
      latest = row
      onSaved?.(row, planChanged)
    },
  }
}
