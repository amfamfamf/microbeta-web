# Sendsei design system: Mono ice

**Source of truth:** [Sendsei design spec (artifact)](https://claude.ai/artifact/QnhpayiatkGb1XRDAp5Jey)
— spec sheet with live previews, phone and desktop frames. In that page, the system is
`data-system="mono" data-brand="ice"`: black-and-white technical structure with one ice-blue brand color.

**In code:** [`src/styles/tokens.css`](src/styles/tokens.css) holds every token. [`src/styles.css`](src/styles.css)
holds the components and uses only those tokens. Canvas overlay colors are in `COLORS` in
[`src/lib/overlay.ts`](src/lib/overlay.ts) and must match the `--ov-*` tokens.

When the artifact changes: update `tokens.css` first, then components, then this file.

## Color

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#F0FBFF` Ice 50 | `#06131C` | Page |
| `--surface` | `#FFFFFF` | `#0B1F2B` | Inputs, chips on cards |
| `--surface-2` | `#DDF4FD` Ice 100 | `#12293A` | Cards, alerts (the one card style) |
| `--surface-hover` | `#CDEDFA` | `#183449` | Hover fill of toggle buttons and disclosure rows |
| `--border` | `#C3E4F1` | `#1E3A4E` | Hairlines only |
| `--text` | `#06283A` Deep 900 | `#EAF8FF` | Text |
| `--text-muted` | `#3F6577` | `#9FC7D9` | Secondary text |
| `--primary` / `--on-primary` | `#06283A` / `#FFF` | `#8EE3FF` / `#06131C` | Primary button |
| `--accent` | `#0A7FA8` Glacier 700 | `#8EE3FF` | Links, focus ring |
| `--cog` | `#8EE3FF` Ice 300 | same | The one brand color: COG dot, active marker, scrubber thumb |
| `--success` / `--warning` / `--danger` | `#2E7D32` / `#8A5A00` / `#A4161A` | `#4CAF50` / `#E0A526` / `#FF8A80` | Status. Danger = errors only, always with an icon |

**Video overlay (same in both themes):** skeleton `#FFF`, COG `#8EE3FF` with glow, reach `#FFF`,
fall/outside `#B2B2B2`, outline `#06283A`. Line style always differs as well as color
(plumb = dashed, reach = arrow to the target hold's center, joint angle = ice arc + label).
Holds are never outlined on the result video (not the target hold, not the hold the user tapped).
Ghost (suggested movement, v1.11/v1.12): `--ov-ghost` Ice 300 at 45%, dashed bones, hollow joints, a hollow COG ring, no
face points, no outline, drawn under the real skeleton so it never reads as the climber. Its label tag
("Drive higher", or "Reach the hold" when no cue applies) sits above its head: label fill with `--ov-ghost-tag` text and a dashed edge.
Sender ghost (v1.22, your send mapped onto this attempt): the same drawing in `--ov-sender` (warm amber at 60%), tag
"Sender" in `--ov-sender-tag` (`#FFB547`), also under the real skeleton; it can show together with the ice ghost.
Overlay layers: skeleton (no face points) and COG always; plumb line, reach arrow and joint angles only for the
selected cue (`layersFor` in `src/lib/overlay.ts`). Base of support is never drawn. The reach arrow is off by default
(`REACH_LAYER_ON = false`, 2026-11-30): the target hold now comes from color only (right on 2 of 23 falls), so the
arrow mostly pointed at the wrong place. The code stays.

**Video controls (on the video, same in both themes):** `--vc-fg` `#FFF` (icons, scrubber fill, times),
`--vc-btn` / `--vc-btn-press` Deep 900 at 62% / 82% (play circles, icon buttons), `--vc-rail` white 40%, `--vc-scrim`
(Deep 900 gradient, 80% at the bottom edge to 0%), `--vc-scrim-top` (Deep 900, 35% at the top edge to 0%),
`--vc-focus` `#8EE3FF` (focus ring on the video; the page
`--accent` is too dark on video). Fall mark on the scrubber = `--ov-fall`, a solid 4×16 px tick.

Rules:
- Ice 300 is never text on a light background. On light screens it always has a Deep 900 outline or Deep 900 text on it.
- Red never stands for the brand.
- One primary-colored element per screen. Other buttons are `.btn.ghost`.
- Check every text/background pair against WCAG AA (4.5:1 body, 3:1 large text and icons).

## Type

| Role | Font | Size / line | Notes |
|---|---|---|---|
| Hero (landing h1) | `--font-hero`: Columna → **Cinzel** | 40/42 | Uppercase, 0.05em |
| H1, wordmark | `--font-glyph`: Friz Quadrata → **Marcellus** | 40/44 (logo 17/20) | Uppercase, 0.04em (logo 0.08em), weight 400 |
| H2, cue title | Barlow 600 | 22/28 (cue 19/25, secondary cue 18/22.5) | Sentence case |
| Eyebrow / h3 / category | Barlow 500 | 11/14 | Uppercase, 0.14em, muted |
| Body | Barlow 400 | 16/24 | Artifact says 15/22.5; we use 16 to meet its own "body ≥ 16 px" rule |
| Numbers | Barlow, `tabular-nums` | — | Ice drops mono type for numbers |

**Card type scale** (Plan, Recovery; tokens in `tokens.css`, used as `font: var(--type-x) var(--font-ui)`):
card title `--type-title` 600 18/24 · section label / sub-heading `--type-label` 600 15/20 · body and list rows `--type-body`
400 16/24 · meta `--type-meta` 400 14/20 (muted). Do not set ad-hoc sizes on card headings.

Columna and Friz Quadrata are commercial. **Buy desktop + web licenses before launch.** Until then the
open fallbacks (Cinzel, Marcellus, Barlow) load from Google Fonts in `index.html`.

## Shape, spacing, motion

- **Shape rule (v2): three radii only.**
  - `--r-pill` (full): anything you tap — every button, input, chip, toggle. Icon buttons are circles.
  - `--r-card` (16 px): anything that holds content — cards, alerts, upload area, video.
  - `--r-inner` (8 px): media or labels inside a container — thumbnails, labels on the video.
  - Tape tags keep their cut ends. A control next to a control always has the same shape.
- Buttons: large 52 (primary, full width, bottom of screen), medium 44 (default), small 36 (chips, inline).
  Pressed = darker + `scale(.98)`. Disabled = 40% opacity. Focus = 2 px `--accent` ring.
- Side padding (`--gutter`): 16 px mobile, 24 px ≥ 640, 32 px ≥ 1024.
- Stack gap (`--space-stack`): 16 px between stacked elements (`.stack`); also the on-video tip's gap to the controls.
- Cards: filled `--surface-2`, a 1 px `--border` edge (the page and card fills are only about 1.1:1 apart, so the edge helps), no shadow. Alerts: same fill plus a 3 px colored left edge.
- Top bar: frosted (`--frost`, blur 14 px).
- Motion: fast 120 ms, base 200 ms. Respect `prefers-reduced-motion`.
- Logo: the sensei head (`SenseiHead`, 26 px tall, about 32 wide) left of the SENDSEI wordmark, same 10 px gap. The
  head from the user's art (rice hat, face, brows, eyes, mustache, beard), simplified for 26 px: no hat weave, highlight
  dots or cheek blush; outlines about 1.5 px on screen. Still by default; while the link is hovered or keyboard-focused
  (`:focus-visible`), the beard sways twice, the eyes blink once and the hat tilts, then it settles (no hover on touch,
  so it stays still there). No motion at reduced motion. The outer silhouette (hat, face) uses `--ss-head-line`
  (`#06283A` light, `#EAF8FF` dark) so it does not vanish on the dark header. Negative vertical margins keep it out of
  the header height. The link's accessible name is "Sendsei, home". Favicon: unchanged (a still frame of the old
  stick figure, inline SVG, accent).
- Share and install metadata (index.html): `og:title` and `og:site_name` "Sendsei", `og:description` (the page
  description), `og:type` website; `public/manifest.webmanifest`: id, name and short_name "Sendsei", start_url/scope ".",
  display standalone, theme and background `#F0FBFF`, icons 192 and 512 (purpose "any" and "maskable": the hat sits
  inside the central 80%, so the same PNGs serve both) plus the SVG; `apple-touch-icon.png` (180) in index.html.
- Get the app (signed-out landing top bar, `DownloadButton.tsx`, `TopbarAuth`): on a mobile device that is not running
  as an installed app, the filled "Log in" button becomes a filled "Get the app" button. Standalone keeps
  "Log in"; desktop keeps "Log in" and adds the QR button below. Mode comes from `landingMode()` in `lib/install.ts` (login / prompt / ios-safari / ios-other /
  android-menu). Android with a captured `beforeinstallprompt`: tap calls the native prompt. Other cases open a
  `Sheet` with numbered steps (iOS: Share, Add to Home Screen, Add; iOS non-Safari adds "open in Safari first";
  Android without a prompt: browser menu, Install app). Step glyphs are 40 px `--accent` tiles with an inset
  `--edge` ring. The install event is captured once in `lib/installPrompt.ts`, shared with the bottom
  `InstallPrompt`. After an accepted install the button returns to "Log in". Other sign-in buttons (hero, feed end,
  plan card) are unchanged.
- Get the app on desktop (fine pointer, not installed; `DesktopGetApp` in `DownloadButton.tsx`, `showDesktopQr()`):
  a quiet (non-primary) small button beside "Log in". Hover or keyboard focus opens a white `.qr-card` (208 px, 20 px
  radius, `--edge` ring and soft shadow) under it with the QR and "Scan with your phone camera". It closes on
  mouse-leave, blur and Esc (pure rules in `lib/qrCard.ts`; Esc keeps it closed until the next enter or focus). The QR is
  an inline SVG (`role="img"`, aria-label "QR code to open Sendsei on your phone"), 4-module quiet zone, drawn in the
  fixed `--qr-fg` on `--qr-bg` tokens: dark on white in every theme, including Night ice. It encodes the public site
  link plus `?src=qr` (`qrLink()` in `lib/qr.ts`), made in the browser by `qrcode-generator` (MIT, no network). A
  landing with `?src=qr` counts as `landing_view` with clip `src_qr`.
- Loader (`Spinner` in Layout.tsx, every page and data load): `SenseiClimb`, the user's sensei animation
  (sendsei-climb.html) ported as is: inline SVG + JS (`src/components/sensei/`), 112 px wide (viewBox 320:480, so
  168 tall, `.sensei-loader`). The sensei climbs an endless route (one hand + the opposite foot per 0.85 s move), looping while
  the loader shows. `role="status"` with the visible label ("Loading…"). Reduced motion: one
  still frame. The small static status ring on Video analysis tiles is separate.
- Sendsei scenes (`SenseiFall`, `SenseiClimb`): the SVG and `frame()` of the user's two HTML files, unchanged except:
  ids prefixed per instance (two scenes on one page never share `<defs>` ids); a rAF clock that runs only while the
  scene is on screen (IntersectionObserver) and the tab is visible, stops on unmount, and does not jump ahead after a
  pause; attribute writes skipped when the value is unchanged; climb route slots get their `href` once. Beard sway,
  blink and sparks are CSS (`.ss-beard`, `.ss-eyes`, `.ss-spark`) inside `prefers-reduced-motion: no-preference`.
  No wall panel: the scene is transparent, so it sits on any surface (card, page, dark mode) without a box. The holds
  and decor fade out over the outer 15 % (two SVG masks, vertical and horizontal), so the climb's scrolling holds fade
  in and out at the top and bottom; the crash pad is in front and stays solid. The viewBox is trimmed to the content
  (fall `40 20 320 480`; the climb is cropped tighter, `98 115 204 306`, around the sensei and the nearby route, so
  in the 112 px loader the sensei is about 85 px tall). Colors: decor holds `--ss-decor*` (`--text` at 8–22 %, both themes); route holds keep the accent;
  hold and pad outlines `--ss-line` (light outline in dark mode); dust `--ss-dust` (white, light blue in dark); the
  sensei keeps its own outlines (`--ss-figure-line`, `#06283A` in both themes); skin, beard and hat stay fixed.
  Measured JS per frame (unthrottled, desktop): fall ≤0.4 ms; climb median 0.2 ms, p99 0.5 ms.

- Sensei placements (trial, commit "Sensei placements"; each can be dropped on its own; `components/sensei/lazy.tsx`
  loads the scene with React.lazy and the class reserves the box, so nothing shifts; one scene per screen):
  - Job page status card: `SenseiClimb` 112 px wide (`.ss-job`, 168 tall), between the stepper and the progress while
    Analyzing; when the job fails (not a retake), `SenseiFall` (its own replay button) takes the same 112 px slot above
    the error banner, so there is no jump. Gone once the result shows (the page is replaced).
  - Error boundary (any render error in the routes) and 404 (unknown route; it used to redirect home): the empty
    card's layout with `SenseiFall` 144 px, "Something went wrong" + Reload, or "Page not found" + Go home.
    QualityFailed ("needs a retake") is unchanged.
  - Log in: `SenseiClimb` 200 px wide (`.ss-hero`, 300 tall) above the title; the Google button stays above the fold
    (its bottom at 565 px at 375x812). Not on the signed-out home: that is the demo video feed, fitted to one screen.

## Components (class → spec)

Signed in (2026-12-01): no top bar (no logo, no account button or Account menu). The signed-out top bar (logo,
"Log in") is unchanged. Its old items moved: the climbing profile is in Training plan; Sign out is
on Account; Admin left the website (a separate artifact; no admin code in the bundle).
- Nav (`BottomNav`, `.bottom-nav`; tabs and placement in `lib/nav.ts`, node-tested). Four tabs (2026-12-01): "My
  climbs" (/jobs; also active on /groups/*), "Training plan" (/plan), "Recovery" (/recovery), "Profile" (/account; label renamed from "Account" 2026-12-17).
  Icons: framed play, calendar, medical cross ("+", outlined), person (24 px line, `currentColor`).
  - Phones and tablets (< 1024 px): fixed to the screen bottom, frosted like the old top bar (`--frost`, blur 14 px,
    `--border` top hairline), safe-area inset below. Four equal tabs (max 200 px each, centered); icon only, no
    visible label (the name is the tab's `aria-label` and tooltip), 56 px tall (`--nav-h`). Idle `--text-muted` (hover
    `--text`); active `--accent`, a 32×2 px `--accent` line at the top edge, `aria-current="page"`. Focus ring inset.
  - Desktop (≥ 1024 px, `RAIL_MIN`): a left rail, 208 px (`--rail-w`), full height, `--border` right hairline.
    Tabs stack at the top: icon + label (`.nav-label`, 15 px semibold), 44 px min height, 8 px radius. Hover gets a
    light tint; active gets `--accent` text, an accent tint and a 3 px `--accent` bar on the left. `--nav-h` is 0;
    the page centers its 640 px column in the space right of the rail; the upload line starts at the rail edge.
- Where: signed in, on every page except the full-screen players (`/jobs/:id`, `/climbs/:id`, plus the
  share clips) and /login. The players have a bottom scrubber and their own back control.
- With the nav (`.app.has-nav`): the page gets `--nav-h` extra bottom padding; sticky bottom bars (`.org-footer`) stick at `bottom: var(--nav-h)` and drop their own safe-area padding; toasts sit above it. Sheets
  cover it.

| Class | Spec component |
|---|---|
| `.btn`, `.btn.ghost`, `.btn.small`, `.btn.wide` | Primary, secondary, small, large (all pills) |
| `.card`, `.cue-card`, `.job-row` | One card style (cue card: see below) |
| `.pill.ready` / `.pill.analyzing` / `.pill.failed` | Status chips that differ by shape: dot / pulsing ring / ✕ |
| `.banner.warn` / `.error` / `.info` | Upload warning / error / note |
| `.stepper` | Job status (Uploading → Analyzing → Analyzed) |
| `.vc-center`, `.vc-bar` | Video controls on the video (see below) |
| `.scrubber-*` | Video scrubber inside `.vc-bar`: ice thumb, rail and fill only (no tick marks) |
| `.vc-top`, `.vc-icon` | On-video icon buttons (see Video controls) |
| `.float-bar`, `.float-btn` | Floating back / share / ⋯ on result pages (see below) |
| `.disclosure` (`<details>`) | Clickable disclosure card (see below) |
| `.icon-btn` | Icon button (see below) |
| `.toast` | Toast (see below) |

### Tip on the video (the default tip layout)
- Every result view (homepage, demo deep link, job page, share page) shows the open cue on the video. There is no
  other mode and no URL switch. The video is as large as the space below its top allows (portrait clips are full
  width, 375x667 at 375x812). There is no cue card or carousel under the video, in any case.
- Card 0 is "Why you fell" (when the attempt has a v1.8 fall reason and the result has cues): title = the reason
  label ("Came up short on the reach"; "Why you fell" when the reason is unclear; on slab (`result.wall.class`) a
  foot cut reads "Feet slipped, then hands came off", and feet_slide evidence reads "your feet slipped", else "slid
  down"; never the drop number). v1.28 (2026-12-01), `fallReason` in `lib/fall.ts`, used by every place a reason
  shows (tip card, "Why you fell" line, Details list, share and job pages): `kind = unclear` → "Reason unclear";
  `kind_confidence` ≥ 0.6 → the label; under 0.6 → "Probably " + the label with its first letter lowercased
  ("Probably swung off", "Probably feet slipped, then hands came off"; barn_door reads "Probably barn-doored"; a
  hedged dyno has no sub-cause unless the 0.5–0.6 result carries one); no `kind_confidence` → the label as before. A
  "Probably" reason shows "close call" in place of "N% sure" (on a close call the number is the gap between two
  reasons, not a percent). Text = the same evidence sentence
  as the "Why you fell" section without the "at m:ss" parts (or "This video does not show clearly why you fell."),
  ending inline (like the tip time m:ss) with `.tip-onward` "Swipe to see N tips →" (N = the tips after it; "Swipe to see 1 tip →") (13 px semibold, nowrap, a button to
  tip 1; its 44 px hit area adds no line height). No count, no m:ss, no
  confidence. ‹ is disabled on it; › or a swipe goes to tip 1, ‹ on tip 1 comes back. Tips keep their "(n of N)".
  Every new video opens on it (a feed clip again each time it becomes the current one; a job page on load); without
  a fall reason or cues it starts at tip 1. It stays up until the viewer leaves it (a swipe, ‹ ›, the onward line, a tip
  tick). The Details sheet has no "Why you fell" section.
- No auto-advance: playback never changes the card (why card or tip). Only the viewer does: a swipe, ‹ ›, the
  onward line or a tip tick on the scrubber. The tip's time "m:ss" jumps to its moment and pauses there (never
  starts playback; pauses a playing video); the tip stays open.
- Spacing: one extra space (0.3em margin) between a tip's title and "(n of N)", and between the last word and the time "m:ss"
  (HTML collapses a typed double space). The title row stays centered.
- Horizontal swipe on the video (every result view) = next/previous tip. Direction lock in the first 10 px:
  sideways = tip (≥ 40 px), up/down = the page or the feed scrolls (`touch-action: pan-y`). Not on another control
  (scrubber, buttons, chips, the tip card, which keeps its own swipe and arrows). At the first/last tip: a 260 ms,
  12 px sideways bounce of the tip card, no wrap. A tap on empty video = play/pause.
- Feedback (job pages only): there is no row under the video. Tips are rated from ⋯ → "Give feedback on AI".
  Demo and share pages are read-only.
- `.tip-card`: the open cue on the video, full video width minus 10 px each side, `--vc-card` glass (Deep 900 at 74%,
  blur 10 px). Title (14 px semibold) and text (13 px) in `--vc-fg` white: about 8:1 even over a white wall.
  Title row: [‹] title "(1 of 3)" [›]. The count is weight 400. `.tip-step` chevrons sit at
  the row's two ends: bare 16 px strokes, no circle, 44x44 hit areas reaching the card's
  edges, centered on the title's first 18 px line. The title is centered on the card (both arrows are 44 px, also
  when one is disabled, so the middle is the card's middle) and each wrapped line is centered; with one tip (no
  arrows) it is centered too. The text paragraph stays left-aligned. aria-labels
  "Previous tip" / "Next tip", disabled (35%) at the ends, no wrap; with one tip there are no arrows and no gap.
  The time "m:ss" (`.tip-time`, 13 px semibold, tabular numbers, underlined like a link, no ▶ glyph: a tap jumps
  there and pauses, it does not play; aria-label "Jump to m:ss (Tip n of N: title)"; 44 px tall hit area) ends the
  text paragraph inline, kept on one line with the last word (`.tip-end`, nowrap).
  4-part card (a cue with `issue`, `why` and `check`; `isFourPart` in `src/lib/tipCard.ts` needs `why` and `check`
  both non-blank): `.tip-parts`, left-aligned, four `.tip-row`s at 14/19 px. (1) "What happened": a 12/16 semibold
  `.tip-label` in `--vc-fg-muted`, then "At m:ss" as the `.tip-time` link (it seeks and pauses, as above) followed by
  ", " and the `issue` with a lowercase first letter. (2) "Do this": the `text`.
  (3) "Why": `why` in bold (`.tip-rule`), a short rule. (4) "Check": `check` in `--vc-fg-muted`. `--vc-fg-muted` `#C9E4F0` is the muted text on the
  video: about 6:1 over the worst-case card. With no `why` or `check` (old results) the card is the plain one above,
  unchanged. A blank `issue` shows the time link alone on its row. Which tips show is unchanged, and no-fall attempts
  still get no tips. 375 px wide: card 52 px (1 text line) or 69 px
  (2 lines). Swipe the card sideways, or ←/→ while focus is in
  the card (the card is a focusable group), for the next/previous tip; the swipe stops at the card (no clip change)
  and `touch-action: pan-y` keeps vertical page scroll.
  2026-12-08: the feed starts on tip 1 (no summary card; the fall reason stays in the "Why you fell" section below the
  video). The card has no "See all" link: on phones a tap anywhere on it (not the arrows, the time link or a swipe) opens
  the tips list. A visually hidden `.tip-open` button ("See all N tips") shows on focus for keyboard users. The tips list
  shows each tip in full (no line clamp), parts in the same order, each with its small label. A new tip re-anchors at the far edge for its own height.
  2026-12-08 (compact): the four headings are gone. Line 1: "At 0:49" (semibold, underlined, the seek link) plus the rest of
  the sentence in `--vc-fg-muted`. Then the fix at 14 px, weight 400, `--vc-fg`, no label. Then "Why: …" and "Check: …" in
  `--vc-fg-muted`; the label is inline, 12 px semibold. The tips list uses the same order and styles (`--text`, `--text-muted`),
  full text. Old results without why/check keep the one-paragraph card.
- Placement (`src/lib/tipPlacement.ts`): climber box = every keypoint with score ≥ 0.3 over t ± 1 s, + 12 px, mapped
  like the skeleton. The tip is always the full card (2026-12-01; the one-line pill, its popover and the "Tip"
  button are gone). It never covers the top buttons, the scrubber bar or the big play button. Below the climber is
  tried first, then above; a new place needs 8 px of slack (no flicker). With no room clear of the climber it goes to
  the bottom or the top of the free area, whichever covers less of the climber (bottom on a tie), and stays there
  while the climber moves under it.
  Anchor (as far from the climber as the band allows): below = at the bottom of its free band, `--space-stack`
  (16 px) above the controls zone (the scrubber, or the play button); above = at the top of its band,
  `--space-stack` under the control row. A band too short for the full gap gives the card all the
  room it has. y is in whole pixels, rounded away from the climber. Re-anchored only when it re-places or the tip changes. No tracked keypoints at the current frame (no
  climber box, e.g. camera moved): nothing to avoid but the controls, so the card goes to the bottom
  of the lowest free band, `--space-stack` above the controls, unless its current place still fits (a short
  untracked gap does not make it jump). It keeps its place while it still fits, moves with a 200 ms
  transform/opacity transition, and re-checks on time, cue and size changes.
- Dev only: add `&tipdebug` to draw the climber box (dashed pink).

### On-video control row (every result view)
- One row, `.vc-top`, on the video's top edge, inside the video box: it moves with its clip in the feed and the
  page never scrolls under it. No app bar, no `FloatBar`, no dark strip on job and share pages.
  Flex row, `space-between` (left group, right group, no centered middle), 8 px padding over `--vc-scrim-top`; all buttons are `.vc-icon` (40 px translucent circles,
  44 px hit areas) on one baseline.
  - Homepage feed and demo deep link (signed out): no control row at all (`ResultView topBar={false}`, 2026-12-01): no back, ghost,
    eye, Details or Share on the video. A tap still plays/pauses; tips, timeline and the swipe hint are unchanged.
  - Left (`.vc-side.start`): ← back, then `.vc-top-group`: ghost (when the result has one), sender, and on the share
    page i (Details). Back: job page "Back to Video analysis"; share link "What is Sendsei?".
  - Right (`.vc-side.end`), in this order: eye, sound (signed-in pages), Share, ⋯. The eye is first on the right and
    never moves. Signed-in pages (job page, climb player) have no i: Details is the first item of ⋯. No event captions ("Release", "Catch", "Foot placed"…) on the video: the events stay
    in `features.events` but nothing draws them.
  - Sound (signed-in pages only: climb player and job page; `ResultView sound`, 2026-12-01): a `.vc-icon` after the
    eye, speaker with waves (on) or a cross (off), `aria-label` "Sound", `aria-pressed`, title "Turn sound on" /
    "Mute". Sound is ON by default (since 2026-12-08); the viewer's mute is kept in `localStorage` `mb.sound` (try/catch) and
    set on the video inside the tap. A feed neighbor is always muted. In the climb feed, a clip that becomes current by
    swipe starts playing at once (the first clip on load does not). A swipe is not a user gesture on iPhone, so if
    `play()` with sound rejects (NotAllowedError) the clip plays muted and the button shows off (`soundBlocked`; the
    stored choice stays on); one tap on it turns sound on. The clip is never left paused. Uploads copy the AAC audio
    track (`compressCore`: `{}` audio option) because iOS Safari has no AAC encoder and a forced re-encode dropped the
    audio; only non-AAC or over 160 kbps audio is re-encoded. Old uploads that lost audio stay silent (no button). Hidden when the video
    has no audio track (`lib/sound.ts`: `mozHasAudio`, `audioTracks`, or Chrome's `webkitAudioDecodedByteCount`
    still 0 after 1 s played; unknown = shown). It is a playback control, so the eye does not hide it. Not on the
    share page; the demo pages have no control row. Those pages are always muted (`mutedFor`), even when the viewer
    turned sound on in a signed-in page (the files carry audio since BE 030b7eb); no native controls there either. The player loads the worker's copy (`results/…/video.mp4`), so
    sound needs the backend to keep audio there.
  - Share and ⋯ (signed-in pages only; the last two items on the right). The share page has Share only; the demo pages
    have no Share (removed 2026-12-01). The share toast is portaled to `body`.
- Video analysis feed (2026-12-01, `lib/climbFeed.ts`, `ClimbsRoute` in ClimbPlayer.tsx for both `/climbs/:id` and
  `/jobs/:id`): a climb opened from Video analysis is one vertical feed of the user's finished tiles in grid order (newest
  first; every video analyzed or failed; pending and analyzing routes stay out, except the tile it was opened on).
  One video per screen: a route gives its videos in climb order (sends first) with its own "2 of 5" ▲/▼ (▲/▼ stay
  inside the route); swipe, wheel, ↑/↓ and PageUp/PageDown also cross into the next or previous tile (useFeedNav:
  direction lock, wheel gate, rubber band at both ends). The URL follows the video (replace): `/climbs/:id?v=` or
  `/jobs/:id` for an old single video, so Back is Video analysis and a reload stays. Current ± 1 mounted (neighbors
  preload metadata and show their poster); the one that leaves pauses. `/jobs/:id` for a video in a route, or one
  still analyzing, keeps the job page. Full-screen layout keys on `.climb-player` (Layout only knows `/climbs/`).
- Upload notes (v1.37, 2026-12-01, `lib/qualityNotes.ts`): the quality check never blocks the analysis. On a ready
  result (job page, climb player) each `jobs.quality` check with a message is a quiet note in Details, right after
  the safety note: eyebrow "About this video", the message, then the tip in muted text. Never on the video, never an
  error colour. The old failed-check screen ("This video needs a retake") is gone; a failed job shows its error.
- Tips list (2026-12-01, `TipsList.tsx`, `lib/tipsList.ts`; every one-screen result view: job page, climb player,
  share page, homepage clips): the why reason first (title, its fall time), then every tip; rows ≥ 44 px with title,
  m:ss and text clamped to 2 lines. A tap jumps to that moment and pauses (as m:ss does); the row is current (3 px
  `--primary` edge, tinted, aria-current) and the list stays open. The on-video tip card hides while the list shows.
  Phones (< 768 px): the why card's onward line is now the button "See all N tips" ("See 1 tip"); tip cards get the
  same words as a small underlined link (from 2 tips). It opens a sheet (`role="dialog"`, aria-modal false, h2
  "Tips", focus to the heading) on the lower 50% of the player; the stage shrinks and the video fits above it
  (whole frame, nothing on top). Close: ✕, drag the handle down 56 px, Escape, or a tap on the video; the card then
  shows the last picked tip and focus goes back to its "See all". From 768 px: the same list as a 320 px panel right
  of the video (`role="region"`), always open; no "See all" and no on-video tip card (the panel shows the current
  tip). Swipes and ‹ › still step tips; scrubber ticks only jump. Vertical drags, the wheel and arrow keys inside the
  list scroll it and never change the clip or climb (`.tips-list` in useFeedNav). On a video box under 210 px wide
  the top icons shrink to 30 px circles (44 px hit areas).
- Job page while not ready (and loading/error states) keeps the small `FloatBar` (← Video analysis, ⋯) above the status.
- The job page title (the clip's date) is an sr-only h1; while not ready, the date and status pill show as a small
  line above the status card.

### ⋯ menu
- `MoreMenu`: `.icon-btn` with three dots (`aria-haspopup="menu"`), opens `.menu.right` under it.
- Items are `button.menu-item` (44 px). Destructive items use `.danger` (`--danger` text). A disabled item says why
  in `.menu-item-hint`.
- Keyboard: ArrowDown on the button opens it and focuses the first item; arrows, Home and End move; Escape closes
  and returns focus to the button; Tab or a tap outside closes it.
- The job page's ⋯ menu (job page and climb player; share and demo pages have no ⋯), in this order:
  0. "Details" ("Details and safety note" when the result has a safety note): opens the Details sheet (safety note,
     practice ideas, analysis details, compare). Moved here from the (i) button (2026-12-01). ResultView passes it
     through `actions={(d) => …}` (`ResultDetails { openDetails, safetyNote }`); a static `actions` keeps the i.
  1. "Give feedback on AI": a bottom sheet (`.list-sheet`, up to 85svh, scrolls) with every tip of the video, one
     `.fb-row` each: the title (15 px semibold) and the first line of its text (13 px muted, ellipsized), then
     `CueThumbs` (👍 / 👎, 44 px hit areas). The current rating shows and can be changed; 👎 opens "What was wrong?"
     for that tip. Disabled (with a hint) before the result is loaded or when there are no tips. The "Why you fell"
     card has no row: `cue_feedback.cue_index` only indexes the tips (0–9).
  2. "Request a feature": a bottom sheet with a textarea (1–2000 characters, "n / 2000" counter) and Cancel / Send.
     Send inserts `feature_requests { body, job_id }`; success shows "Thanks — we read every request." and Done;
     an error shows "We could not send it. Check your connection, then tap Send again." and keeps the text. The
     text never goes to `track()`.
  3. "Delete video" (`.danger`, last): the existing delete confirmation.

### Icon button
- 44 px circle, `--surface` fill, `--text` icon (22 px line icon, 2 px stroke). Hover `--surface-hover`,
  pressed `scale(.98)`, disabled 40% opacity, focus ring as all buttons. `.on` = primary fill (rating thumbs).
- Always has `aria-label` and a `title` tooltip with the same word.
- Share: one share glyph everywhere (box with an up arrow), at the right of the on-video control row. Tap = make the link (job: a share link; demo: the clip's own URL), then the system share sheet
  where there is one, else copy the link.

### Toast
- Short status after an action (e.g. "Link copied. It works until you delete the video."). Bottom center, above the
  safe area, up to 420 px wide. Frosted like the top bar (`--frost`, blur 14 px, `--border` hairline, soft shadow).
- `role="status"`; hides after 4 s. Error: `.toast.error` = 3 px `--danger` left edge, `.err` text, `role="alert"`.
- If the link cannot be copied, the toast shows the link in a read-only field and a "Close" link, and stays open.
- Job-ready notice (2026-12-01, `ReadyNotice` in Layout, signed in): when a video this tab saw uploading or
  analyzing finishes, the toast says "Your video is ready." / "3 videos are ready." / "A video could not be analyzed."
  (failed only: `.error`) with View (one video: its place in the climb player or its job page; several: Video analysis),
  for 8 s. None when the page already shows that video. When the tab is hidden and the user allowed notifications,
  a system notification says the same (sensei icon; a tap focuses the tab and opens it). Video analysis offers, after a
  hand-off, "Notify me when they are ready" (asks permission from the tap; hidden when unsupported, allowed or blocked;
  "We will notify you when your videos are ready." once allowed).

### Video controls

- Hold for 2× (2026-12-01, `lib/holdSpeed.ts`, every ResultView: climb player, job page, homepage feed): press and
  hold 300 ms on the outer 30 % of either side of the video, between the control row and the timeline (not on the
  tip card or a control), and it plays at 2× while held. Release restores the previous rate and the playing/paused
  state (a paused video plays for the hold, then pauses again). A shorter press is a tap (play/pause as before);
  moving 10 px first cancels it, so the tip swipe and the feed swipe work as before; once 2× runs, moves stop at the
  video (the feed does not move). Release outside the video, pointercancel, a hidden tab or leaving the slide end it.
  While held: no visible pill (removed 2026-12-01: the faster video says it); an sr-only live region says "Playing
  at 2 times speed". The
  video area has no long-press callout, text selection or context menu. Not on the raw (analyzing/failed) clip,
  which uses the browser's controls.
- Every player control sits **on** the video. There is no control row under it.
- Before the first play: only `.vc-center` (64 px circle, middle of the video). After the first play, seek or tip
  jump it is gone for good, so it never covers the overlay of a paused moment. There is no play button in the bar
  (2026-12-01): a tap on the video plays/pauses, and Space or K plays/pauses while the timeline has focus.
- `.vc-bar`: along the bottom edge, over `--vc-scrim`: the track (full width) and one time label `current / total`
  (12 px, `--vc-fg`). The track has no vertical marks of any kind (2026-12-23): no tip ticks, no fall tick, no
  dividers, so nothing sits next to the knob to catch a drag. The fall and the tips are reached from the tip card and
  the "Why you fell" section.
- Track: 28 px visual, 44 px hit area (`::after`).
- Sync: prev/next on the tip card seeks the video to that tip. Playing past a cue's moment does not open it (no
  auto-advance).
- `.vc-top`: the on-video control row (see On-video control row), over `--vc-scrim-top` (light). Left: back, ghost
  (when the result has one), sender, Details (i). Right: Overlay (eye), sound, Share, ⋯. None of
  this on the homepage feed (no control row).
  Overlay off hides everything on the video except the eye and the sound button: skeleton, scrubber and time, the tip/why
  card and its arrows, the big play button, back (unmounted), ghost, sender, i, share and ⋯ (mounted; they
  keep their slots with `visibility: hidden` (`.vc-gone`) so the eye stays in the same spot), and the row's scrim
  (`.vc-top.bare`). A tap on the video still plays/pauses. Off-video chrome (header, "n of 7", "Swipe up for
  more") stays. Overlay on brings everything back as it was. `.vc-icon` buttons, 40 px circles
  with a 44 px hit area, `--vc-btn` fill, white 20 px line icons:
  - Overlay (`aria-pressed`): eye; off = eye with a slash and 75% white.
  - Ghost (`aria-pressed`, tooltip "Suggested movement"; only when the result has a ghost):
    dashed figure icon; off = 75% white. On by default; the viewer's choice is kept in `localStorage`
    (`mb.ghost`, inside try/catch). v1.12: one ghost per attempt that ends in a fall, from the last moment of
    control to controlling the target hold. The ghost of the attempt on screen is drawn whenever the current frame
    is inside its `start_frame..end_frame`, whatever cue is open. v1.11 ghosts (no `attempt`) keep the old rule: only
    the open cue's ghost, only inside its window. Overlay off hides the ghost drawing. There is no Legend. The
    timeline shows no ghost windows and no ring on a tick (removed 2026-12-01).
- Demo feed only: under the video, `.clip-nav-row`: "3 of 7" (12 px, `--text-muted`), centered. No clip arrows:
  clips change by swiping the feed.
- Share link: a Details button (`.vc-icon`, "i" in a circle, `aria-label` "Details") sits in
  the control row after the eye (signed-in pages use ⋯ → Details; the homepage feed and demo deep link have no control row); with a safety note it carries an 8 px
  `--vc-alert` dot and its label says "includes a safety note". It opens the Details sheet.
- Above the video, one row only when needed: attempt chips, and "Full video" (link) on the right.
- The overlay canvas still fills the whole video box, so overlay coordinates do not change.
- One-screen views (`ResultView fill`: feed item, job page, share link) are sized in CSS, not measured: `.result.fill`
  `.player` and `.video-stage` take the height left in their host (flex 1), the stage is a size container, and
  `.video-box` is `min(100cqw, 100cqh * --ar)` wide with the video's aspect ratio, so the whole video always fits
  (late font loads and phone browser bars included). When the box is under 260 px wide (short phones),
  the control row and bar tighten (6 px padding, 4 px gaps) so back/share and ghost/eye(/i) stay on one line.
- Other views: `.video-stage` holds the video and its controls. Its height is capped on load to the screen height (layout
  viewport, as CSS `vh`, but never more than `100svh`, the height with a phone browser's bars shown) below its top
  minus 8 px (measured, so a filming tip above it is counted), so the whole
  video and bar fit without scrolling. The open tip is on the video, so there is no further cap. `.video-box` inside keeps the video's own ratio, is centered, and holds the video, the overlay canvas and
  all on-video controls. When capped, the space at its sides is the page background (never black, so it does not
  read as a border). The overlay canvas fills `.video-box`, so it always matches the drawn video.
- Below 640 px the stage is full-bleed: it spans the screen width (negative `--gutter` margins) and the video box
  has no corner radius. From 640 px up the video box has `--r-card` corners and is at most `62vh` tall.

### Cue feedback (thumbs)
- `CueThumbs` (`src/components/CueThumbs.tsx`), used only in the "Give feedback on AI" sheet: `.thumb-btn` ghost icon buttons, 32 px circle, 44 px hit area,
  muted until hover; pressed = primary fill. Thumbs-down opens a bottom sheet (`dialog.sheet`): "What was wrong?"
  with `wrong_cue` and `wrong_fall_frame` chips and an optional note (≤ 500 characters), Close and Done. Same
  `cue_feedback` row per cue (`rating`, `flag`, `note`). Tapping thumbs-down again clears the rating.
- `.cue-card.hero` is only the "No cue this time" card (a result with no cues).

### Share as image (2026-12-01)
- ⋯ → "Share as image" (climb player and job page; disabled until the result is loaded). `ShareImageSheet` renders
  the card with `lib/shareCard.ts`: 1080 px wide, the video's shape (portrait 1080×1920), the frame at the top tip's
  moment (a send: the middle, "Sent."; no tips: the fall reason at the fall) with the player's skeleton, a
  `--vc-card` fade at the bottom with the tip title (Barlow 600 54) and text (500 38, up to 4 lines, "…" when cut),
  and the mark: sensei head, SENDSEI (`--font-glyph`) and the app's address (`og:url`, `--cog`). Colors and fonts
  come from the tokens. The frame is read from a separate `crossOrigin` video, so the player is untouched.
- The sheet shows the image, then Share (system sheet with the PNG and the app link; only where the browser can
  share files; its own tap), Save image (download `sendsei-climb.png`; primary when there is no Share) and
  "Copy link to Sendsei" ("Link copied").
- Events: `share` {kind: "image", method: "native" (after the share sheet succeeds) | "save" | "copy"}.

### Bottom sheet
- `dialog.sheet` (modal; `Sheet` in `src/components/Sheet.tsx`: title row with Close): a `--surface` panel at the bottom, top corners `--r-card`, `--scrim` backdrop, up to
  480 px wide. Closes on Escape, a tap on the backdrop, Close or Done. Slides up 16 px (no motion with reduced motion).
- Every modal `<dialog>` (sheets, `ConfirmDialog`) renders on `<body>` through `createPortal`. The top layer does not
  reset inherited CSS: inside the video's control row (`pointer-events: none`) a dialog could not be tapped.
  `src/lib/dialogs.test.ts` fails if a `<dialog>` is not portalled.

### Result page order
- Demo feed items: the player only (with "n of 7"); the rest is in the Details sheet (`dialog.sheet.details-sheet`,
  up to 85svh, scrolls): the safety note first, then "Still can't do it?" and "Analysis details".
- Job page and share link: one screen, no page scroll (`.result-screen`, 100svh; 375x812: a portrait clip is full
  width, video 0–667). The player with the control row and the open tip on it; nothing under it on a job page
  (ratings are in ⋯); share link: a one-line read-only footer. Everything else
  is in the same Details sheet as the feed, same order: safety note, "Still can't do it?", "Analysis details".
- Filming tips (`result.warnings`) only ever show inside Analysis details, under a "Filming tips" eyebrow. Never at
  the top of the page. They come first in Analysis details when hold checks were skipped (`camera.moved` with
  `camera.tracked` not true), else last.
- Signed-in result pages (job page, climb player; 2026-12-02): the ⋯ menu has two items in place of "Details",
  first in the list: "Still can't do it?" (hint "Includes a safety note" when the result has one) and "Analysis
  details". Each opens the same Details sheet (one at a time) titled with the item name: "Still can't do it?" =
  the safety note (if any), then the tips; "Analysis details" = filming notes, compare with your send, the sent /
  no-cue note, then the analysis block. Neither is ever empty. No analytics event (the old item had none). Pages
  with the (i) button (demo feed, share link) keep the one "Details" sheet with everything.
  Clean send (`attempt.send`, or a send job): the sheet shows "Sent ✓ / Clean send." and no tips of any kind: no
  "Still can't do it?" item or section. Cues with an `anchor` (a moment: bail, stall…) on an attempt with no fall
  show like any tip (card on the video, dot on the scrubber); there is no "Why you fell" card without a fall.
- In the Details sheet (2026-12-02) "Still can't do it?" and "Analysis details" are open sections, not disclosures:
  `.details-section` (`--surface-2` card, 14/16 padding) with an h3 heading (16/22 semibold; left out in the
  single-section sheets, where the sheet title says it), content shown at once, no chevron. Where the same block renders inline (no sheet), it stays a closed `.disclosure` with its sub line.
- "Still can't do it?" (`StuckTips`, static copy from the coach's videos): three caps subheads (12/16 muted),
  each a list with a bold lead-in per tip. Practice the move: Make it easier first · Start higher (merges the old
  "Start from the crux position") · Learn one position at a time · Feel the end position · Use a light spot, or add
  holds · Feel a bad slab foothold first · Get the timing · Manage attempts. Mindset: Stay on it when it feels
  uncomfortable · Learn, don't just top · Dislike a style? Work at it · Expect it to feel hard. Choosing climbs and
  training: Pick climbs that look hard for you, not by the grade · Mix it up · Train what holds you back.

### Homepage demo feed, intro and waitlist (removed 2026-12-21)
The TikTok-style demo feed (`DemoFeed`, `FeedEnd`, `HomeIntro`, `lib/feedSlots`, `SwipeHint`, `TargetPicker`), the `#/demo`, `#/demo/tap` and `#/demo/:clip` pages, the plan card, the waitlist (`WAITLIST_ON`, `/waitlisted`, the invite gate) and the `/guide`, `/upload`, `/profile` redirects and `lib/phone.ts` were removed. Everyone who signs in with Google gets in (no `invites` check; `RequireAuth` replaces `RequireInvite`). The signed-out home is the phone-screenshot carousel (see "Homepage rewrite"). `public/demo/clips` stays: the landing hero uses it.

v1.64 (same day): the backend adds the same fields under new names. `kind` (= `week_type`) and `week_in_cycle` (= `week_index`) on each week; `cycle_length` (= `cycle_weeks`) and `cycle_number` on the block. The web reads the new name first and falls back to the v1.63 name, then to `phase` / 8 weeks (`weekKind`, `blockLength`). `cycle_number` is typed but not shown. After week 9 the backend starts the next cycle on rebuild, so a "block is done" card only appears for a stale plan.

## Homepage rewrite (2026-12-18, signed-out)
- Three blocks: hero (one demo video, short headline, "Get the app"), a 3-card carousel, a final "Get the app".
- Carousel (`HomeCarousel`): CSS scroll-snap, one card plus a peek of the next, dots and arrows (44 px), arrow keys/Home/End on the track, no autoplay, smooth scroll off under `prefers-reduced-motion`. Pure index maths in `src/lib/carousel.ts`.
- (2026-12-21) The card previews and `src/lib/homeDemo.ts` were replaced by the phone-screenshot carousel (see the landing section); the homepage plan card (`PlanCard`, `lib/planDemo.ts`, event `plan_card_view`) was removed.
- `GetAppCta` (in `DownloadButton.tsx`) is the one "Get the app" button; `.btn.large` is the large size.
- The signed-out home stays always dark (Night ice). It scrolls normally (`.home-app`/`.home-page`), unlike the locked feed.

## Homepage polish (2026-12-18)
- No "Get the app" under the hero video. The hero is headline + video only; the one CTA row is at the page bottom, plus the buttons in the header.
- "Log in" is always visible, in the header (`TopbarAuth`) and in the bottom CTA (`GetAppCta`). Phone or tablet in a browser tab: Log in (ghost) + primary "Get the app". Desktop: Log in + QR "Get the app". Installed app: Log in. Targets are 44 px or more. The bottom block (heading and button row) is centered. Log in is never disabled or dimmed: it is not turned off when sign-in is not set up (a tap shows the error) and not while it opens Google (a second tap is ignored).
- Header: a SOLID `var(--home-slate)` fill on the dark homepage, the same blue as the top of the page gradient so header and hero are continuous (no blur, no divider line), so logo and buttons stay readable when content scrolls under it. The feed keeps its own header rule.
- Scroll-snap: `:root[data-home="dark"]:has(.home-app)` has `scroll-snap-type: y proximity` (the page scrolls on the document). `.home-hero` and `.home-snap` (the carousel wrapper) snap with `scroll-snap-align: start`; `scroll-padding-top: 72px + safe area` keeps a snapped section out from under the header. `proximity` never traps the scroll. Only with `prefers-reduced-motion: no-preference`. The carousel's own horizontal snap is unchanged.

### Profile and Plan polish (2026-12-18)
- Profile (merged 2026-12-18): ONE card (`.area-bars`) holds the grade header, then the bars, the note and the CTA. The header shows
  a big "?" (`.grade-est-hidden`) only when NO area has input; with any area tested it shows the estimated grade from
  `grade_estimate` (weighted mean of the tested areas, the rest rescale), subtitle "Based on the areas you have added. Add more to
  sharpen it." (all four tested: the limiter line). CTA label: "Add strength data" if any bar is gray, else "Edit strength data".
  The card: a row per area (label, V-grade on the right when tested, no "Not tested" text, no chevron; the row
  still links to `/account/<area>`), the 50K+ climbers note, and the CTA (`.area-edit-cta`, 44 px, goes to the
  first untested area, else the limiter, else Pulling). Every row has a bar: an outlined track (`--edge`) across the full width;
  the fill is the area's grade level (`(score+1)/8`, min 4%). Untested: a gray stub (`.area-bar-fill.untested`, 4%) at the start, also in the payoff flow.
  The weakest tested area carries a "Your limiter" tag. The "?" is centered in its icon area (`min-width: 2.2ch`, centered).
- About you: field order is Sex, Height + Weight, then the units toggle (`.seg` / `.seg-btn.on`) last. The "Saved" mark sits below the
  lowest field. Focus moves use `scrollIntoView({block:'nearest'})` so the page does not jump.
- Plan: the start date is a plain date field (`.plan-start-input`, 16px, 44px tall, saves on a valid change; bounds today-63..+28,
  snaps to Monday). Week types are coloured stripes (`.block-phase.ph-*`: Train success, Deload warning, Breakthrough
  purple) with a legend, chosen by `week_type`/`kind` (+ `phase === 'retest'`), never by `phase` alone. Since v1.92 there is
  no Base phase: weeks 1-3 are Build (labels "Build 1 of 6".."Build 6 of 6", "Deload", "Deload + retest", "Breakthrough");
  old stored plans ("Base 1 of 3") keep working until rebuilt. The week heading shows Train / Deload / Breakthrough;
  the API `label` is not shown; the % above each bar is the week's load against the highest earlier week (`loadVsPeak`).
  "Your injuries" lists the skipped exercise names per injury (`excludedByInjury`). Plan actions live inside "Why this plan fits you".
- "My climbs" is now "Video analysis" in all UI copy (routes and ids still use `climbs`).

## Plan load by session type and time to next phase (2026-12-18, contract v1.65)

- Plan chart: when a week has `load.by_type`, bars stack by session type (not by area) and the legend lists the types with load, in a fixed order, using the API label from `session_types` when sent. Colours (tokens only): Projecting `--primary`, Board climbing `--ice-500`, Finger training `--hold-orange`, Drills `--hold-green`, Strength `--hold-blue`, Endurance `--cog`, Other `--border`. Without `by_type` the old by-area stacking stays.
- Chart segment classes are `.bseg` / `.bseg-<key>`. They were `.seg`, which collided with the units toggle `.seg`.
- Recovery: under "Phase N of M", the current phase shows "About N–M days to next phase" (or "N+ days", "Up to N days"). Counted from `phase_started_at` against the phase's `min_days`/`max_days`, else the API's `days_to_next_phase`. Nothing shows when it is unknown, in Done, in red flag, or on a phase tab that is not the current one. Never guessed.
- All v1.65 fields are optional. The live API lacks them until migration `20270101000000_recovery_phase_started_at.sql` and deploy.

## Onboarding flow (2026-12-18)

Replaces the gradual nav reveal ("poof", nav dot, "Next:" nudge). The bottom nav always shows every tab. Log in is always in the public top bar (beside "Get the app" on phones and tablets).

- Route `/start`, 7 steps: intro, about you, strength education, strengths, payoff, injuries education, "Are you currently injured?". Pure state machine in `lib/onboardingFlow.ts` (tested); saved per user in `localStorage` (`sendsei.flow.<uid>`), so a closed app resumes on the same step. Existing users (plan, job, injury or complete profile) are marked finished and never see it. `RequireFlow` sends everyone else to `/start` until the last step is answered.
- Every screen but the first has a Back button (`.btn.small.ghost`, 44 px) and shows "n / 7". One primary button per screen; Skip (strengths) and Not now (injuries) are `.btn.ghost`.
- One `ClimbingProfile` stays mounted for steps 2 to 5 (`flow` prop: about, strengths, payoff, hidden), so edits and autosave survive Back and Continue.
- Skipping strengths never invents numbers: the payoff keeps the "?" hero and a muted note.
- Fun facts on About you carry no percentages until the numbers come from our own data.
- Step 7: Yes goes to `/recovery`, No goes to `/plan`.

## Recovery page cleanup (2026-12-18)

- Above the phase stepper: "Pick the phase that matches how your injury feels now. Your training plan adjusts to it, so it is only accurate if the phase is right." Replaces the visible "Phase N of M" line (the text stays as a screen-reader-only live region). The read-only line says "You are on phase N" (no "of M").
- The injury title (body part) is no longer shown in the card: the pill at the top already names it. The `h2` stays as `.sr-only` for `aria-labelledby`.
- No divider lines around the disclaimer or above "Give feedback"; spacing only (16 px above the disclaimer, 8 px above the button). Disclaimer text is unchanged.
- Onboarding About you facts use only formula numbers: women's V6 targets are ~5% (finger) and ~7% (pull-up) lower, and the height factor is 1% per 5 cm shorter, max 4%. Sources: backend `strength.py` (SCORE_TARGETS, SCORE_TARGETS_FEMALE), `plan_rules.py` (`height_factor`), CONTRACT v1.53. Both terms apply only to the finger and pull-up 1RM tests. `/start` needs sign-in, so it has no Log in link; the homepage keeps its own.

## Strength data page and one-frame Edit injuries sheet (2026-12-18)
- Profile grade card CTA ("Add strength data" / "Edit strength data") opens `/account/strength`, titled "Strength data": all strength fields in one page, one `.card.profile-section` per area (H2 `.flow-area`, then the test rows). The bar rows on the card are no longer links. Per-area routes `/account/<area>` still work.
- Edit injuries sheet: the sheet is the only frame. The form inside is bare (`.stack`, no `.card`); inline on the Recovery page it keeps the card. Sheet panel scrolls (`max-height: 90svh; overflow-y: auto`) so the keyboard cannot push the buttons off screen; textarea min-height 128px.
- Recovery "Daily recovery exercises" text comes from the backend plan (`phases[].prevention`); the web does not write it.

## Design review pass (2026-12-19)
- Recovery: phase actions (Back / Next phase / Mark healed) sit directly under the phase switcher, above the "Daily recovery exercises" list. The phase body is wrapped in `.rec-slide`; changing phase slides it in from the right (next) or left (previous), 24px + fade, `--motion-base`; none on first load and none under `prefers-reduced-motion: reduce`. The checks list ("Before moving to next phase") sits in `.rec-details` ("Details" summary, 44px, chevron, open by default unless read-only).
- Recovery keeps each injury's phase across an injury edit (`carryPhase`: same title + side, else same area + side; each old phase used once; Done stays Done).
- Training plan legend: one compact wrapped row (week types, then load colours), then one muted caption.
- Profile: one section-title style (`.flow-area`, grade card title, row title: 16/24 600) and one muted caption style (14/20, no margin; 12px section gap). About you: one-line intro plus a "Why we ask" `.rec-details` disclosure.
- Drill sheets: 3 steps + key cue first; a "More" disclosure holds step 4 and the common mistake.
- Start: helper text trimmed to one line.

## Dev onboarding test mode (2026-12-19)

- `#/dev/start` (localhost + dev server only) runs the real `Start` page under a fake auth and onboarding context (`src/dev/DevStart.tsx`). A `--warning` banner says "DEV fake mode" and holds a Reset button.
- Fakes: `src/dev/fakeBackend.ts` (in-memory Supabase, fixtures for `/strength/score` and `/plans`). Analytics writes are off while it is active.
- Flags: `?as=returning`, `?injury=1`. End screen: `#/dev/start/done`.
- Everything is behind `import.meta.env.DEV`. After a prod build, check that `dist/` has no `dev/start`, `devFake` or `dev-fake` strings.

## Strength row emphasis (2026-12-19)

- Order of emphasis in a Profile/Start strength row: exercise title (`.field-label`, 16/24 600) > value/input > how-to line (14/20 muted) > live "% of body weight" (`.strength-pct`, 12/16 400 muted). The goal line below the input stays 14/20 with the accent action.
- The goal line will name the edge/rung size once the backend returns it (FE formats only, no benchmark tables).

## Plan block chart (2026-12-20)

- Each week's percent (`.block-delta`) sits directly above its own bar, inside `.block-bar-slot`. Plain text, no pill. Colour by direction only: up `--accent`, flat/none `--text-muted`, down `--delta-down` (slate, new token, light #4A5F6E / dark #B4C3CE). Never red or green: a lighter (deload) week is not bad. The full meaning stays in the column's `aria-label`.
- Removed: the coloured phase bars above the percents, the phase items in the legend (the legend is session-type dots, or area dots on an older plan), the "percent above each bar" caption, "Starts <date>", "Back to this week" (the current week keeps its dot), the "Lighter week" note and "Started <date>. Weeks run Monday to Sunday." under Start date. The Breakthrough note stays.

## Strength goal names the size; rest days show recovery (2026-12-21)

- Goal line (`goalFor`, formatting only, no tables): campus "Reach 1-2-3-4 on 20 mm rungs, feet on to get V4 strength" (`next_target` is now the move text; `next_rung_mm`, `next_feet`); max hang "Hit +7 kg on a 20 mm edge to get V5 strength" (ratio turned into added weight as before; `next_edge_mm`). Any missing field falls back to the older text. Grade labels such as "V11+" are plain strings.
- Rest day with recovery (v1.71, `recovery` on a rest session): `RestCard` on the Plan week, "Rest day" head, a small muted "Recovery" label, then per injury and phase ("Left ring finger · Protect") a bullet list in the Recovery tab's `.rec-col` style. No injury = no card (the "Rest: Tue, Thu" line as before). Load, minutes and the chart are untouched.

## Plan page layout pass (2026-12-21)

- Order on Plan: week chart, then ONE line "Plan start date [field]" (`.plan-started`, row, label no-wrap, field fills the rest), then the week's days. The old stacked start date block above the chart is gone.
- Legend: session-type dots without "Other" (warm-up and the rest; their load stays in the bars; `legendTypes`). Labels are the web's own: Projecting, Board climbing, Hangboard, Drills, Strength, Endurance. The API's longer labels ("Finger training (hangboard)", "Strength and core") are not used.
- Day colour: a 4 px bar on the day card's left edge (`.day-card.dt-<type>::before`), the same tokens as `.bseg-*`. The type is read from the title by `sessionTypeOf` (mixed days: first match; rest days, rest cards and unknown titles: no bar). The title is the text cue; colour is never the only one.
- "Why this plan fits you" (open): Your recent attempts + Add attempts; Your climbing profile + Edit climbing profile (no strength list: it lives in the Profile); Your injuries + the "See my plan without injuries" switch + Edit injuries. The same switch also sits right above the "Why this plan fits you" card. Both control `healed`. They show only when the plan carries `without_injuries.sessions` (contract v1.50: absent = nothing to switch to).

## Plan days, Recovery checks, luxury rules (2026-12-21)

- Plan days: every day of the week has a card, in date order, rest days included (no "Rest: Fri, Sun" line). Same header on all: date, title, length (rest: "Rest"), chevron. Today's card is open; the others collapsed. A rest day is titled "Rest day", or "Recovery" when it carries v1.71 `recovery`; its body is the same row style as training (name, detail line) grouped by injury title and phase. A rest day with no recovery has no chevron (nothing to open). Left bar: 4 px, the legend colours; rest is `--edge`. No How to link on recovery rows: the data has no drill id (BE could add one).
- Recovery tab: "Before moving to next phase" is always visible (no Details toggle).
- "Why this plan fits you": title and chevron only (no subhead).

### Luxury rules (a spec, not a mood)
- Spacing: only 4 / 8 / 12 / 16 / 24 / 32 (`--sp-1`..`--sp-6`). Radius: `--r-card` for content, `--r-pill` for anything tapped, `--r-inner` for media. Type: the `--type-*` scale only. Reuse `.card`, `.btn`, `.chip`, `.plan-block`, `.rec-col`; do not add a new primitive for one screen.
- Boxes: a card is a page section, never a row or a stat. Rows inside a card are plain rows with a 1 px `--border` hairline between (`.plan-blocks`, `.rec-col`). Borders belong to inputs and controls. Shadows belong to floating layers only (sheet, toast, menu).
- Noise: no sparkle icons, no pulsing dots on things that are not live, no NEW / BETA / AI pills, no eyebrow over every heading, no ALL CAPS tags (the global `h3` caps style is for nothing new; set the type token).
- Colour: `--accent` is for links, focus and today; it is not a badge fill. State tags are plain muted text (`.missing-tag`), not filled pills. One icon style per screen.
- Motion: `--ease-spring` (damped, no overshoot), settle `--motion-settle` 260 ms for expand, chevrons, switches; `--motion-fast` 120 ms for press. Press = `scale(var(--press-scale))` 0.97 on touch-down, spring back on release, on buttons, chips, tappable cards and rows. Expand/collapse is a CSS grid-row transition (`.day-body`), so a second tap reverses it mid-way; no timers. `prefers-reduced-motion: reduce` sets `--press-scale` 1 and `--motion-settle` 1 ms.
- Audit scope so far: Plan, Recovery, Profile, shared tokens. Left for later: the BETA pill on Video analysis, the uppercase `.eyebrow` / `.compare-hint-tag` / `.stuck-tips h4` in the video result, nested boxes in the result view and Organize, the home page tags.

### Colour balance: 60 / 30 / 10 (2026-12-21; matches the design spec page)
- Measured by screen area, not by token count. 60 = the page `--bg` and white `--surface` (inputs, sheets, chips). 30 = cards `--surface-2` and body text `--text`: structure, not emphasis. 10 = `--accent` and `--primary`: the one primary button, links, the focus ring, today's date, the brand dot. Nothing else.
- Session-type colours (orange, green, blue, the ice tints) are marks only: the 4 px day bar and the 10 px round legend dot. Never a fill, never a badge. Chart bars use `--primary` only (one colour, height = the week's load).
- Status colours (success, warning, danger) share the 10. At most one status colour per screen, always with an icon or a word.
- Passive values (grades, rated states, slider value, goal action, plan notes, strength titles) are `--text` weight 600, not `--accent`. Progress bars (area bars, healing bars, upload bars, carousel dot) are `--primary`; the healing bar no longer changes hue by phase (width says how healed). The bottom-nav current tab is `--text` with a `--primary` mark on a `--surface-2` fill.
- Changed in this pass: Plan chart (solid primary bars, round legend dots, legend lists the session types the day bars use), Profile (grade value, area bars and states), Recovery (healing bars), nav, carousel dots, upload bars, the Beta tag (plain muted text, no accent outline).
- Left for later: success/danger use in Organize and the video result, the home marketing page (not signed-in view), hold-colour swatches (they are data, not UI colour).

## Neutral palette, ramp, selected vs progress (2026-12-21; matches the spec page)

Greys, white and black carry the layout; one hue (glacier blue) carries action and progress. Status colours are for status only.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | #F6F6F7 | #0B0B0C | page (60) |
| `--surface` | #FFFFFF | #141416 | inputs, sheets (60) |
| `--surface-2` | #EDEDEF | #1E1E21 | cards (30) |
| `--border` | #DADADD | #2C2C30 | card edge (1 px), hairlines, health track |
| `--text` | #111113 | #F2F2F3 | text, selected pills (30) |
| `--text-muted` | #5B5B61 | #A0A0A7 | secondary text |
| `--edge` | #7E7E84 | #6A6A72 | control outlines, rest-day bar |
| `--accent` | #086A8C | #8EE3FF | primary button fill, links, focus, today, progress fill (10) |
| `--on-accent` | #FFFFFF | #06222E | text on the accent |
| `--delta-down` | #4A5560 | #B4BCC4 | a lower week's percent |

- `--primary` is an alias of `--accent` (and `--on-primary` of `--on-accent`): the primary button is FILLED with the accent. Retired: the ice tints, `--ice-500`, `--card-edge`, `--heal-0..3`, `--hold-orange/green/blue` in chrome. `--cog` stays for the sensei art and the video overlay only. Hold swatches are data.
- Contrast (checked 2026-12-21): text, muted, accent, delta-down and warning/danger are 4.5:1 or better on `--bg`, `--surface` and `--surface-2` in both themes, `--on-accent` on `--accent` 6.1 (light) / 11.4 (dark), selected chip 17:1. `--success` as text on `--surface-2` in light is 4.4 (use `--success-strong`, 5.6, for success text on cards). `--edge` is 3.1 or better on every surface.
- Selected vs progress: a selected pill, chip, tab or day chip is INK (`--text` fill, `--bg` text). Progress (health bar, area bars, upload bars, carousel dot) is `--accent` on a `--border` track, 6 px for the health bar, rounded. They never share a colour. A switch that is on, and the primary button, use the accent.
- Bar chart ramp, ranked by effort-minutes in the plan builder's output (decided 2026-12-21; `--c1` strongest): Projecting `--c1`, Endurance `--c2`, Drills `--c3`, Strength `--c4`, Hangboard `--c5`, Board climbing `--c6`. Light #064A62 #086A8C #4AA3C2 #9FD0E2 #8A8A90 #C4C4C8; dark #8EE3FF #5BB9D8 #3A8DAD #28617A #8A8A90 #55555B. Measured over 12 sample plans: projecting 8086, endurance 6738, drills 6545, strength 6141, hangboard 3151, board 2398. The order is fixed in `SESSION_TYPES` (`lib/block.ts`). Bars stack the types of each week bottom to top in that order, 2 px apart (the card shows through), the top segment rounded. Warm-up and other (`--border`) is in the bar but not in the legend. The legend dot (10 px, round) and the day bar use the same colour. A plan with no type data draws one `--c2` segment. Percents above bars are text: accent up, muted flat, `--delta-down` down.
- Day bar: 4 px wide, inset 8 px from the left edge and 12 px from the top and bottom, 2 px radius, colour = the day's main type (`sessionTypeOf`); a rest day is `--edge`. It never touches the card edge.
- This supersedes the earlier "Chart bars use --primary only" line above (the ramp stacks the mix).
- Light-theme `--c4` and `--c6` are under 3:1 on cards: accepted, the legend and day title carry the name in text. Success TEXT uses `--success-strong` (the plain `--success` stays for fills and borders).

## Spacing, Recovery lists, status audit (2026-12-21)

- Day card: padding-left `--sp-6` (32 px), so the text starts 20 px after the inset bar's right edge (bar: 8 px in, 4 px wide). Card padding is `--sp-4`; section gaps `--sp-3`; the odd 10 px gaps in `.plan-section` and `.rec-check` are now `--sp-3`.
- Recovery lists are real bullet lists (marker `--text-muted`, 8 px between items, no dividers). "Daily recovery exercises": the name (text before the first colon) is 16/24 600 `--text`, the how-to is `--type-meta` `--text-muted` on the next line; no colon = the whole line as plain 400 text. The list heading is `--type-title` 18/24 600 with 16 px above, so names never outrank it. "Before moving to next phase": plain 400 bullets.
- Status colours (green/red/amber) mean status only and always come with an icon or a word. A user's choice is not a status: Send/Attempt toggles and the drag handle are ink when on, the Send row edge in Organize is ink (was green). The failed tile mark is a ⚠ icon (was a bare amber dot). Errors keep "⚠ reason". The signed-out home page shows no status colours; its only accent fills are the primary button and the carousel dot. Left: the uppercase "Free AI Coach" eyebrow on the home hero (marketing copy, one use).

## Dark default and glass (2026-12-21)

- Dark is the default. A first visit with no saved choice is dark, whatever `prefers-color-scheme` says. A saved choice wins: `localStorage` `sendsei.theme` = `light` (or `dark`). The inline script in `index.html` sets `data-theme` before first paint (no flash) and the `theme-color` meta; tokens.css applies the dark values unless `data-theme="light"`. `theme-color`, `color-scheme` and the manifest (`background_color`, `theme_color` #0B0B0C) assume dark; iOS status bar style `black`. The app has no theme switch yet; the storage key is the hook for one.
- Glass (`.glass`, in tokens.css) is a web approximation of a glass material, not Apple's Liquid Glass (that is native-only). Floating layers ONLY: the top bar, the bottom nav, sheets (`.sheet-panel`), menus, toasts. Never cards or rows: a screen full of blurred surfaces has nothing sharp to blur, costs paint time, and loses the card/page hierarchy. The QR card stays solid (a scanner needs dark on white).
- Recipe: a -75deg white sheen gradient over `color-mix(--surface var(--glass-mix), transparent)`, `backdrop-filter: blur(14px) saturate(180%)`, no border, layered inset highlights plus a 1 px `--text` 8% ring and a soft drop shadow, and an `::after` conic-gradient 1 px edge (masked to a ring). `--glass-mix`: 42% light, 70% dark; 88% for sheets, menus and toasts (small or muted text, a scrim below).
- Fallbacks: `prefers-reduced-transparency: reduce` and no `backdrop-filter` support give a solid `--surface`.
- Shape: the bottom nav is a floating pill inset 12 px from the sides and bottom (plus safe areas); from 1024 px it is a floating rail. The top bar is a 16 px-radius bar inset 12 px (the signed-out home page keeps its flat head). `--nav-h` = 68 px + the bottom safe inset; pages, toasts, the upload line and sticky bars use it. Nav icons are `--text` (not muted); the current tab is a 12% `--text` pill. On press a sheen sweeps across a nav item (not under reduced motion).
- Contrast on glass, worst case (computed, 4.5:1 text / 3:1 icons): dark nav over a solid bright-cyan bar: `--text` 4.8; over a card 9.8. Light nav over a navy bar: `--text` 7.3; over a card 17.5. Sheets 88%: light 15.8 / muted 5.7, dark 10.3 / 4.4. Muted text is not used on the nav; hints in menus and toasts sit on 88%.

## Nav bubble (2026-12-21)

- ONE bubble element (`.nav-bubble`, aria-hidden) sits inside the nav under the items; there is no per-item background. It is a glass pill: `linear-gradient(-75deg, white .10, .22, .10)` over `color-mix(--text 8%, transparent)`, inset highlights `0 1px 1px white .45`, `0 -1px 1px white .12`, drop `0 2px 8px black .18`, `--r-pill`, 4 px inset on all sides.
- Position: width = (nav width - 8 px) / tab count; `transform: translateX(calc(var(--i) * 100%))`, where `--i` is the active tab's index from the ROUTE (`tabIndex(pathname)` in `lib/nav.ts`), so taps, deep links and Back all move it. Transition 380 ms `--ease-spring` (damped, no overshoot); it is a transform transition, so a second tap mid-move redirects it. A page outside the four tabs fades the bubble out.
- Squash: the inner pill runs `nav-squash` (scale 1,1 -> 1.14,.9 at 35% -> 1,1) over 380 ms on every tab change. The inner element is re-keyed per change so the animation restarts; none on first paint.
- Icons are `--text` on every tab, active or not. `--text-muted` was rejected: worst case (a bright bar under the glass) it is 2.1:1 in dark and 2.6:1 in light, below 3:1. The bubble, `aria-current="page"` and the focus ring (2 px accent, inside the tab) are the cues. Tabs stay 56 px (rail: 44 px) tall; nothing shifts.
- Reduced motion: no slide, no squash (the bubble jumps). From 1024 px the rail uses the same bubble with `translateY(var(--i) * 48px)` (44 px tabs, 4 px gap).
- Glass opacity is unchanged: 42% light, 70% dark, 88% sheets, menus and toasts.

## Glass on floating controls, and the Recovery sticky block

**Rule: a control is glass only if something scrolls or plays behind it.** On a flat page it is not glass.

- **Video controls** (play/pause circle, corner icons, full-screen close and prev/next): the glass recipe at a media mix, `--vc-btn` = dark 58%, with blur 14 px, a light sheen and inset highlights. Same in both themes. White icons measure 4.6:1 over a white wall (3.7:1 under the sheen) and more over dark. Targets stay 44 px, the `--vc-focus` ring and the scrubber are unchanged.
- **Sticky action bars over scrolling content** (`.org-footer` on Upload, the upload status line): the BAR is a floating `.glass` container at the 88% sheet mix. It is inset 12 px from the screen edges and sits above the nav (`--nav-h` + 8 px), so they never overlap. The button inside stays SOLID accent, never glass.
- **Pinned pill or filter groups**: one glass group, not glass chips. The Recovery pills live in the sticky block below.
- **Not glass**: a primary CTA on a flat page, selected pills on a flat page, phase cards, fields, rows.

**Recovery page.** Frozen on the normal page scroll (a sticky block, no inner scroller): injury pills, phase cards, Back / Mark healed / Next phase. It is one `.glass` layer (88%), so the exercises slide under it. Only "Daily recovery exercises" and "Before moving to next phase" scroll beneath. The block sits inside `.rec-main`, so it lets go at the end of the checks and the page goes on down to the disclaimer and feedback. Measured at 375x812: the block is 216 px, 27% of the screen, under the 35% limit. On screens under 700 px tall the phase cards drop the weeks line; under 480 px tall the block does not stick. `scroll-padding-top` follows the block height (`--rec-sticky-h`, set by a ResizeObserver), so keyboard focus never lands under it.

## Page header, nav label, Recovery lists, Clear injuries (2026-12-21)

- **Page header rule.** There is no signed-in top bar at all (the signed-out wordmark header stays). Sub-pages (Profile sections, Upload steps 2 and 3) get a FLOATING 44 px circular glass Back button (`.back-fab`, `.glass`, chevron, aria-label "Back"), fixed at the top left, inset 12 px + safe area. The sub-page title is an ordinary in-content heading (`--type-title`, `.page-heading.with-back`) that starts 60 px from the left edge (the button ends at 56; 4 px of air), level with the button. Upload step 1 shows its heading without a button. The four TAB pages (Plan, Recovery, Profile, Video analysis) have NO bar and no visible title: the active nav label already names the page. Every page keeps a visually hidden `<h1>` and `document.title` (`PageTitle`, `lib/pageHeader`). The bar is a sticky 48 px `.appbar` glass layer. A tab page starts at the top safe-area inset + `--sp-4`. A sub-page starts under the bar. Sticky blocks below offset from `--appbar-bottom` (set only when a bar is on screen), and `scroll-padding-top` follows. From 1024 px the bar lines up with the page, right of the rail.
- **Active nav label.** The ACTIVE tab shows its name under the icon (13 px, 600, in the bubble). Inactive tabs are icon-only and keep their `aria-label`. The visible names are short (`TABS[].short`: Videos, Plan, Recovery, Profile) so they fit one slot; the aria-label stays the full name.
- **Subtitles.** Pure description is deleted. An INSTRUCTION becomes one helper line (`HelperLine`, `--type-meta`, `--text-muted`) for the first 3 visits of that page (a localStorage counter per page id) or until dismissed (x). Used on Upload "Add your climbs" and "Organize videos". Recovery has NO helper line and no subtitle: its empty state already explains.
- **Recovery frozen block.** Compact on screens up to 900 px tall: phase cards show number + name only, buttons are 40 px. Measured at 375x812: the block is 178 px (22%); with the top inset (20 px) and the nav (68 px) the layers total 266 px (33%), under the 35% target.
- **Daily recovery exercises** have no bullets and no extra left indent: the name (600, `--text`), the how-to line below (`--type-meta`, muted), 16 px (`--sp-4`) between exercises. "Before moving to next phase" keeps its bullets.
- **Plan chart legend.** The bars and the legend share ONE horizontal scroller (`.block-scroll`), so they move together; the legend is one line (nowrap, 10 px dots), directly under the bars, with the same left edge as the first bar. The scrollbar is hidden but touch and keyboard scrolling work; a faint edge fade shows the clipped side; the selected week scrolls into view on load. Legend order is unchanged.
- **Clear injuries.** A ghost button with a trash icon and the word (never primary, never red text alone) on the Recovery page (above Give feedback) and in the Edit injuries sheet. It is hidden when there are no injuries. It opens a glass confirm sheet: "Clear all injuries?" / "Your recovery plan goes away and your training plan goes back to the standard plan." / Cancel (default focus) and a destructive "Clear injuries" with a trash icon. After confirm there is no LLM call and no loading screen: the page shows the empty state at once and a toast says "Injuries cleared". On failure the injuries come back and an error toast says why. An empty save in Edit injuries does the same (`saveAction` in `lib/recovery`: empty text + injuries = clear). The backend call is ONE function (`deleteAllInjuries` in `lib/api`, `DELETE /injuries`, v1.72, no LLM, returns `{cleared, plan_id, plan}`). `lib/clearInjuries` wraps it and is tested against a mock: an older backend answering 404/405 falls back to deleting each injury by id. v1.72 is not deployed yet.

## XP bars, area rings, Rank up!, plan order (2026-12-21)

- **Strength row = title, input with unit, one caption.** Per row: the title (600, short: "Weighted pull-up", "Max pull-ups", "Max hang", "Campus board", "4x4", "Bodyweight repeaters"; what to enter and the unit go in the `?` how-to) and the `?` button; the input (44 px, numeric keyboard) with its unit inside on the right (`lb`/`kg`, `reps` / `rep` when the value is 1; 4x4 shows `V` before the number, the stored value is the plain number); then ONE caption line (`.next-grade`, `--type-meta`, `--text-muted`) naming the TARGET for the next grade, not the amount left: `Next grade: 111 lb`, `17 reps`, `0 lb on 20 mm`, `1-2-3-4 on 30 mm, feet on`, `V5`, `12 reps on 20 mm`, `Top grade` (`nextGradeCaption`). There are no per-row bars and no grade labels: the area ring in the card header shows progress. `% BW` lives only in the `?` sheet. Repeaters get the same edge chips as the max hang (35/30/25/20 mm, 20 default, selected = ink) (`REPEATERS_EDGE_ON`, on since BE v1.77 is live; saved as `strength_tests.repeaters_edge_mm`).
- **Fill.** v1.73 sends `grade_floor` (the least value that earns the CURRENT grade) beside `next_target`: fill = (value - grade_floor) / (next_target - grade_floor), in the row's own unit (1RM tests: the body-weight ratio). Without `grade_floor` (an older backend or stored plan) the bar falls back to measuring from the bottom of the scale. Campus is a whole band: with a floor the bar is a step (empty until the next band).
- **Area ring.** Each strength AREA card header (Pulling, Fingers, Power, Power endurance) has a 44 px ring at the right: the area's grade inside ("V6", "<V3"), progress `(score + 1) / 8` as `--accent` on `--border`.
- **Rank up!** When the user leaves the strength data pages (Back, Save, another tab) and any area grade went UP compared with the first score of the visit, a full-screen layer opens (`RankUpLayer`, queue in `rankStore`): dark scrim over the blurred page, the area name above a 200 px ring, headline "Rank up!" in the glyph font (uppercase, tracking .04em), the line "<Area> is now V7", and a soft accent glow. The ring sweeps from the old fill to full with the spring (0.9 s), then the grade rolls vertically (V6 to V7, 0.5 s); the whole thing is about 1.9 s. `navigator.vibrate(10)` where supported. No confetti, no sparkles. Several areas: one after another ("Next"), then "Continue" (solid accent). A tap anywhere skips to the end state; Esc or Back closes. Reduced motion: no sweep or roll, a fade to the final state. Never for a decrease, no change, or a first-ever entry (`rankUps(prev, next)` in `lib/rankUp`, node-tested). Nothing is stored.
- **Plan order.** "Why this plan fits you" comes first; the "See my plan without injuries" switch sits below it (44 px target, shared state). It no longer appears inside the "Your injuries" part of the Why card.

## Skeletons, centring, accent budget, phase sequence (2026-12-21)

- **Skeletons.** Data pages never show a spinner and never push content down. Each renders its FINAL layout in grey blocks (`components/Skeleton`): Profile (index, About you, Strength data, one area), Plan (chart card, start date, the week, Why card), Recovery (pills, phase block, exercise card, disclaimer, buttons), Videos (3-across grid). Block heights match the real cards: measured at 375 px, the Profile index skeleton is 425 / 72 px and the loaded cards are 425 / 72 px (0 px shift); Plan and Recovery land within 2 to 4 px (the number of days and exercises varies). `.skeleton` is the one shared primitive: a 1.4 s linear shimmer from `--surface-2` through a slightly lifted `--border` and back; reduced motion = a static `--surface-2` fill. Skeletons are `aria-hidden`, with one polite live region ("Loading ..."). Content replaces them with a 180 ms fade and no height change.
- **Centring.** A loader or an empty state is centred in the room between the top inset and the floating nav: `min-height: calc(100dvh - var(--chrome-h))` with flex centring (`--chrome-h` = safe-area top + gutter + the page's bottom padding + `--nav-h`), never a fixed margin. Used by `.center-block` (the sensei loader), `.fill-center` (empty states, 404, the error scene) and the Recovery "writing" screen. Checked at 375x812 and 375x667: nothing sits under the nav and nothing scrolls.
- **Accent budget.** The Plan "today" card has a normal `--border`; today is marked by the accent DATE text only. "How to ›" is muted (`--text-muted`, the chevron is the cue) and goes to `--text` on hover or press; the target stays the whole 44 px row. The demo banner is one plain muted line, no accent bar, at most ONE accent link.
- **Phase sequence (Recovery).** The phase cards read as a sequence: a `›` (16 px, `--text-muted`) between cards; done = a check and a muted card; current = an ink number ring and an ink outline (selected = ink, not accent); upcoming = a dimmed number, muted text and 75% opacity. Names are two lines at most in the compact block. Not colour alone: the check, the ring, `aria-current="step"` and the label ("Phase 2 of 5 · Name, weeks, current / done / upcoming"). Every card stays tappable (users may be further along than the app thinks). The scroller keeps its edge fade and the current phase is scrolled into view on load. Frozen block: 178 px; with the top inset and the nav it is 34% of an 812 px screen.
- **BETA.** The BETA mark is gone from the Videos page.

## Capitalisation, phase-change animation, Recovery bottom buttons (2026-12-21)

- **Capitalisation.** API text often starts in lowercase (recovery exercise lines: "squeeze a ball ...", "curl the ring finger ..."). `sentenceCase` (`lib/sentence`) is a pure DISPLAY helper: it capitalises ONLY the first letter of the text and of each following sentence, never lowercases anything (COG, V7, mm, lb stay), skips text that starts with a number ("1-2-3-4", "3 sets"), and leaves units and abbreviations (lb, mm, e.g.) alone. It runs on exercise names and how-to lines, rest-day recovery rows, day titles, notes, the "Why this plan fits you" text and bullets, drill cues, Recovery checks and phase names. `splitExercise` applies it to both halves. The source is lowercase on purpose in no field we know of: ask BE to fix the source text when convenient.
- **Phase change animation** (Next phase, Back, tap a phase; at most 450 ms; interruptible, a second tap retargets, no queue). (a) The ink highlight is ONE element (`.rec-sel`) that slides from the old card to the new one with the damped spring (380 ms) and squashes a little while it moves. (b) Going forward the old card's check draws itself (300 ms stroke) and the arrow before it fills to ink; going back the check un-draws. (c) The scroller glides to centre the new current phase. (d) The content below slides 16 px and cross-fades in a grid stack (260 ms, spring ease): forward = old to the left, new from the right; back mirrors it; no height jump. (e) The injury pill's health bar animates to its new value (380 ms). (f) `navigator.vibrate(8)`. The sticky block height does not change. Reduced motion: a cross-fade only (no slide, no squash, no scroll glide, no draw). The phase-change API logic is untouched.
- **Recovery bottom.** Above Clear injuries and Give feedback there is an "Edit injuries" ghost button (pencil icon, 44 px) that opens the same sheet as the top pill. The top pill stays.

## Why this plan fits you, rank-up line (2026-12-21)

- **Why card sections**, in this order, each = a label (`--type-label`), one short paragraph (`--type-body`) and an optional ghost button (never the primary): (a) **Your recent attempts**: the coaching-tip summary as before with "Add attempts"; with no recent tips "You haven't uploaded any videos recently. Once you do, we'll tailor the plan to improve your technique." and "Upload video". (b) **Your limiters**: "Your physical limiters are {pulling and finger strength}, so we've added {pull-up and hangboard} work to the plan." from BE's `plan.why.limiters`; without it the gap sentence from the strength rows ("1 of your 2 tests is below the target for your grade, so the plan trains it."); none below: "Your strength matches your grade, so the plan balances it." (c) **Your injuries**: "Due to your {ring finger, right wrist and ankle} injuries, we've replaced {hangboard and campusing} exercises with {band wrist work and lower-impact drills}. Remember, the fastest way to progress is to not get reinjured!" from `plan.why.swaps`, else a client diff of exercise names between `plan.sessions` and `without_injuries.sessions` (at most 3 names a side), else "Your plan avoids some exercises and lowers the intensity so your {injuries} can heal."; with the "Edit injuries" ghost button. The "See my plan without injuries" switch is NOT here (only above the card). (d) **Your climbing profile**, below the injuries: "The plan is built for V6. This week has 5 training days." and "Edit climbing profile". Equipment swaps stay last when the plan has them. "Last updated ..." ends the card. A section is dropped only when it has neither text nor a button. All text goes through `sentenceCase`. Logic: `lib/why` (`whySections`, `swapsFromDiff`), node-tested; `plan.why` = `{limiters, injuries, swaps}` is used when present.
- **Rank up line.** "You're mogging {pct}% of climbers." replaces "Pulling strength is now V7" ONLY when the area score carries a numeric `percentile` from 0 to 100 (`rankLine`, `validPct` in `lib/rankUp`; shown as a whole number); otherwise the grade line stays. No percentage is ever invented or hardcoded. The area name stays above the ring and the grade inside it.

## Recovery scroll region and ring progress (2026-12-21)

- **Recovery: the exercises and checks card is its own scroll area.** The frozen glass block (injury pills, phase cards, Back / Mark healed / Next phase) stays at the top. Under it the card (`.rec-scroll`, focusable, `role="region"`, "Recovery exercises and checks") has `max-height: max(200px, 100dvh - top inset - block height (--rec-sticky-h, measured with the ResizeObserver) - gaps - nav)`, so short content is just content height and long content scrolls inside. The scrollbar never hides: `::-webkit-scrollbar` 6 px, thumb `--text-muted` at 50%, transparent track (Firefox: `scrollbar-width: thin`, `scrollbar-color`), `scrollbar-gutter: stable`. A faint bottom fade (`--surface-2`) shows while more is below (`data-more`). `overscroll-behavior: auto`: at the end of the list the scroll continues on the page (disclaimer, feedback, Edit/Clear injuries rows). A phase change scrolls the card back to the top (smooth; instant under reduced motion). Under 480 px tall the card is not a scroller.
- **Area ring = progress to the NEXT grade.** 0% at the floor of the current grade, 100% at the next grade, full at the max grade; the text inside is still the current grade. Source: `grade_estimate.areas[].progress` (0-1) when the backend sends it; else the mean over the area's tests with a value of `(value - grade_floor) / (next_target - grade_floor)` clamped 0-1 (campus: a step) in `lib/ringProgress.ts`. Minimum visible fill 4%.
- **Rank up!:** the ring sweeps from the old progress to full, the grade rolls, then the ring restarts at the new grade's progress (springs back over 450 ms; instant when skipped or under reduced motion).
- **Spacing in the Recovery card:** padding `--sp-4` (16 px) on all sides; the first heading has no top margin (16 px to the heading box, same as the sides); headings have `--sp-3` below; 24 px between "Daily recovery exercises" and "Before moving to next phase". The gap from the glass block to the card is `--sp-3`.

## Landing: phone screenshots carousel and "Get the app" (2026-12-21)

- **Carousel = screenshots of the app in a generic phone frame.** Slides (one per screen, sentence-case caption under the phone, no uppercase): Plan ("A plan built around you"), video analysis ("See what to fix in your climb"), Recovery, Strength data (rings), Rank up. `PhoneShot`: dark rounded body (38 px radius, 6 px bezel, `--edge` hairline), a dynamic-island pill, the image at `aspect-ratio: 390 / 844` (WebP 780x1688, `width`/`height` set, first slide eager, the rest `loading="lazy"`, descriptive `alt`). No brand marks. Mechanics unchanged (scroll-snap, arrows, dots, arrow keys, reduced motion) plus a soft 24 px edge fade. Mobile: one phone centred (`--phone-w: min(256px, 66vw)`), the neighbours peek at both edges; the first and last can sit in the middle. ≥768 px: 216 px phones, three in view, the centre one `scale(1.06)`, the others `0.86` at 70% opacity (spring, none under reduced motion). The hero demo video (`/demo` clip) is unchanged.
- **Screenshots are static assets in `public/landing/*.webp`** (≤ ~120 KB each, dark, 2x). They show INVENTED demo data from the dev fake backend, never a real account. **Regenerate:** run `npm run dev`, then `node scripts/landing-shots.mjs` (optionally a screen name: `profile`, `recovery`, `plan`, `video`). It drives headless Chrome at 390x844 @2x and converts with `cwebp` (`brew install webp`). The app screens come from `dev-shots.html` (DEV only, not in the production build): the real pages with a fake signed-in user and the fixtures in `src/dev/shotsData.ts` (a 9-week plan on week 5, two invented injuries, strength tests and ring progress). The video slide is the public demo clip page with its heading and scroll hint hidden. Re-run after a visible UI change to one of these screens.
- **Header "Get the app" is a SECONDARY button** (ghost: `--edge` outline, `--text`): the header has no filled button; "Log in" is a quiet text button (no outline, `--text`, 44 px target), so Get the app is the only outlined one. The one filled CTA is the "Log in" in the final section on desktop (phones and tablets in a browser tab: the install button there). Touch/browser tab: it opens the install sheet as before.
- **QR card grows out of the button** (desktop, fine pointer; both "Get the app" buttons). The card is always rendered and toggled with `data-open`: closed = `scale(0.6)`, opacity 0, `visibility: hidden`, `pointer-events: none`; open = `scale(1)`, opacity 1 (260 ms `--ease-spring`); closing reverses in 160 ms. CSS transitions retarget mid-way, so hover out/in is interruptible; no layout shift (absolute). `transform-origin` is the button's centre in the card's coordinates (`qrOrigin` in `lib/qrCard.ts`, set from layout offsets, which a scale does not change; updated by a ResizeObserver), so a right-aligned header button grows the card from near its top-right corner. The card keeps its solid white background and fixed QR colours (contrast; not glass). Open/close rules unchanged (hover, focus, blur, Esc). Reduced motion: fade only.

## Recovery phase length (2026-12-21)

- Phase cards show the LENGTH of the phase, not its week range: `phaseLength` (lib/recovery.ts) turns the backend's `weeks` text into `3 weeks` ("Weeks 4–6"), `1 week` ("Week 3", "Weeks 2–2"), `2+ weeks` ("Weeks 5–6+"), `10+ weeks` ("Weeks 10+"); length = end − start + 1. Text it cannot read is shown as sent. The accessible name carries it too ("Phase 2 of 5, Isometric, 3 weeks, current"). The compact card (up to 900 px tall) still hides the line. BE v1.80 adds `min_weeks` / `max_weeks` (whole weeks 1-12, new plans only): when both are valid the card shows `{min}-{max} weeks` (same number: `{n} weeks`, 1: `1 week`); stored plans without them keep the length computed from `weeks`.

## Video tap feedback, grade bars, plan note (2026-12-21)
- **Pause/play flash**: a tap on the video shows a 56 px round icon (pause, or play after the first play) for 600 ms, fading out. It is a floating layer, so it uses the video-control glass (`--vc-btn`). Reduced motion: no animation (it just disappears at 600 ms).
- **Grade bars** (Profile): every area on one scale V1..VX, X = the smallest top grade among the areas ("V13+" reads as 13: 13 sections, one per grade, caption "V1 to V13"; a V10 scale has 10, a V12 scale 12; a grade fills exactly its own whole sections (V4 = 4, V13+ = 13, below V3 = 2) and the bar never shows progress to the next grade, which lives only in the rings; drawn as VX equal grid columns with a fixed 2px gap (no tick lines, so every section and gap is the same width at any screen width); the empty sections are a faint grey, filled ones take the status colour; an unrated area shows one grey stub; V10 when the backend sends none; `scale_max_grade` only when no area has a top). Until BE v1.85, a Power area whose `tests` include `campus_30_level` counts as V13+, so 30 mm alone does not shorten the scale. Lowest grade first, areas with no grade last. A thin `--bg` tick marks each grade. No caption row above the bars (the labels and the grades say it); the ring in each strength section says "To next grade". The bar is "how strong", the ring is "how far to the next grade".
- **Rank up**: also for the overall estimated boulder grade (`overall`, shown last). Several rank-ups show one page at a time, each with Next / Continue.
- **Your input** (Plan, in "Why this plan fits you", under "Your climbing profile"): a multi-line note, 1000 characters max, a counter, a Save button (not autosave: a save can rebuild the plan), one status line. Stored in `profiles.user_input` (v1.81). Honest copy: "We use this when we build your injury recovery plans." (the training sessions do not read it yet; do not promise they change).
- **Campus wording**: "ladder 1-2-3-4 on 30 mm rungs, feet on"; the how-to explains a ladder (rung numbers from the bottom).
- **Tension area**: `moon_board_v`, `kilter_board_v`, `board_other_v` (V grade 0-17; the third row is labelled "Tension board", a FE override of BE's "Other board"; its help also covers Decoy and home boards; captions read "Next grade: V5", never reps), behind `TENSION_ON` (on since BE v1.81 deployed).
- **Campus feet**: Feet off / Feet on chips (`campus_feet`, behind `CAMPUS_FEET_ON`); level 7 is hidden (it grades like level 6); the caption uses the backend's `next_label`.
- Bar scale end X = `grade_estimate.scale_max_grade` when sent.

## Status colours (2026-12-21)
One set for ALL status (success, warning, error), in `src/styles/tokens.css`: dark `--success #5FD38D`, `--warning #F2B04A`, `--danger #F26D6D` (on `--surface #141416`); light keeps the AA-safe `#2E7D32`, `#8A5A00`, `#A4161A`. `--success-bg`, `--warning-bg`, `--danger-bg` are 14% tints for a track or a banner. Rules: only for status, never decoration; never the only cue (always a text label, plus sr-only status text); info stays neutral / accent (Glacier), not a status colour; a lower week's percent stays `--delta-down` grey, never red.
- **Grade bars** (Profile): fill colour by the gap between the area grade and the estimated boulder grade: at or above = success ("on target"), 1 below = warning, 2 or more below = danger ("below V3" counts as grade 2). No estimated grade = accent. Rings stay accent (progress = accent).
- **Injury chips** (Recovery): the healing bar colour by phase p of n: p = 1 danger; the last two phases success; between = warning; n <= 2: first danger, last success; healed = success. Screen readers get "phase p of n" / "healed".

## v1.82 (behind `V182_ON`, 2026-12-21)
- **Second focus**: `grade_estimate.secondary_limiter` shows as a quiet "Also: <area>" line under the limiter in the estimate card; in "Why this plan fits you" it is its own section "Second focus" (smaller, muted heading) right under "Your limiters", which names only the primary.
- **Week 8**: the retest card says "Test after two easy days, then enter your new numbers." (`retest.easy_days_before`). Week 8 may have fewer training days; rest days already render.
- **Week 9**: `retest_data` shows a "Retest in" card: "New grade V7" when entered, else the prompt with a link to Edit strength data.

## Campus redo (behind `CAMPUS_V2_ON`, 2026-12-22)
- Under Power: two optional dropdowns, "Campus board, 20 mm" and "Campus board, 30 mm", each "Not tested" plus the 11 moves (`CAMPUS_MOVES` in `lib/profile.ts`: 1-2-3 feet on, 1-2-3 feet off, 1-2-3-4, 1-3-5, 1-3-5-7, 1-4-7, 1-5-7, 1-5-8, 1-6-9, 1-6-10, 1-5-9), each option showing the move only (no grade; "1-5-9", "1-2-3, feet on"). Stored as `strength_tests.campus_20_level` / `campus_30_level` (whole 0-10). No "Below the ladder" option, no "small rungs", no rung-size or Feet chips (feet is part of the first two moves). The power area scores the better of the two (backend).
- How-to: a move is the rungs you reach to, counted from the bottom (1-5-8: start on rung 1, reach rung 5, then rung 8).
- Caption: the backend's `next_label` ("Next grade: ..."); without it "ladder <move> on 20 mm rungs".
- Power counts as "Missing info" only when BOTH campus fields are empty (a gym may have one rung size). First save with the new fields sends the old campus_level, campus_rung_mm and campus_feet as null (once). Live since BE v1.84 deployed (2026-12-22); the flag `CAMPUS_V2_ON` is on.

- **LLM plans (v1.83)**: when `plan.text_source` is "llm", "Why this plan fits you" opens with a "Your plan" section holding `coach_summary` (else `summary`); "Your limiters" and "Second focus" use `why.limiters[].text` when written, else the usual sentences. Rule plans show no summary. `plan.llm` (prompt version, model, cache key) is never shown. Logic and fixture tests in `lib/why`.

- **Ignore recent attempts (plan page, flag `IGNORE_ATTEMPTS_ON`, on since BE v1.90)**: a quiet `.switch` in the `.plan-heal` group under "Why this plan fits you", below "See my plan without injuries", default ON, with one muted line: "Your plan skips feedback from your recent videos. Turn off to let recent video feedback shape the drills." Writes `profiles.ignore_recent_attempts` (upsert, a missing column, row or null reads as ON). A change saves at once with "Saving…", "Saved" or an error line (same status style as "Your input"), reverts on error. After a save the page shows the plan skeleton (switch kept below it) until the rebuilt plan row arrives from the live subscription, at most 20 s. Logic in `lib/ignoreAttempts`.

- Area order (2026-12-23): the Edit strength data sections use the same order as the profile's area bars, from ONE function (`areaOrder` in `lib/gradeBars`): lowest grade first, unrated last, ties keep the TEST_AREAS order. It follows the live grade estimate, so it re-sorts after a save or a score refresh. Tension stays in the editor even when unrated (the profile bars hide it until rated).

- Recovery (2026-12-24): (1) Sheets fit the visual viewport while the on-screen keyboard is open (`Sheet`: `data-kb`, `--vv-top`, `--vv-h`; the panel scrolls inside the dialog, the focused field is scrolled into view). (2) The phase length shows on phones too: the phase cards drop their weeks line at compact heights, so the phase header says "This phase usually takes 2-5 weeks." (`.rec-length`, hidden when the cards show it). (3) The exercises and checks card has no inner scroll: it grows and the page scrolls. (4) "What to avoid" (v1.93) lists the phase's `avoid_exercises[].text` (the training exercises held back, most demanding first) above the exercises: the first 6, then "Show all N" / "Show fewer" (the page grows, no inner scroll; 7 lines show in full); an empty list says "Nothing is held back from your training in this phase."; hidden only when the field is missing. The LLM's free-text `avoid` is never shown (the old UI never showed it). Long lines (up to 400 characters) wrap. (5) No FE copy says "home" or "homework"; the check-up questions are BE text.
- Describe your injuries (2026-12-24): the sheet title and the inline label are "Describe your injuries" (the sheet's label is screen-reader only). Under it, a numbered list of four questions (body text) each with its help in parentheses (muted); placeholder "Write what you can. A few words are fine." The pill and button that open it still say "Edit injuries".
- Recovery data path (v1.94): the page loads plans from `GET /recovery-plans` (the API adds `avoid_exercises`, `min_days`/`max_days`, `days_to_next_phase` when it serves a plan); the raw `recovery_plans` table read is only the fallback when the GET fails (then those fields are missing and "What to avoid" is hidden).
- Recovery lists only active injuries (2026-12-24): an injury with `status = past` (set by Mark healed) is hidden everywhere on the Recovery page (tabs, cards, counts, the edit text, what a re-save replaces); with none left the normal empty state shows. The row stays in the database. After Mark healed the Done view shows until the server confirms (the page re-reads), then the injury disappears; a failed save rolls back and keeps it. `visibleInjuries` in `lib/recovery`.
- Recovery (2026-12-24, 2): inside a phase the order is length line, "Before moving to next phase", "Daily recovery exercises", "What to avoid". The disclaimer sits below the three buttons (Edit injuries, Clear injuries, Give feedback). One length source (`phaseSpanDays`, `spanText` in `lib/recovery`): `min_weeks`/`max_weeks`, else the length of the free-text `weeks`; shown in WEEKS ("2 weeks", "2-5 weeks", "2+ weeks"), in days only under one week ("5 days"). The phase header ("This phase usually takes ...") and the "About ... to next phase" line both come from it (the latter minus the days already spent). `min_days`/`max_days` are not used for the length: they are the phase's place on the plan calendar.
- Recovery (2026-12-24, 3): (a) The help under each "Describe your injuries" question is on its own line (muted, in parentheses). (b) A healed injury stays on screen in its Done view for the WHOLE visit: only injuries already healed when the page loads are hidden (`healedIds`, kept in state from the first load; `shownInjuries`); an injury healed during the visit disappears on the next visit. A re-save and the edit text use active injuries only (`visibleInjuries`), so a healed row is never replaced. Rows stay in the database; failure rollback and the error toast are unchanged. With no active injury on a fresh visit the empty state shows. (c) "Clear injuries" is gone from the Recovery page: no button, no confirm sheet, no toast, no DELETE /injuries call (`clearInjuries`, `deleteAllInjuries`, `saveAction` and the draft store's `clearInjuries` were removed). The bottom has Edit injuries and Give feedback, then the disclaimer. An empty field disables "Update my plan". (d) The loading line says "This takes up to 15 seconds." (the client has no timeout of its own tied to it).
- Recovery and drills (2026-12-24, 4): the phase stepper has no numbered circle or check (the name, the weeks on tall screens, the highlight ring and the "›" stay; the screen-reader label is still "Phase 2 of 4 · Load it slowly, 2 weeks, current"). The "About X to next phase" line is gone (`daysToNextPhase`, `nextPhaseText` removed): the only length text is "This phase usually takes X." The drill how-to sheet shows ALL steps in one numbered list, then Key cue and "Watch on YouTube"; no "More" toggle, no "Common mistake" (the `mistake` field is still read, not shown).
- Homepage hero (2026-12-24): the signed-out hero is the real result player (`ResultView`, `fill`, `compact`, `topBar={false}`) on the public analysed demo clip `blue-v6-vertcity_1` (`public/demo/clips/<id>/{video.mp4,result.json,features.json,poster.jpg}`): the tip card, the skeleton overlay and the timeline come from that static data (no login, no user data, no API). While it loads, or if a file fails, the plain `<video>` shows. `fetchClip` in `lib/demoClips` loads it.
- Install sheet (2026-12-24): "Add Sendsei to your home screen" has no Close button and nothing focused on open (`Sheet noAutoFocus`: the dialog takes the focus, no ring); "Got it" is centered. iOS Safari steps, in order: 1 Tap the 3 horizontal bars (menu). 2 Tap Share. 3 Tap View more. 4 Tap Add to Home Screen. Where the browser has given us `beforeinstallprompt` (Chromium on Android), "Get the app" calls the browser's install prompt directly (one tap); if the sheet is open and the event is available, it shows one "Add to home screen" button (prompt()) instead of the steps; otherwise the menu steps. The installed app (display-mode: standalone) never shows the sheet.
- Homepage carousel (2026-12-24): exactly 4 slides, in this order, each with a header and a subhead: "Find your weakness" (the Profile page with the limiter, Fingers on demo data), "Rehab injuries faster" (Recovery), "Train with intention" (Plan), "Video analysis" (the result player on the public demo clip: tip card, skeleton). The rank-up and old strength slides are gone. The carousel is full-bleed on wide screens (`.home-snap` 100vw) with one large phone per slide: 332 px (86vw max) on phones, 400 px on desktop with the neighbours smaller and quieter. Screenshots are 390x844 at 3x (1170x2532) WebP, under ~200 KB each, regenerated by `scripts/landing-shots.mjs` from `dev-shots.html` (invented demo data; the `#/video` dev route loads the public demo clip); slide 1 loads eagerly, slides 2-4 lazily.
- Carousel images (2026-12-24, 2): every screenshot hides the bottom nav; the profile image starts at the top of the grade card and ends at "Edit strength data" (no About you, Notify, Feedback, Sign out, no email line); it is shorter (1170x1680) and the other three are 1170x2532. On wide screens a phone is 280-400 px (height-aware: `clamp(280px, (100svh - 240px) * 0.46, 400px)`) so the phone, title and subhead fit one screen; the active slide is not scaled up.
- Carousel on wide screens (2026-12-24, 3): the phone is 400 px wide (text about 1:1 with the app) and the image is cut to about 690 px high (top of the screen; the video image is centered), so the active slide is large and the section may be taller than a short window: the page scrolls, the title and subhead stay right under the active phone. Neighbours are 0.86 scale and dimmed. Phones (under 768 px) are unchanged: 332 px, one per slide. Slide 4 is titled "Technique analysis" (2026-12-24).
- Carousel neighbours are clickable (2026-12-24): every slide but the active one has a transparent button over its screenshot (`.hc-hit`, aria-label "Show slide N: <title>", focusable, Enter/Space, pointer cursor, the slide brightens on hover on wide screens). A click or key press scrolls that slide to the centre, like a swipe or a dot; the button takes the click, so nothing inside the image reacts. The active slide has no button. Arrows, dots, swipe, arrow keys and scroll-snap are unchanged.

## Strength: six areas (backend v1.97, 2026-12-25)

- Areas, in the backend's display order (shared by the profile bars and the editor sections): Fingers (`max`), Pulling (`general`), Power, Endurance (`power_endurance`), Tension (`tension`, now CORE), Board climbing (`board`). `areas_total` is 6.
- New tests: 90° lock-off hold (Pulling, whole seconds 0-120), Hanging leg raise (Tension, reps 0-60), L-sit (Tension, seconds 0-300, one decimal). Board tests moved to Board climbing; the "other board" label is "Tension Board".
- Tension and Board climbing are optional like before: their bars and sections show once the area is rated; onboarding does not ask for them. The lock-off test is an optional extra and never make a section "missing".
- Limiter wording: "board strength" (board) and "core tension" (tension) from `AREA_PHRASE`; the backend label wins when sent.
- Words come from `GET /strength/options` (label and help of each test, loaded once, public) with the built-in definitions as the fallback; limits, area membership and units stay hard-coded.
- Rank-up safety: `rankUps` compares the same area key only. A new key (`board`) or a missing one is never a rank-up or a drop, and an unrated area is left out, never zero. The score cache prefix is `sendsei.score2.` so a pre-v1.97 estimate (where `tension` meant the board) is never read.

### Area names and unrated bars (2026-12-25, supersedes the notes above where they differ)

- ONE name map, `AREA_LABEL` in `lib/profile.ts`: Fingers, Pulling, Power, Power endurance, Tension (core), Board climbing. Used by the profile bars, editor titles, limiter text ("Limiter: V3 fingers."), plan why, the landing list and the training-load labels. The backend's own labels (why.limiters, /strength/options) never override it.
- The profile shows a bar for ALL six areas. An unrated area reads "V?" on the right (screen reader: "not rated yet"), has an empty track (all segments faint grey, no stub), and sorts after the rated areas in the standard order. No status colour and no "Your limiter" tag on it. The shared scale still comes from RATED areas only (Power counts as V13+). A test typed but not scored yet shows "Entered" until the score returns.
- Unrated areas are left out of the estimate (never zero), so rank-ups never see them.

## Strength: eight areas, phase tests (backend v1.99, 2026-12-25)

- Eight areas (`AREA_LABEL`): Fingers, Pulling, Power, Power endurance, Tension, Board climbing, Foot control (`foot`), Ankle & calf (`ankle`). `areas_total` is 8. The editor and the profile always show all eight (lowest first, unrated last, unrated bars "V?"). Foot and Ankle are optional like Tension and Board (`OPTIONAL_AREAS`): never "missing", not asked in onboarding.
- Phase tests (`kind: "phase"`): Target tapping and reaching (foot) and Calf raises (ankle). One picker per leg (Not tested, Elderly, Beginner, Intermediate, Advanced, Pro; stored as whole 0..4 in `target_tap_left/right`, `calf_raise_left/right`), plus optional finer numbers (`target_tap_hits_pro` 0-10, `calf_raise_reps_1leg` 0-60, `calf_raise_added_kg` whole kg/lb in the UI). The "?" opens the help, the numbered steps, the cue and the phase table (phase -> description). The score is the weaker leg; the caption under the pickers reads "Intermediate (left) / Advanced (right), scored: Intermediate. Next phase: Advanced" (no "Next grade: N lb" line for these rows). Phase rows have no number to hit, so `goalFor` is null for them.
- Open-hand max hang was built and then REMOVED (2026-12-26): no field, no edge chips, its keys are never sent. The hang is called "Max hang" (the web's name wins over the backend label).
- From `GET /strength/options` when it loads: each test's label and help, and for the phase tests the phases (name + description), steps and cue. Built in (fallback and always): keys, area membership, limits, units, input kinds, and a copy of the phase text (`PHASE_TESTS`).
- Rank-up safety is unchanged: new keys (`foot`, `ankle`) only add, an unrated area is never zero.
- Phase pickers: Not tested, Beginner, Intermediate, Advanced, Pro. Elderly (phase 0) is not offered and not in the help table; a stored 0 still shows as "Beginner or below" and still scores. The extra numbers (taps hit, one-leg reps, added load) have no "?" and show ONLY while the weaker entered leg is Pro (every entered leg on Pro; one leg alone counts; one Pro leg and one below shows the hint "The extra numbers apply when both legs are Pro."); when no leg is Pro they are hidden and NOT sent (the typed text stays in the form, so it comes back if Pro is picked again; a save while hidden drops the stored value).

### Edit strength data layout (2026-12-26)

- A 6-column grid per area. Rule: short numbers (Max pull-ups, Lock-off 90°, Leg raise, L-sit) sit two per row; the three boards sit three per row with the labels Moon, Kilter, Tension (full names are in the "?" help); everything else (weights, dropdowns, chips, 4x4, repeaters, phase pickers) is full width. The short labels never wrap; below 340 px the pairs stack. Order = profile order.
- Hierarchy: section title + ring = level 1; test label = level 2 (16/24 semi-bold, the same everywhere); caption and helper = muted level 3; inputs are 44 px high with the unit inside. Wide screens (768 px and up): the editor is one centred column, 560 px max.
- The extra phase numbers sit in a 2-column grid (a single one is full width).

## Strength: seven areas, Foot control with two tests (backend v2.01, 2026-12-26; supersedes the eight-area notes above)

- Seven areas (`AREA_LABEL`): Fingers, Pulling, Power, Power endurance, Tension, Board climbing, Foot control. "Ankle & calf" is gone everywhere. `areas_total` is 7. Foot control is optional like Tension and Board.
- Target tapping (renamed from "Target tapping and reaching"): per-leg pickers Not tested, Beginner (2), Intermediate (3), Advanced (4), words and descriptions from options with a built-in fallback. A stored 0 or 1 (removed phases) is kept as stored, the picker reads "Not tested", the caption says "Below Beginner" (BE scores it below V3). The extra field "Taps hit out of 10 at the Advanced layout" shows only when every entered leg is Advanced (hint when one is and the other is not); no "?" on it; not sent otherwise.
- Calf raises: ONE dropdown (Not tested, 2-leg flat, 2-leg step, 1-leg step, 1-leg step weighted; stored `calf_raise_level` 1..4, nothing sent when Not tested). The "?" shows the steps, the cue and the level descriptions (one-leg levels: use the weaker leg). One-leg reps and added load show only at level 4, no "?", not sent otherwise. Caption: "Level: 1-leg step. Next level: 1-leg step weighted". The old `calf_raise_left/right` keys are never sent (they drop on the next save).
- From options when they load: test labels and help, phase and level names and descriptions, steps, cue. Hard-coded: keys, areas, limits, units, input kinds, the fallback text.
- Rank-up safety: the `ankle` key vanishing is not a drop; `foot` can gain a second test and change grade only because the user entered data; unrated is never zero.
- 2026-12-26: the area 'Foot placement' is renamed 'Foot control' (key `foot` unchanged); the older notes above say Foot placement.

### Edit strength data: frozen section order (2026-12-26)

- The section order is computed ONCE per visit (`stepOrder` in `lib/gradeBars.ts`): from the cached estimate at mount, or from the first score if nothing was cached and no field has been focused yet; if the user focused a field first, the standard area order stays. It does not change while typing, saving or on a live score refresh (the rings and "To next grade" still update). A new visit (the page mounts again, or the route section changes) takes the fresh order. The profile page's bars still sort live.
