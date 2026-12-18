/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DISMISS_DAYS, dismissExpired, installMode, isIOSSafari, isMobile, isStandalone, landingMode, readDismissed, showDesktopQr } from './install.ts'

const IPHONE_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
const IPHONE_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.6478.153 Mobile/15E148 Safari/604.1'
const IPHONE_INSTAGRAM = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.0.1.1'
const IPHONE_HOME_SCREEN = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
const ANDROID_CHROME = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36'
const MAC_SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15'

test('standalone: display-mode or iOS navigator.standalone', () => {
  assert.equal(isStandalone({ displayStandalone: true }), true)
  assert.equal(isStandalone({ navStandalone: true }), true)
  assert.equal(isStandalone({ displayStandalone: false, navStandalone: false }), false)
  assert.equal(isStandalone({}), false)
})

test('iOS Safari vs other iOS browsers', () => {
  assert.equal(isIOSSafari({ ua: IPHONE_SAFARI }), true)
  assert.equal(isIOSSafari({ ua: IPHONE_CHROME }), false)
  assert.equal(isIOSSafari({ ua: IPHONE_INSTAGRAM }), false)
  assert.equal(isIOSSafari({ ua: ANDROID_CHROME }), false)
  // iPadOS Safari says "Macintosh" but has touch.
  assert.equal(isIOSSafari({ ua: MAC_SAFARI, platform: 'MacIntel', maxTouchPoints: 5 }), true)
  assert.equal(isIOSSafari({ ua: MAC_SAFARI, platform: 'MacIntel', maxTouchPoints: 0 }), false)
  // An Android UA is never iOS, even if the platform string says MacIntel.
  assert.equal(isIOSSafari({ ua: ANDROID_CHROME, platform: 'MacIntel', maxTouchPoints: 5 }), false)
  assert.equal(installMode({ ua: ANDROID_CHROME, platform: 'MacIntel', maxTouchPoints: 5, canPrompt: true }), 'android')
})

test('installMode: phones in a browser tab only', () => {
  assert.equal(installMode({ ua: IPHONE_SAFARI }), 'ios-safari')
  assert.equal(installMode({ ua: IPHONE_CHROME }), 'ios-other')
  assert.equal(installMode({ ua: IPHONE_INSTAGRAM }), 'ios-other')
  assert.equal(installMode({ ua: ANDROID_CHROME, canPrompt: true }), 'android')
  // Android without the install event (Firefox, or not installable): no prompt.
  assert.equal(installMode({ ua: ANDROID_CHROME, canPrompt: false }), 'none')
  // Installed (either signal) or desktop: nothing.
  assert.equal(installMode({ ua: IPHONE_SAFARI, navStandalone: true }), 'none')
  assert.equal(installMode({ ua: IPHONE_HOME_SCREEN, navStandalone: true }), 'none')
  assert.equal(installMode({ ua: ANDROID_CHROME, canPrompt: true, displayStandalone: true }), 'none')
  assert.equal(installMode({ ua: MAC_SAFARI, platform: 'MacIntel', maxTouchPoints: 0 }), 'none')
})

test('dismissal: gone for 14 days, then back; bad values do not block', () => {
  const now = 1_800_000_000_000
  const day = 86_400_000
  assert.equal(DISMISS_DAYS, 14)
  assert.equal(dismissExpired(null, now), true)
  assert.equal(dismissExpired(now - day, now), false)
  assert.equal(dismissExpired(now - 13 * day, now), false)
  assert.equal(dismissExpired(now - 14 * day, now), true)
  assert.equal(dismissExpired(NaN, now), true)
  assert.equal(dismissExpired(now + day, now), true)
  assert.equal(readDismissed({ getItem: () => '123' }), 123)
  assert.equal(readDismissed({ getItem: () => null }), null)
  assert.equal(readDismissed({ getItem: () => { throw new Error('blocked') } }), null)
  assert.equal(readDismissed(null), null)
})

// Public page top bar (2026-12-18): Get the app on a phone or tablet browser tab, Log in everywhere else.
const base = { platform: 'iPhone', maxTouchPoints: 5 }
test('landingMode: iPhone Safari in a tab gets the steps', () => {
  assert.equal(landingMode({ ...base, ua: IPHONE_SAFARI }), 'ios-safari')
})
test('landingMode: other iOS browsers get the open-in-Safari steps', () => {
  assert.equal(landingMode({ ...base, ua: IPHONE_CHROME }), 'ios-other')
  assert.equal(landingMode({ ...base, ua: IPHONE_INSTAGRAM }), 'ios-other')
})
test('landingMode: Android uses the native prompt when Chrome fired the event, else the menu steps', () => {
  assert.equal(landingMode({ ua: ANDROID_CHROME, canPrompt: true }), 'prompt')
  assert.equal(landingMode({ ua: ANDROID_CHROME, canPrompt: false }), 'android-menu')
  assert.equal(landingMode({ ua: ANDROID_CHROME }), 'android-menu')
})
test('landingMode: the installed app shows Log in (display-mode or navigator.standalone)', () => {
  assert.equal(landingMode({ ...base, ua: IPHONE_HOME_SCREEN, navStandalone: true }), 'login')
  assert.equal(landingMode({ ...base, ua: IPHONE_SAFARI, navStandalone: true }), 'login')
  assert.equal(landingMode({ ua: ANDROID_CHROME, displayStandalone: true, canPrompt: true }), 'login')
})
test('landingMode: desktop shows Log in, even if the install event fired', () => {
  assert.equal(landingMode({ ua: MAC_SAFARI, platform: 'MacIntel', maxTouchPoints: 0 }), 'login')
  assert.equal(landingMode({ ua: MAC_SAFARI, platform: 'MacIntel', maxTouchPoints: 0, canPrompt: true }), 'login')
})
test('landingMode: iPadOS (says Macintosh, has touch) counts as mobile', () => {
  assert.equal(landingMode({ ua: MAC_SAFARI, platform: 'MacIntel', maxTouchPoints: 5 }), 'ios-safari')
  assert.equal(isMobile({ ua: MAC_SAFARI, platform: 'MacIntel', maxTouchPoints: 5 }), true)
  assert.equal(isMobile({ ua: MAC_SAFARI, platform: 'MacIntel', maxTouchPoints: 0 }), false)
})

test('showDesktopQr: desktop with a mouse, not installed', () => {
  const mac = { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15', platform: 'MacIntel', maxTouchPoints: 0 }
  assert.equal(showDesktopQr({ ...mac, finePointer: true }), true)
  assert.equal(showDesktopQr({ ...mac, finePointer: false }), false)
  assert.equal(showDesktopQr({ ...mac }), false)
  assert.equal(showDesktopQr({ ...mac, finePointer: true, displayStandalone: true }), false)
  assert.equal(showDesktopQr({ ua: ANDROID_CHROME, finePointer: true }), false)
  assert.equal(showDesktopQr({ ...base, ua: IPHONE_SAFARI, finePointer: true }), false)
})
