/**
 * DEV-only fake mode (localhost `/dev/start`): while on, analytics writes are off and Start leaves for the dev end screen.
 * `import.meta.env.DEV` is a build-time constant, so every check below is removed from the production build.
 */
let active = false
export const devFakeActive = (): boolean => import.meta.env.DEV && active
export function setDevFakeActive(v: boolean): void {
  if (import.meta.env.DEV) active = v
}
