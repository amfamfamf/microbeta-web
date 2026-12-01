import { createContext, useContext, useSyncExternalStore } from 'react'
import type { Snapshot } from './uploadQueue'
import type { ManagerState, UploadManager } from './uploadRunner'

/** The signed-in user's upload manager (null when signed out). Provided by UploadsProvider, above the router. */
export const UploadsContext = createContext<UploadManager | null>(null)

const EMPTY: ManagerState = { routes: [], lost: [] }
const NO_SNAP: Snapshot = {}
const noop = () => () => {}

/** The manager plus its routes and the queue snapshot, re-rendered on change. */
export function useUploads(): { manager: UploadManager | null; state: ManagerState; snap: Snapshot } {
  const manager = useContext(UploadsContext)
  const state = useSyncExternalStore(manager?.subscribe ?? noop, manager?.getState ?? (() => EMPTY))
  const snap = useSyncExternalStore(manager?.queue.subscribe ?? noop, manager?.queue.getSnapshot ?? (() => NO_SNAP))
  return { manager, state, snap }
}
