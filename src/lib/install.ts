/**
 * Add to Home Screen (2026-12-17). Pure helpers: is the app open as an installed web app (standalone) or in a browser
 * tab, which kind of phone browser is it, which prompt fits, and when a dismissed prompt may come back.
 */
export type InstallMode =
  /** Installed (standalone) or not a phone/tablet: no prompt. */
  | 'none'
  /** Chrome on Android fired `beforeinstallprompt`: a real Install button. */
  | 'android'
  /** Safari on iPhone or iPad: show the steps (Share, Add to Home Screen). */
  | 'ios-safari'
  /** Chrome, Firefox, an in-app browser… on iOS: ask to open the page in Safari. */
  | 'ios-other'

export interface InstallEnv {
  ua: string
  platform?: string
  maxTouchPoints?: number
  /** `matchMedia('(display-mode: standalone)').matches` */
  displayStandalone?: boolean
  /** iOS only: `navigator.standalone` */
  navStandalone?: boolean
  /** Chrome fired `beforeinstallprompt` and the event is still unused. */
  canPrompt?: boolean
  /** `matchMedia('(hover: hover) and (pointer: fine)').matches`: a mouse or trackpad. */
  finePointer?: boolean
}

/** Opened from the home screen (installed web app), not in a browser tab. */
export const isStandalone = (e: Pick<InstallEnv, 'displayStandalone' | 'navStandalone'>): boolean => !!e.displayStandalone || e.navStandalone === true

/** iPhone, iPod, or iPad (iPadOS says "Macintosh" but has a touch screen). */
export function isIOS(e: Pick<InstallEnv, 'ua' | 'platform' | 'maxTouchPoints'>): boolean {
  if (/Android/i.test(e.ua)) return false // a touch device that says MacIntel but is Android (emulators)
  return /iPhone|iPad|iPod/.test(e.ua) || (e.platform === 'MacIntel' && (e.maxTouchPoints ?? 0) > 1)
}

/** Real Safari on iOS: not Chrome, Firefox, Edge, Opera, Google app, or an app's own browser (Instagram, Facebook…). */
export function isIOSSafari(e: Pick<InstallEnv, 'ua' | 'platform' | 'maxTouchPoints'>): boolean {
  if (!isIOS(e)) return false
  if (/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|GSA\/|DuckDuckGo|Instagram|FBAN|FBAV|FB_IAB|Line\/|MicroMessenger|Snapchat|TikTok|Twitter/i.test(e.ua)) return false
  return /Safari\//.test(e.ua)
}

/** Which prompt fits, or 'none'. Phones and tablets in a browser tab only; Android needs the browser's own install event. */
export function installMode(e: InstallEnv): InstallMode {
  if (isStandalone(e)) return 'none'
  if (isIOS(e)) return isIOSSafari(e) ? 'ios-safari' : 'ios-other'
  if (/Android/i.test(e.ua) && e.canPrompt) return 'android'
  return 'none'
}

/** What the signed-out landing page shows in the top bar. */
export type LandingMode =
  /** Desktop, or the installed app: the normal "Log in" button. */
  | 'login'
  /** Android Chrome with the install event: "Get the app" opens the browser's own install prompt. */
  | 'prompt'
  /** Safari on iPhone or iPad: "Get the app" opens the steps (Share, Add to Home Screen). */
  | 'ios-safari'
  /** Other iOS browsers: the same steps, plus "open this page in Safari". */
  | 'ios-other'
  /** Android without the install event (Firefox, Samsung Internet, already offered…): steps with the browser menu. */
  | 'android-menu'

/** A phone or tablet: iOS (incl. iPadOS) or Android. */
export const isMobile = (e: Pick<InstallEnv, 'ua' | 'platform' | 'maxTouchPoints'>): boolean => isIOS(e) || /Android/i.test(e.ua)

/**
 * Top bar on the public page (2026-12-18). On a phone or tablet in a browser tab, "Get the app" (save to the home screen)
 * replaces "Log in". Installed app (standalone) and desktop keep "Log in".
 */
export function landingMode(e: InstallEnv): LandingMode {
  if (isStandalone(e) || !isMobile(e)) return 'login'
  if (isIOS(e)) return isIOSSafari(e) ? 'ios-safari' : 'ios-other'
  return e.canPrompt ? 'prompt' : 'android-menu'
}

export const DISMISS_KEY = 'ss-install-dismissed'
/** A dismissed prompt stays away this many days. */
export const DISMISS_DAYS = 14
const DAY_MS = 86_400_000

/** May the prompt show, given when it was last dismissed (ms since epoch, or null)? A bad or future time counts as not dismissed. */
export function dismissExpired(dismissedAt: number | null, now: number, days = DISMISS_DAYS): boolean {
  if (dismissedAt == null || !Number.isFinite(dismissedAt) || dismissedAt > now) return true
  return now - dismissedAt >= days * DAY_MS
}

export function readDismissed(storage: Pick<Storage, 'getItem'> | null): number | null {
  try {
    const v = storage?.getItem(DISMISS_KEY)
    return v ? Number(v) : null
  } catch {
    return null
  }
}

/**
 * Desktop with a mouse, not the installed app: the top bar gets a "Get the app" button next to "Log in". Hover or focus
 * opens a card with a QR code to scan with a phone camera.
 */
export const showDesktopQr = (e: InstallEnv): boolean => !isStandalone(e) && !isMobile(e) && e.finePointer === true
