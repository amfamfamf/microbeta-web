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
  the loader shows. `role="status"` with the visible label ("Loading…", "Checking your invite…"). Reduced motion: one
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
"Log in", "Join waitlist") is unchanged. Its old items moved: the climbing profile is in Training plan; Sign out is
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
- Where: signed in and invited, on every page except the full-screen players (`/jobs/:id`, `/climbs/:id`, plus the
  share and demo clips), /login and /waitlisted. The players have a bottom scrubber and their own back control.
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
| `.scrubber-*`, `.cue-dot` | Video scrubber inside `.vc-bar`: ice thumb, solid fall tick, tip ticks |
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
  page never scrolls under it. No app bar, no `FloatBar`, no dark strip on job, share and `#/demo/:clip` pages.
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
  the top icons shrink to 30 px circles (44 px hit areas). The old `/demo` page (not one-screen) has no list.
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
  (12 px, `--vc-fg`). The fall is a solid tick on the track only (no text): 4×16 px `--ov-fall` with a 1 px Deep
  outline, wider than a tip tick.
- Track: 28 px visual, 44 px hit area (`::after`).
- Tip ticks `.cue-dot` (2026-12-01, were dots): one per cue moment, on the track. A 2×10 px white tick with a Deep
  outline; the tick of the tip open on the video is 3×16 px `--cog` with a glow, so the position knob is the only
  circle. Each has a 44 px hit area and sits above the track, so a tap on a tick opens its tip instead of seeking.
- Sync both ways: a tap on a tick seeks the video and opens that tip on the video; prev/next on the tip highlights
  that tip's tick. Playing past a cue's moment does not open it (no auto-advance).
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

### Homepage (the demo), demo clips and the waitlist
**Waitlist OFF (2026-12-17, `WAITLIST_ON = false` in `src/lib/flags.ts`).** Everyone can sign in with Google and use the app. With
the flag off: no "Join waitlist" anywhere (`JoinWaitlistButton` renders nothing), no "Already invited? Log in" (`LoginLink`),
/waitlisted redirects (signed in: /jobs, else /), and every signed-in user counts as invited (`inviteFor` in
`lib/inviteGate.ts`; the `invites` table is never read). The one sign-up call to action is "Continue with Google"
(`StartButton`: the filled button on the feed's last item and the plan card); the top bar shows a filled "Log in"; /login says
"Use your Google account." with "Continue with Google". Nothing was deleted: set the flag to true and the rest of this
section applies again. The backend gate (`is_invited`) must match the flag. The text below describes the flag-on state.

Two doors: "Log in" (invited climbers, Google sign-in) and "Join waitlist" (everyone else: an email + phone sheet,
no sign-in).
- The homepage is the demo, already open, as a TikTok-style feed (`DemoFeed`); a new visitor never has to leave
  it. The page never scrolls (`.app.feed-app`, 100svh, `overscroll-behavior: none`, no layout shift when a phone's
  browser bars collapse): the app bar (logo, then `.topbar-auth`: compact "Log in" (`.btn.ghost.small`) and "Join waitlist"
  (`.btn.small`, the only filled button)), the eyebrow, title and subhead stay put on every clip (see "Night ice"
  below). Below them, `.feed` is a fixed frame (the rest of the screen, `touch-action: none`) with
  the clips stacked vertically inside it. A vertical drag moves the current clip with the finger; on release it
  slides out and the next one slides in from below (transform, 280 ms `--ease-standard`) when the drag went 20% of
  the frame or was a flick (≥ 0.5 px/ms), else it snaps back. Down does the reverse. Past the first and last slot
  the drag follows the finger at 30% (rubber band). Wheel/trackpad: one clip per gesture (`lib/wheelGate.ts`: later wheel
  events are ignored until they pause for 220 ms, or until a new flick starts inside the last one's inertia tail:
  deltas jump to 1.5× the recent ones, or reverse, at least 300 ms after the move; 2026-12-01); ↑/↓ and PageUp/PageDown: one clip. No wrap. The overlay, tip, chips and
  scrubber belong to their clip and move with it. The direction locks in the first 10 px: sideways = tips.
- Intro (2026-12-01; 2026-12-08: all timings 1.2x faster, `HomeIntro`, `lib/homeIntro.ts`): on every load of the homepage (refresh included), the feed
  frame first shows ONE continuous scene on the page background, centred (78% of the frame, max 440 px):
  `SenseiIntro` (in `SenseiFall.tsx`), the fall's own drawing with three extra rows of holds below. One sensei, one
  wall, one size, one camera, no cut: 0–1.67 s he climbs two slow moves (lead hand reaches, body pulls up 40 px, other hand,
  then feet; right, then left), 1.67–2.5 s the right hand slips ("!"), he swings off and lands on the pad with a squash
  and a small bounce (the fall timeline t 1.1 to 2.52, a bit faster). Then the layer fades out slowly (750 ms, ease-in-out) onto the first
  clip, which loaded underneath (poster, no blank frame). It covers the frame only (same box, no shift); the header,
  Log in and Join waitlist stay usable. A tap, click, wheel or key skips it at once and does not also move the feed.
  Not shown with reduced motion or on a `?clip=` deep link. A wall-clock backstop (2.75 s) ends it if animation
  frames are throttled.
- Plan card (2026-12-01, `PlanCard`, `lib/feedSlots.ts`, redesigned 2026-12-01 with `lib/planDemo.ts`): one full feed
  item right after the 4th demo clip (or before FeedEnd when there are fewer), id `plan` (`?clip=plan`), counted once
  per load as `plan_card_view` (the switch is not counted). It shows the plan is personal: h2 "A plan built from you",
  "Same app, two climbers, two different weeks.", a segmented switch (role tablist, aria-selected, ←/→) "Maya · V6" |
  "Sam · V3" (Maya first; `.plan-switch` never starts a feed drag), then for the picked climber four "Because → So"
  rows (input chip on the left, the change on the right; screen readers hear "Because …, so …") and a small 7-day
  strip (D1–D7 pills: Climb filled, Strength outlined, Rest faint, each with its word; a dot + short word on the days a
  row put something into). The panel fades in on a switch (180 ms; none with reduced motion). Every pairing is what
  `plan_rules.build_plan` (+ plans.py warm-up notes) gives for those profiles. Footer: what the plan uses, Join
  waitlist (same action as the top bar), "General training information, not medical advice." No "goals" claim. No
  inner scroll at 375×812, 375×667 and 1280×800 (compact steps at max-height 760/700 px).
- "Night ice": the signed-out homepage is always dark, whatever the viewer's setting (`useDarkHome` in
  `lib/homeTheme.ts` sets `data-theme="dark"` and `data-home="dark"` on <html> while it is shown and restores the
  viewer's theme on leave; job, share and login pages are unchanged). A `--home-slate` (#1A3344) → `--home-ink`
  (#06131C) gradient runs behind the whole page, top bar included (transparent, no frost or border); the feed items
  are transparent over it. The dark theme tokens style the rest: "Join waitlist" is ice on ink (about 13:1), "Log
  in" a light outline, the waitlist sheet dark.
  - `.home-eyebrow` "FREE AI COACHING": 13/16 (15/18 from 768 px), 600, 0.16em tracking, uppercase, `--home-ice`.
  - `.home-title` "SEND YOUR PROJECT.": hero font, uppercase, 0.03em, `clamp(34px, 19px + 4vw, 76px)`, line
    height 1 (34 px and two lines at 375 px; 76 px and one line at 1440 px).
  - `.home-sub` (copy unchanged), `--text-muted`: 15/21 on phones (3 lines at 375 px), 18/28 at most 60ch from
    768 px.
  - An old `#/?hero=…` link is ignored (there are no variants any more).
- Measured (eyebrow, title, subhead and the whole video on screen, no page scroll): 375x667 video 220x391 (the tip
  card covers the climber least); 375x812 302x536; 390x844 319x567; 430x932 367x652; 1440x900 314x558. Under the video, one line: "1 of 4 · ↑ Swipe
  up for more" (`.clip-count`, `.clip-hint.touch`; no hint on the last clip).
- Desktop and tablet (from 768 px): the feed page is up to 1200 px wide and its head is centered. The video sits at
  the bottom of its space (it is capped at 62vh), so the counter stays directly under it.
- Mouse/trackpad screens (`(hover: hover) and (pointer: fine)`): the counter reads "1 of 4 · ↓ Scroll for more"
  (`.clip-hint.fine`), and from 640 px wide two `.clip-step` buttons (44 px circles, `--surface` fill, `--border`
  edge, chevron up/down, "Previous clip" / "Next clip") sit 12 px right of the video, centered on it. Disabled at the
  first and last clip; hidden on touch screens.
- Full screen: removed (2026-12-01; no button, no mode, `lib/fullscreen.ts` deleted).
- First-visit swipe hint (homepage feed only; `DemoFeed swipeHint`, `SwipeHint`, `lib/swipeHint.ts`): over the
  current clip's video (ResultView `overlay` slot, `.vc-overlay`, inside the video box above the controls), a
  `--vc-hint-scrim` (Deep 900 at 55%, same in both themes) with, centered: a bouncing up chevron, a pointing hand
  (48 px, white) that travels up 72 px with a fading trail under the fingertip, fades and repeats (1.6 s loop), and
  "Swipe up for more clips" (16 px semibold, white). While it shows, the big play button and the tip/why card are
  hidden (`visibility`, layout kept). It stays until the first interaction anywhere: pointer down
  (on the hint, the video, a control or the top bar), wheel, or a key. Then it fades out (200 ms) and never shows
  again in this browser (`localStorage` `mb.swipe_hint_seen`, try/catch; blocked storage = once per page load). A
  tap on the hint only dismisses it (no play, no tip change); a swipe up that starts on it dismisses it and goes to
  the next clip. The top bar stays usable. Reduced motion: no loop; the hand sits at the top of its path, chevron
  still.
- After the last clip, an end slot (`.feed-end`, same frame): "Want this for your climbs?" with "Join waitlist"
  and, under it, "Already invited? Log in" (`.login-link`, small muted text with an inline link button). Signed in:
  "Upload a video" if invited, else "This Google account is not invited yet. Join the waitlist" (link to
  `/waitlisted`). Centered in the frame.
- Only the current clip plays and draws its overlay and tip. Its neighbors mount their video with
  `preload="metadata"` (off-frame, `inert`); clips further away are not rendered (no `<video>`). When the active item changes,
  the old one pauses, the URL follows (replace) and `demo_open` is counted. Videos do not autoplay; a tap plays.
- On the homepage the attempt / "Full video" row is hidden (`compact`).
- `?clip=<id>` (`#/?clip=IMG_1794`) keeps the shown clip in the URL (replace, no history entries), so it can be
  shared. Signed-in visitors are sent on: invited to `/jobs`, not invited to `/waitlisted`.
- `GoogleButton` (`src/components/GoogleButton.tsx`): "Log in" (`.btn.ghost`), Google sign-in; `LoginLink` is the
  inline "Already invited? Log in". The label never changes while Google opens (disabled, `aria-busy`); errors
  show under it in `.err`. Counts `signin_click` (demo id on a demo page). After Google: invited → `/jobs`; not
  invited → `/waitlisted`. The `/login` page ("Log in", "Continue with Google") is the same door.
- `JoinWaitlistButton source` (`src/components/WaitlistSheet.tsx`): filled "Join waitlist" in the top bar
  (`homepage`), the feed end (`feed_end`) and `/waitlisted` (`not_invited`). Counts `waitlist_click` on tap and opens
  the waitlist sheet (`dialog.sheet.waitlist-sheet`, the video stays behind it). No sign-in.
  - Title "Join the waitlist", Close; a muted line "Sendsei is invite-only for now. We invite new climbers each
    week."; then three required fields with visible labels: Name (v1.34, required since 2026-12-01;
    `autocomplete=name`, `maxlength` 80, `aria-required`; trimmed, inner spaces collapsed; always sent as `p_name`;
    never to track()), Email (`type=email`, `inputmode=email`,
    `autocomplete=email`) and Phone (`type=tel`, `inputmode=tel`, `autocomplete=tel`) with the helper "We'll text
    you once when your invite is ready. Msg & data rates may apply. Reply STOP to opt out."; a full-width filled
    "Join waitlist" (44 px; busy: "Joining…", `aria-busy`, repeat taps ignored).
  - Checked in the browser with the server's rules (email: one @, a dot in the domain, no spaces, ≤ 254
    characters; phone: E.164 via `toE164`, 10 digits = +1). Errors show under their field (`.err`, field border
    `--danger`, focus moves to it): "Enter your name." / "Enter an email like name@example.com." / "Enter a phone number: 10 digits, or
    + and the country code." Server `invalid_email` / `invalid_phone` show the same way, and v1.34 `invalid_name` under Name: "Use 80 characters
    or fewer for your name." (over 80; maxlength normally stops it) or "Enter your name." (empty); any other failure is one
    `.err` line above the button: `rate_limited` (PT429, HTTP 429) = "Too many signups right now. Try again in a
    minute.", else a connection message.
  - `join_waitlist(p_email, p_phone, p_source[, p_name])` (anon). `joined`: "You're on the list." + "We'll text or email you
    when you're invited."; `already` (nothing changes on the server): "You're already on the list." + "We'll text you when your invite
    is ready."; then Done. The SMS consent line is visible under Phone before submit (the server stamps
    `sms_consent_at` on join).
  - Phone keyboard open: the panel sits on top of it (`--kb-inset` from `visualViewport`), the intro line hides
    and the button sticks to the panel bottom, so it stays in view (375x667 with a 291 px keyboard: all fits).
  - Esc, the backdrop or Close closes it.
- Sign out lands on the homepage (`/`), not the sign-in page: `signOut` sets a `signedOut` flag, so RequireInvite on a
  guarded page sends the user to `/`; the homepage clears the flag once it shows, so a later guarded page (or an
  expired session) still goes to `/login` and back.
- `/waitlisted` (signed in with Google, not invited): h1 "You're not on the list yet.", "Sendsei is invite-only
  for now. Join the waitlist and we'll text or email you when it's your turn.", "Join waitlist" (the sheet, Google
  email filled in), and a sign-out link for an invite on another account.
- `#/demo/:clip` (deep link): the same feed (title and subhead included), opened on that clip, with floating
  ← Home and Share instead of the app bar (60 px top room for them); the route follows the clip on screen
  (replace). Read-only (no thumbs or notes). An unknown clip id shows an ErrorBox and a link home.
- Funnel counts (`src/lib/track.ts`): one row in `public.funnel_events (event, clip, created_at)` per event, fire
  and forget (errors ignored, never blocks the UI). Events: `landing_view` (once per page load), `demo_open` and
  `demo_play` (once per clip per page load), `signin_click` ("Log in" taps; demo id in clip), `waitlist_click` ("Join waitlist" taps; demo id in clip), `join_ok` (logged by the
  server inside `join_waitlist`, for joined and already; the browser does not send it). Dev builds only log, unless `VITE_TRACK=1`. Never send an email, phone or user id.
- `#/demo` (synthetic stick figure) stays as a dev fixture.

### Add videos (`AddVideo`: Video analysis, job page)
- "Add videos" (primary `.btn`) opens the file input directly: `accept="video/*" multiple`, no `capture`, no menu of
  ours. iOS then shows its own sheet (Photo Library / Take Video / Choose File); no `accept` value skips it and a
  web page cannot open the library directly, so a menu of ours only added a tap. Android opens its photo/video
  picker; desktop opens the file dialog. Every pick, 1 file included, goes to the group upload (added once,
  `location.state` cleared).
- The pair matches: same size class as each other (both small in the Video analysis title row, both medium in the
  empty card), so the same height, padding and font size. Each has a 16 px leading icon from one set (24 grid,
  1.8 stroke, 6 px gap): "+" on Add videos, a video camera on Record. Only filled (primary) vs outline (ghost)
  differs. On desktop Record is hidden and Add videos keeps its size.
- "Record" (`.btn.ghost.record-btn`, video-camera icon) opens the camera directly
  (`accept="video/*" capture="environment"`). Touch devices only: shown for `(any-pointer: coarse)`, hidden
  otherwise; no user-agent sniffing. Side by side with Add videos; under it, full width, where the button is wide.
- The group upload's own pickers ("Add videos" on step 1, "Add more videos" in the footer) are the plain picker,
  no Record.

### Disclosure
- `<details class="disclosure">`: the one card style (`--surface-2`, `--r-card`). The whole summary row is the button.
- Summary: min 52 px, title (16 px semibold) over a muted one-line hint of what is inside, and a 36 px `.chev`
  circle (`--surface`, `--border` ring) on the right. Hover `--surface-hover`, pointer cursor, focus ring.
  No native marker.
- Body: 16 px side padding, 14 px under the last item.

### Climb groups (several videos, one route each)
- Entry: Add videos with 2 or more videos picked opens the group upload with them (no separate "Several videos" link).
  Route `/groups/new`, invite-gated. Same `.upload-flow` frame, 3 steps ("Step N of 3", 3 dots; 2026-12-01, no Upload step): Add, Organize, Route details. Uploads keep running across all of them (in the app-level upload manager); Back keeps everything.
  - Step header (`.step-head`, one 28 px row on every step): "‹ Back" (`.link-btn.step-back`, 44 px tap target
    via negative margins; aria-label "Back to Add" on Organize, "Back to Organize" on Route details; none on Add) left;
    "Step N of 3" + the 3 dots (`.step-where`) right-aligned on every step. Tight spacing: 8 px from
    the row to the h1 (30/34 px, unchanged), 6 px h1 to intro, 14 px intro to the first card. At 375 the first card
    starts 70 px higher on Route details (191 vs 261) and 20 px higher on Organize (191 vs 211).
- Pick: "Add videos" = `<input type=file accept="video/*" multiple>` (no `capture`). The same file (name + size + lastModified)
  is added once; files handed over from Add videos are added once and `location.state` is cleared. Too big, too long or not a
  video → left out, listed in a `.banner.warn`.
- Organize (h1 "Organize videos", one line at 375 px in the 30 px hero face): intro "Group your videos by route and mark your sends." (no tip in the header). Routes are suggested by capture time
- Organize and route details thumbnails (2026-12-01, `makeThumb`, `lib/thumbFrame.ts`): drawn from a frame at 45 %
  of the clip. iPhone Safari gave empty or black frames (HEVC/HDR from the photo picker), so: the decoding <video>
  sits in the page off screen with muted/playsinline attributes, the frame is drawn only once painted, a muted play
  stands in when no seek event comes, and a black frame counts as a failure. A failure tries again near the start
  (after 1.2 s), then shows the browser's own frame (a muted <video> at #t=0.1). While a thumbnail is being made the
  box pulses (no animation with reduced motion), so it never looks broken.
  (file lastModified, new route at a 10 min gap). No divider lines: each route is a soft card (`.route-sec`:
  `--surface-2`, `--r-card`, 12 px padding, the same surface as the Route details cards) with its `.route-head` (the
  live route name only: no count, no per-route note) inside; its `.org-row`s are separated by 12 px of space, and
  the space between cards separates the routes. After the last route: "+ Add more videos" (`.btn.add-more`: full
  width, transparent, 1.5 px dashed `--border`, the "+" icon of Add videos); at 20 videos it is disabled with "20
  videos is the most for one upload." under it (the only time the limit is mentioned).
- Organize has no route fields; its Continue needs no color (only no undecided duplicates and no route over 20)
  and goes to Route details.
- Route details (h1 "Route details"; intro "Sendsei uses this for more
  personalized tips", no period: one line at 375 px, wraps to two at 320): one compact `.card.details-card` per
  route (padding 12 px), two columns from the card's top (96 px, then the rest, 12 px gap): left (`.details-side`)
  the `.route-head` name (600 16/20; the chosen color's 14 px dot, or the Kilter grid, inline before it, aria-hidden
  and absent until a color is picked; no video count; wraps to 2 lines in the 96 px column, never truncates, e.g.
  "Purple V11 · 2") with the thumbnail 8 px under it; right `.route-fields` (no panel background), the "Color"
  label's top level with the name's top.
  - Thumbnail (`RouteThumb`): the first video only, 96x128 (`--r-inner`, ▶ glyph bottom right), big enough to see
    the hold color. More videos: a "+N" pill top left (`--vc-btn` / `--vc-fg`). A tap opens the full-screen player
    (VideoViewer) on the route's videos from the first: ‹ › buttons at the sides, ArrowLeft / ArrowRight, or a
    sideways swipe; "N of M" under the ✕; no wrap-around. iPhone Safari's native player plays the first video only.
    Closing returns focus to the thumbnail.
  - Fields (contract v1.24: sent at finalize as `hold_color`, `grade`, `wall_angle_deg`, `utc_offset_min`), each a
    `.field-stack` (small 600 13/16 label above, control filling the right column; Color, Grade, Wall angle stacked, 8 px apart). **All three are required; nothing is preselected** (2026-11-30;
    the old remembered wall angle is gone):
    - "Color": `ColorSelect`, a custom select-only combobox (button `role="combobox"`, `aria-haspopup="listbox"`,
      `aria-activedescendant`) with a portalled `.menu.listbox`, fixed fully below the button with a 6 px gap, never
      over it. When there is not room below, opening first scrolls the page up so there is; only if the page cannot
      scroll far enough does it open above the button. On open the active option is the chosen value, scrolled into
      view inside the list (the page does not move for it); nothing chosen = the first option. Every option and the chosen value show the 18 px `--hold-*` dot (Kilter board: the dotted grid) beside
      the name, never color alone; the chosen option is bold with a ✓. Placeholder "Pick a color". Keys: Enter / Space
      / arrows open; arrows, Home, End move; Enter / Space choose; Escape closes; Tab closes; letters jump
      (type-ahead, 500 ms; one letter repeated cycles). A tap outside closes it. Focus stays on the button.
    - "Grade": native select (transparent, over a box that shows the value), placeholder "Pick a grade", VB, V0 … V11.
    - "Wall angle": native select, placeholder "Pick an angle": Slab (sent −10), Vertical (0), Slight overhang, about
      15° (15), Overhang, about 30° (30), Steep, about 45° (45), Roof, 60°+ (70), Not sure (sent null; it counts as
      an answer). Color Kilter board: the board's angles instead, 0° … 70° in 5° steps, plus Not sure. Changing the
      color keeps the angle only if the new list has it (Slab → Kilter clears it).
  - The three controls share one box so the card reads as one form: the column's width, 40 px tall, pill, 1 px
    `--border`, `--surface` fill, 400 14/20 text with an ellipsis when long, the same ▾ at the right, placeholder in
    `--text-muted`. Grade and Wall angle: `.select-wrap` draws the box and the value (`.select-text`); the native
    select lies over it at opacity 0 (16 px font, so iOS does not zoom), so a tap or the keyboard opens the system
    list, which shows the full text; focus ring via `:has(select:focus-visible)`. "Slight overhang, about 15°" fits
    at 375 and shows "Slight overhang, …" at 320. Lists and option sets live in `lib/groups.ts` (`GRADES`, `WALL_OPTIONS`,
    `KILTER_ANGLES`), so the card is easy to change.
  - Footer (`.org-footer`): "N uploading" while uploads run; while anything is missing, one hint naming the first
    missing field in route order and card order, e.g. "Pick a grade for Route 2." / "Pick a hold color for Route 1."
    / "Pick a wall angle for Blue V4." (`missingHint`, with the route's live name). Continue is then `.is-blocked` +
    `aria-disabled` (focusable, tappable): a tap scrolls that field to the middle, focuses it and flashes its row
    (`.field-flash`, the Organize `row-flash` ring, 1.6 s). When all is answered, Continue hands the routes to the
    upload manager and goes to Video analysis.
- US spelling "Color" in all UI text; API field names (`hold_color`) and code identifiers (`colour`) are unchanged.
- Route names as the server gives them: "Blue V4", "Blue" (no grade), "Kilter V5"; a repeat gets " · 2"
  (`routeNames`). Before a color is picked (all of Organize): "Route 1", "Route 2", … in order. Shown live on the route head and on the
  Video analysis upload card. The server makes the real name at finalize (same rule, " · 2" for a repeat
  that day in the user's UTC offset), so POST /groups sends `name: null`; the route's tile shows the server's name once
  it is started. bad_hold_color / bad_grade / bad_utc_offset get plain messages.
- Organize row: a drag handle (see "Drag to reorder"), then a 64x80 thumbnail from 45 % into the clip (not the first frame) with a ▶ badge (`--vc-btn`); it is a
  button that plays the clip full screen from the start, sound off, native controls (scrub, unmute). iPhone
  Safari (no element Fullscreen API): its native player, `webkitEnterFullscreen()` on a playsInline video started
  in the tap; Done stops it. Everywhere else: `VideoOverlay`, a fixed full-viewport `.video-viewer`
  (`--vc-stage-bg`, video `object-fit: contain` inside the safe area, 44 px ✕ `.video-viewer-close` on `--vc-btn`)
  that also asks for `requestFullscreen()`; Escape, ✕ or leaving full screen closes it and stops playback; focus
  goes to ✕ on open and back to the thumbnail on close. Then "time · length" ("Nov 14 · 12:06 PM · 0:17" for a
  video not filmed today; `clipLabel`) and the `.outcome-switch` (one joined pill, Attempt |
  Send, default Attempt): Attempt on = `--primary` fill; Send on = `--success` text, 1.5 px `--success` outline
  and ✓, and the row gets a 3 px `--success` edge (`::before`, in the card padding 8 px left of the row, so its content stays
  aligned with the other rows), so sends stand out. Right: ✕ (`.row-actions`), vertically centred on the row like the drag handle
  (36 px, `--text-muted`, aria-label and title "Remove video"; it asks first with `ConfirmDialog`: "Remove this
  video?" / "It won't be analyzed. You can add it again later." / Cancel, Remove (destructive); Remove cancels the
  upload and sends DELETE /uploads/{id}. The duplicate notice's Remove does not ask). No "Change route": moving is
  by drag. One row at 375 px. Switch labels never wrap.
- Upload while you organize (contract v1.23; ships when BE deploys it): every picked video starts uploading as soon
  as the picker closes (POST /uploads, then tus), two at a time, oldest first (`UploadQueue`, `lib/uploadQueue.ts`).
  Organize rows show NO upload status and no progress bar (the user's call): no "Uploading", no bar, no
  "Analyzing"; uploads and pose run in the background. The only status on a row is a failure the user must act on
  (`permanentProblem`: a final upload failure such as too large (400 too_large / 413), this browser can't shrink it, or today's
  limit, or a
  server analysis failure): `.row-problem` "⚠ <reason>" (`--danger`, wraps to full width) + "Remove" (`.link-btn`,
  removes at once, like the duplicate notice); that row hides Attempt | Send and ✕ (it keeps its drag handle). A transient upload
  failure is retried silently, 3 times (2, 5, 15 s apart), then left for the hand-off: the manager retries and the
  Video analysis card shows it. After that (route page, job page) the four words stay: "Uploading N%" → "Analyzing N%"
  (`jobs.progress`, with the bar) → "✓ Analyzed" / "⚠ Failed" (+ "Retry" for an upload failure when it can help).
  No pulsing ring anywhere a bar or % shows (the bar is the indicator); the Video analysis tile keeps a static ring for
  Analyzing (no %). Status rows are read at once when the set of videos changes, then every 1.5 s. ✕ cancels the
  upload and sends
  DELETE /uploads/{id}. Leaving the page cancels uploads not yet attached
  (and deletes them); while any upload runs the browser asks before reload or close.
- Drag to reorder (`@dnd-kit/core` 6.3.1 + `@dnd-kit/sortable` 10.0.0 + `@dnd-kit/utilities` 3.2.2, pinned): each row
  has a handle left of the thumbnail (`.drag-handle`, a 6-dot grip, not arrows; 44 × 44 px tap target, `--text-muted`;
  aria-label "Reorder video", described by the instructions), on every row, duplicates and rows with a ⚠ problem
  too. The order of the clips in a route is the order sent to POST /groups (group_index); new picks start in
  capture order (`lib/reorder.ts`: `moveTo`, `stepTarget`, tested).
  - Drag a row within its route, into another route at any position, or onto "Drop here for a new route"
    (`.route-new-drop`, dashed, shown after the last route only while dragging; `--accent` border when over). A route
    left empty disappears at the drop (it stays shown, with a dashed "Drop here" slot, until then, so routes do not
    renumber mid-drag); routes renumber as before.
  - Touch first: press and hold the handle 250 ms (TouchSensor, tolerance 8 px) starts the drag; a normal swipe still
    scrolls (`touch-action: manipulation`), and the page stops scrolling once the drag starts. Mouse: 4 px move. The
    list auto-scrolls near the screen edges. The row under the finger is lifted (`.lifted-row`: `--surface`, the
    menu's shadow, scale 1.02: handle, small thumbnail, time, Attempt/✓ Send); its own place becomes a 3 px
    `--accent` line (`.org-row.placeholder`), the drop indicator. Routes get a faint `--border` ring while dragging
    and a 2 px `--accent` ring when the pointer is over them.
  - Keyboard, on the focused handle: Space (or Enter) picks up (`aria-pressed`, `--accent` fill, 2 px `--accent`
    ring on the row), ↑/↓ move one place and cross into the route above/below (down from the last route's last place
    = a new route), Space drops, Escape puts it back. Focus stays on the handle. A polite live region says
    "Picked up, Route 1, position 2…", "Moved to Route 2, position 1.", "Dropped in …", "Move cancelled. Back in …";
    pointer drags announce "Moved to …" too.
- Organize footer `.org-footer`: sticky at the bottom of the viewport (`--bg`, no top border, safe-area padding,
  full-bleed on phones), in the flow so the last row is never under it. Scroll cue (the only one): while rows are
  under it (the end of the list is below the footer's top edge), a 28 px fade to `--bg` sits above its top edge
  (`.org-footer.under::before`). Tight (8 px top padding, 6 px gaps): only the line(s) above Continue, then
  "Continue" (`.btn.wide`, primary). The footer holds only Continue, plus "Decide on the videos you already
  uploaded." while a duplicate is undecided (it blocks Continue). The tip is in the scrolling content, right under
  "+ Add more videos": routes with no Send → `.org-hint` with the lightbulb (`--accent`), muted: "**Tip:** For better
  coaching, upload a video of someone sending Route 1!" ("Route 1 and 2", "Route 1, 2 and 3"; real route
  names in full when any route has one: "Blue V4 and Green V3"; `routeList`; does not block).
- No "This is me" choice: private tool, every video is the user's own (v1.21: `is_me`, `source` and
  `training_consent_job_ids` are not sent). At most 20 videos per upload, all routes together (the daily limit is
  100). Videos past 20 are not added: they show in the "left out" list with "only 20 videos at a time; add it in
  the next upload". Step buttons in both upload flows say "Continue", not "Next"; Continue on Route details hands the routes to
  the upload manager and goes to Video analysis. `target_hint` is always null.
- Upload manager (2026-12-01; `lib/uploadRunner.ts`, pure state in `lib/uploadManager.ts`): one per signed-in user,
  mounted above the router (`UploadsProvider`), so uploads survive navigation inside the app. Picked videos start
  uploading at once (as before); leaving the flow without Continue cancels them and deletes their server uploads.
  Continue on Route details hands the routes over and goes to `#/jobs`. Per route (contract v1.33, live): once every
  video has a server upload id (POST /uploads answered; the file may still be sending), one POST /groups with the
  ids, outcomes and `route` {hold_color, grade, wall_angle_deg, utc_offset_min; skipped ones left out}, `name` null.
  The server starts the route when the last `/ready` arrives; the manager only finishes sending the files (tus
  resumes, so the job id stays). Network errors and 5xx: 3 more tries (2, 5, 15 s); a 4xx makes nothing, so the
  card's Retry calls it again. No finalize (the two-call path is gone from the web). The upload id exists only after
  on-device shrinking and POST /uploads, so with more than 2 videos the call waits for a free upload slot.
  - Video analysis, full width above the 3-column grid: one `.pending-card` per pending route, then the normal tile (hidden
    while its card shows). Name (one line, ellipsis) and "N videos". After POST /groups the card comes from the server
    rows (so it survives a reload): a route is pending while `climb_groups.submitted_at` is set, `finalized_at` is
    null and a job is still `uploaded`. Per video (`videoState`): uploading = `uploaded` with no `uploaded_at`;
    analyzing = `uploaded` with `uploaded_at`, or `analyzing`; ready; failed. Card (`serverCard`): "Uploading 2 of
    3…" with a bar (bytes from this tab), "Analyzing" (sliding bar) once every file is in, "Upload interrupted ·
    Retry" when this tab still has the file, "Upload interrupted. Add the video(s) again." for a video the server
    waits for and this tab cannot send (after a reload). A failed job's `error` (e.g. "The upload was interrupted.
    Upload the video again.") shows under it (`.err`). Before POST /groups answers (or when it failed, or the rows
    are behind), the card comes from this tab's uploads (`routeCard`), with the server's message + Retry on a
    failure (429 daily_limit, route codes). NotifyOptIn under the cards after a hand-off. Routes the server never got
    are kept in localStorage `mb.pendingUploads.<user>` for 2 days: after a reload "Upload interrupted. Add the
    video(s) again." with a 44 px ✕ (Dismiss).
  - While a route still has videos sending: `.upload-line` "Uploading N videos · keep this tab open", frosted, fixed
    just above the bottom nav on pages that show it (not on the full-screen players); the browser asks before a
    reload or close while any route runs.
- Organize and Route details rows still read the `uploads` row (polled) so a pose failure shows before Continue.
- Climb player `/climbs/:groupId?v=:jobId` (2026-11-30; replaces the route list page; old `/groups/:id` links
  redirect here). A route tile on Video analysis opens it. Every video of the climb is one item (a video is never split
  into "Attempt 1, Attempt 2"; with `compact` the player has no attempt chips or Full video, and an attempt still
  starts at its trim start). A send plays its whole video (2026-12-01): its trim window comes from fall detection and
  can be a few seconds of a long send, so ResultView ignores it when `result.outcome = 'send'`. Every player
  (result, raw clip, job page) shows the upload's thumbnail (`videos/{base}/thumb.jpg`, best effort) as its poster,
  and `useFirstFrame` (`lib/firstFrame.ts`) paints the first frame: when the video is the active one AND has data
  (whichever comes later), two animation frames later (layout and the slide transform settle) it seeks a paused
  video at its start to max(lo, 0.05 s) and confirms with requestVideoFrameCallback; no frame within 300 ms = one
  more seek, one frame on. So the box is never black (Safari, and Chrome on a cold load, paint nothing until a seek
  with data loaded and the video on screen; 2026-12-01: a seek at `loadedmetadata`, then at `loadeddata`, was not
  enough on the real send). Neighbors do not seek until they become active. Full
  screen (2026-12-01): no app bar; the feed fills `100dvh` with the safe areas as padding, on `--vc-stage-bg`, so a
  9:16 video on a taller phone has dark bands above and below (no light page bands, no gap above the feed). The
  video is letterboxed (contain), not cropped; the control row, ▲/▼ and the scrubber sit on the video, inside the
  safe areas. Order: `climbOrder` in `lib/climbOrder.ts`, sends first, then attempts, newest first in each
  (one function, so a change is one line); it opens on the first, or on `?v=`. A vertical feed (the demo feed's
  movement, shared as `useFeedNav`): one video per screen; swipe up/down, wheel and ↑/↓ move one video. ▲/▼ (40 px
  `.vc-icon` circles) and "2 of 5" sit over the video's right side, vertically centered (`.climb-steps`); ▲ hides
  on the first video, ▼ on the last (each keeps its place), both on a one-video climb. `?v=` follows the video on
  screen (replace), so reload and back keep the place; back (←) goes to Video analysis. No pills on the player. In the
  tip card's place (`.tip-card.vc-note`, under the control row): not analyzed yet = the raw video with the browser's
  controls and "Analyzing 42%" (the same words and bar as elsewhere); Failed = "⚠ reason" and Remove (the delete
  confirmation); a send = "This video contains a send. Scroll down to see your attempts." (the second sentence only when an attempt video is below it) Only the current video and its neighbors are mounted
  (neighbors `preload="metadata"`); a video that leaves the screen pauses; each video's result loads when it comes
  near. ⋯ (feedback, delete) is per video; deleting moves to the next video, or back to Video analysis when none is left.
  Coaching is for attempts only:
  on the job page a send (job `outcome = 'send'`, or `result.outcome = 'send'`) keeps its video and pose but has no
  fall reason, ghost, tips or comparison. Every analyzed video has Share. A job page of a grouped video goes back
  to its place in the player.
- Fall vs send (v1.22) on an attempt's job page. Missing `fall_vs_send` (older or single uploads) or `[]`: nothing.
  Otherwise Details opens with `.compare` (`--surface-2` card) "Compared with your send", its title led by a dashed
  `--ov-sender-tag` swatch (the legend for the sender colour). One block per fall and send (eyebrow "Attempt N" when
  the clip has several, "Send N" when the group has several sends):
  - `aligned`: "Show sender" / "Hide sender" chip (`aria-pressed`, shared with the video toggle), "Jump to the
    moment" chip (closes Details, turns the sender on, pauses at `moment_t`, switching attempt when needed), then
    "What the sender did differently" (`.compare-sub`, 14 px semibold) over the `differences` as a list exactly as
    sent (each a full sentence "The sender … ."; no prefix), or "No clear difference at this moment." when empty; "No sender figure for this moment." when `ghost` is null; link "Open the send".
  - `no_overlap` (a normal outcome: plain body text, not muted): "Your send and this attempt were on different
    parts of the route, so there's nothing to compare." `walls_differ`: "The walls in the two videos didn't match,
    so we couldn't compare them." `unavailable` or unknown: "We couldn't compare this attempt with your send." These
    two are muted small. No ghost in any of the three.
  - Control row: a "Sender" toggle (dashed figure with a flag; icon `--ov-sender-tag` when on) next to Ghost when
    the clip has a sender ghost or an aligned v1.30 `align`. Off by default.
  - v1.30 `align` (experimental, 2026-12-01). Missing or not `aligned` (unknown = `unavailable`): nothing new. When
    aligned (independent of the entry's `status`), a `.compare-hint` note (`--surface`, dashed `--ov-sender-tag` left
    edge) under the differences: tag "HINT · EXPERIMENTAL"; one sentence from `diverge` that never says who was right
    ("At 0:09, your right foot went to a different hold than the sender's." / "At 0:12, your body moved off the
    sender's line." / "You moved like the sender right up to the fall."; no diverge: "The amber line on the video is
    the sender's centre of gravity."); chip "Show where you part" (not for `fall`; jumps like "Jump to the moment" to
    `move.t` or `fall_t`); when there are holds, muted "On the video: a solid ring marks your hold, a dashed amber ring
    the sender's."; size note only past ±8% ("The sender is a bit smaller than you."). `cost` is never shown. If the
    entry itself was not aligned, its line becomes "We couldn't compare single moves with your send, but we could
    line up the two climbs." and the hint carries its own Show sender chip.
  - On the video with Sender on: the sender's COG line (`cog.send`, last 1.5 s, outlined `--ov-sender-tag`, fading)
    and an amber dot at now; within ±0.75 s of `diverge.move.t`, two 16 px rings on the holds (frame-0 points moved
    with the camera): yours solid `--ov-cog`, the sender's dashed `--ov-sender-tag`. Scrubber unchanged.

## Voice

Cues are commands of 12 words or fewer: body part + action ("Drop your left knee before you reach.").
Errors say what happened and what to do ("Your feet left the frame at 0:12. Step back and film again.").
No grade shaming.

## Accessibility

Tap targets ≥ 44 × 44 px. Never color alone: badges carry text, overlay lines differ in style.
Every cue is also text below the video. Follow light/dark and reduce-motion settings.

### Status words (2026-11-30)
- Four words everywhere: Uploading, Analyzing, Analyzed, Failed, from one mapping, `appState` in `lib/status.ts`:
  job `uploaded` and `analyzing` → Analyzing (a job row exists only after its file is uploaded, and pose runs on
  upload; a job stuck in `uploaded` shows Analyzing and the backend starts it, so no Start button), `ready` →
  Analyzed, `failed` → Failed. The job page pill, stepper (Uploading → Analyzing → Analyzed) and text all read it, so
  they never disagree. `StatusPill` (route page, job page): no ring (the progress bar beside it is the indicator), ✓ in `--success` for
  Analyzed, ✕ in `--danger` for Failed.
- Progress bar + percent wherever a video shows Uploading or Analyzing (`ProgressLine`, or the row's own bar):
  the Video analysis upload card (share of bytes), route page cards, job page. Upload % from
  tus; analysis % from v1.25 `uploads.progress` / `jobs.progress` (0–100; read with `select('*')` so an older backend
  does not fail). No number yet: an indeterminate sliding bar (static at reduced motion) and the word alone; the job
  page keeps its time estimate until the server reports progress. The estimate's "time left" (`timeLeftText`) is in
  seconds under 90 s and in whole minutes after (a 3-minute clip: "About 4 min left").
- Upload card bar while a phone clip is prepared: one bar for the whole local stage. Converting fills 0–50 %,
  sending fills 50–100 % (`stageShare`). Before any progress (duration read, POST /uploads) the bar slides
  (indeterminate) and the label reads "Preparing video…" until bytes flow. The picker button reads
  "Preparing videos…" while durations are read (in parallel).
- Job page before the result: the uploaded original plays (`.original-video`, signed URL to the `videos` bucket,
  native controls, muted), above the stepper; hidden after the 30-day cleanup.

### Video analysis (2026-11-30)
- One tile per route (`.route-grid`: 3 across on every width, 8 px gap), newest first: the route's first video's
  frame (by capture time), with the route name as a badge on it (2026-12-01, `.tile-badge`): top centre, 5 px down, a
  pill in `--vc-card` with `--vc-fg` 12/16 semibold text, one line, ellipsis at the tile width. No name row under the
  image and no status symbol. The badge drops the number the server adds to make a name unique ("Blue V5 2" shows
  "Blue V5", `badgeName`); the route page title keeps the full name. The tile's aria-label keeps the full name, count and the route's worst state (Failed >
  Uploading > Analyzing > Analyzed): "Blue V7, 3 videos, Analyzing". A route opens its route page; an old ungrouped video is
  its own tile, named by date, and opens its job page.
- Tile status (2026-12-08): analyzed = unchanged. Analyzing (or uploading) = frame at 55% opacity, the badge reads
  "Analyzing", and a 4 px bar at the bottom edge (`.tile-bar`, `--accent` on `--surface`) fills to `TileItem.progress`:
  the mean of the unfinished videos' real progress (`tileProgress`). With no number yet (any unfinished video at null or
  0) the bar is a sliding segment, never a fake percent; reduced motion shows a static faint full bar. Failed = a 7 px
  `--warning` dot before the name on the badge; the tile still opens the route page. The aria-label is unchanged.
- With at least one route: the title row has Add videos (+ Record on touch). Zero state: no top buttons; one
  `.empty-card` (centred): `SenseiFall` as its focal point, the user's sensei fall (sendsei-fall.html), 144 px wide
  (viewBox 320:480, so 216 tall; fixed box, no layout shift; transparent, no wall panel). It plays once when the card appears: the sensei strains, slips
  off the wall, lands on the crash pad (squash, dust), sees stars, waves with a heart, fixes his hat, and stops on a
  rest frame at 4.9 s (landed, eyes open); no loop, no rAF after that. The figure is its own button (`.fall-tap`,
  aria-label "Play the animation again", focus ring): mouse hover, tap/click or keyboard focus on it replays from
  t=0; the rest of the card does not; a replay during the play is ignored. Reduced motion: the rest frame only.
  Then
  "No climbs yet" (h2), the muted line "Add videos for Sendsei to watch you climb and give tips", then primary Add
  videos (+ Record on touch only). The top buttons stay hidden while the list loads; they
  show on a load error.

### Shrink before upload (v1.26.1, Organize)
- Storage takes at most 50 MB per video, so each picked video is re-encoded on the device before POST /uploads
  (`lib/compress.ts` → `compress.worker.ts`, WebCodecs + mediabunny 1.66.0, pinned): H.264, short side 720 px (no
  upscaling), 30 fps, audio kept as AAC at 64 kbps (2026-12-01, was dropped; a browser that cannot encode AAC drops
  only the audio). Video bitrate by length (v1.27, `bitrateFor`): 3.5 Mbps up to about 99 s, then 45 MB × 8 × 0.94 ÷
  length − 64 kbps (180 s → about 1.91 Mbps), so a 3-minute clip with its audio fits 50 MB with margin; still over 50 MB after the
  encode → one more try at 75 %, then "This video is still over 50 MB after shrinking it. Trim it to the climb." One video shrinks at a time; the uploads
  keep their own two slots, so video 2 shrinks while video 1 uploads. The decision is `planCompress`
  (`lib/compressPlan.ts`): already ≤ 720p and ≤ 45 MB → the original as it is; no WebCodecs/H.264 encoder (or the
  encode fails) → the original if it is ≤ 50 MB, else "Failed" with "This video is 87 MB and this browser can't
  shrink it. Trim it, or film at 1080p." (decimal MB, as the phone shows it; no Retry). An output that is not smaller
  than the original sends the original.
- The row says "Uploading" (indeterminate bar) while it shrinks, then "Uploading N%" for tus: no new word.
- The fingerprint is on the ORIGINAL file (so a duplicate matches however it was shrunk); `duration_s` and
  `captured_at` come from the original; `size_bytes` and `ext` (`mp4`) describe the file sent. Retry after a send
  error reuses the shrunk file.
- Size errors have no Retry: POST /uploads `400 too_large` shows the server's `message`; a 413 (API or storage) shows
  "This video is too large to upload".
- Measured (desktop Chromium, HEVC 1080p60 iPhone clips): 41.6 MB / 30 s → 12.8 MB in 2.2 s; 86.7 MB / 52 s → 22.9 MB
  in 3.9 s; 280 MB / 168 s → 73.5 MB in 11.9 s at 3.5 Mbps (before v1.27); with the length bitrate → 2.12 Mbps, 42.4 MB. The page
  thread never stalled over 7 ms. Not yet timed on a phone.
- Resize and color, every source (`GpuFrames`, `lib/hdrFrames.ts`): mediabunny's canvas path would resize with one
  bilinear sample (soft), tone-map HDR (crushed shadows) and re-encode the canvas as BT.709 / sRGB. The backend
  never tone-maps (its ingest is ffmpeg scale + libx264 yuv420p), so pose runs on the source's code values. On the
  GPU instead: WebGL `texImage2D` of the decoded VideoFrame gives the source's R'G'B' (half-float, no banding);
  a two-pass Lanczos-3 resize (ffmpeg `lanczos` sharpness) and the rotation; then a pass packs I420 with the
  source's own matrix (BT.2020 for phone HLG, BT.709 / 601 for SDR; limited range, 4:2:0 left siting), handed to the
  encoder as a VideoSample tagged with the source color space. Output tags: BT.2020 primaries + matrix + HLG (or PQ)
  for HDR input, the source's tags for SDR (untagged → BT.709). `rotate` cancels the track rotation so mediabunny
  hands over the decoded frames untouched. IMG_1767 (HLG) vs a lanczos reference of the source at 3 / 10 / 20 s:
  luma error 0.94 / 0.92 / 0.79 (was 1.09 / 1.09 / 0.97 with the bilinear canvas-style resize), luma gradient
  2.17 / 1.99 / 2.00 (was 1.98 / 1.82 / 1.83; ffmpeg lanczos + libx264 2.27 / 2.22 / 2.21; the same lanczos through
  the Mac's hardware H.264 2.06 / 1.96 / 1.90, so the rest of the gap is the encoder). SDR demo frame: Y/U/V equal
  to ffmpeg's lanczos. Encode time (desktop Chrome): IMG_1767 30 s 2.0 → 3.6–4.6 s, vertcity 52 s 4 → 5.2 s,
  greenray 168 s 13 → 17.2 s. No WebGL2 or float render target: the canvas path, still uploads.
- Pick-time size guard: 2 GB (`MAX_BYTES`, decimal; a 3-minute 4K60 iPhone clip is about 1.2–1.5 GB), only a sanity check; over it: "<N> MB is too large to
  process. Trim it to the climb." mediabunny reads the File in ranges (Chromium `slice().stream()`, WebKit
  `slice(a, b).arrayBuffer()`, 8 MiB cache), never the whole file. Length limit 180 s (v1.27, `MAX_SECONDS`); longer
  is left out ("N s long, the limit is 3 minutes"). The pick page says "Up to 3 minutes each."

### Duplicate warning (v1.26, Organize)
- On pick, each video gets a fingerprint (`lib/fingerprint.ts`): "v1:" + size + ":" + SHA-256 hex of the first 2 MB
  and the last 2 MB (`file.slice`, at most 4 MB read; files of 4 MB or less hashed whole), sent with POST /uploads.
  A `200 duplicate_of` answer (failed jobs and uploads never match) starts no upload. "Already uploaded" is said once per row: the notice's accessible name (no status word in the
  status slot: not "Uploading", not "Waiting"). Until the user decides, the row shows only its thumbnail, time and a `.dup-notice` (`--surface-2`,
  `--r-card`) in the text column: "You added this on Nov 28 to Blue V4" (only Video analysis jobs match, so a route name
  is expected; the date alone is the fallback), then two real buttons (`.btn.ghost.small` on `--surface`): "Upload
  anyway" (the same request with `allow_duplicate: true`) and "Remove". Attempt | Send, ✕ and Change route are
  hidden on that row. Continue then looks disabled (`.is-blocked`, `aria-disabled`) with "Decide on the videos you
  already uploaded." above it, but stays tappable: a tap scrolls the first undecided duplicate (list order) to the
  middle of the screen, focuses its "Upload anyway" and highlights the row for 1.6 s (2 px `--accent` ring; static
  ring at reduced motion). The same-pick dedupe (name + size + lastModified) is unchanged.

### Hold tap: removed (2026-11-30)
- No "Tap the hold you fell from" anywhere in the upload flow (no row link, no "✓ Hold marked" line, no sheet).
  POST /groups sends no `target_hint`; the analysis finds the hold. `TargetPicker` stays only for `/demo/tap`.
- No single upload any more: every pick (one video included) goes to `/groups/new`, so every video gets a route card.
  `/upload` and `/guide` redirect there; FeedEnd's "Upload a video" links there. A video whose length the browser
  cannot read is left out ("add it from your phone, or try Safari or Chrome").


### Link preview and app icons (2026-12-01)

- `public/og.png` (1200×630, about 120 KB): `--bg`, the real SenseiClimb still frame (its reduced-motion frame) on
  the left, on the right the SENDSEI wordmark (`--font-glyph`, as in the header), a `--cog` rule, "Send your project."
  (Barlow 600) and "Get feedback on your climbing technique." (Barlow 500, `--text-muted`). Text stays 60 px inside
  every edge (iMessage and Slack crop). Always light.
- Icons: the sensei head (`public/favicon.svg`, SenseiHead's paths; its outline turns light in a dark browser theme),
  `favicon-32.png`, `apple-touch-icon.png` (180), `icon-192.png`, `icon-512.png` (head at 64 % on `--bg`, room for
  corner rounding and masks). The manifest lists 192, 512 and the SVG.
- Source: `scripts/og/og.html` + `og.tsx`, `scripts/og/icon.html`; `npm run og` builds them, serves the build
  with `vite preview` and screenshots them with headless Chrome (forced light and reduced motion), then downscales
  the icons with `sips` (macOS). Regenerate after changing the sensei art, the wordmark or the copy.
- index.html: description, og:* and twitter:* (summary_large_image), apple-touch-icon use absolute URLs from
  `%SITE_URL%` = `SITE_ORIGIN` (vite.config.ts, or `VITE_SITE_ORIGIN`) + `VITE_BASE`, because iMessage needs them.
  og:title "Sendsei: free V13 AI coach". iMessage caches a preview per URL: after a change, test with a
  fresh URL (`?v=2`).

### Profile page (2026-12-17, `/account`, `ClimbingProfile` inline; contract v1.29 §1, v1.53)
- The rightmost tab (tab label still "Account"; page title "Profile"). The climbing profile is inline, not a sheet.
  Order and details: see "Simplified layout" below (hero grade, About you, Strength areas, settings list).
  /profile redirects here. Training plan has no profile sheet: its "Edit climbing profile" button and its first-visit
  card ("Fill in your climbing profile") are links to /account.
- AUTOSAVE (2026-12-17; no Save button, no sticky bar). A change saves 300 ms after the last one; leaving a field (blur)
  saves at once; a save is skipped when nothing really changed, never overlaps another (`createAutosave`,
  `lib/autosave.ts`, tested), and waits while a typed number is out of range (half-typed "1" in Height is not saved as
  100 cm). Leaving the page, hiding the tab or `pagehide` flushes a pending save. The save upserts `profiles` (`profileUpsert`,
  tested): height_cm IS saved and loaded back (the plan's targets scale with it); injuries and wingspan are never sent.
  `tested_at` moves only when a test value changes. The units toggle changes the display only (no save until the next edit).
- Plan rebuild: NOT while editing (saves tokens). When the user leaves the page (route change, tab hidden, `pagehide`) the pending
  save flushes, then POST /plans runs once, only when a plan input changed (`planInputsKey`: grade, days, height, weight, sex,
  the six tests; not `tested_at`) and a grade or days exist. It carries on after the page unmounts. If it fails the plan still
  updates within a minute (server). The Plan page shows the old plan until then. Without a grade or days the About you card says
  "Add your grade or days a week to get a training plan." This is also how a new user gets a first plan.
- Live grades (contract v1.55): after each successful save (and once on load when a row exists) the page calls `POST /strength/score`
  (`scoreStrength` in `lib/api.ts`; no body; reads the SAVED row; writes nothing; 409 no_profile = ignored). The hero grade, limiter,
  area grades and goal lines draw from the last good answer (`strength[]` + `grade_estimate`, with `grade_estimate.limiter` and each
  row's `next_grade` / `next_target`). Latest wins (a sequence number drops stale answers); while one loads, or if it fails, the last
  values stay and editing is never blocked. The front end holds NO benchmark tables. A stored plan without `next_grade` / `limiter`
  shows no goal / no limiter.
- Days you can train (2026-12-17, behind `TRAIN_DAYS_ON` in `lib/flags.ts`, ON since v1.56 went live (off = hidden, never sent); off = hidden, never sent, and today's max-days slider stays):
  in About you: a labelled group of seven toggle chips Mon–Sun (`.day-chips`, 7-column grid, 6 px gap, `.day-chip` 44 px pill, `aria-pressed`,
  `aria-label` = weekday name; on = `--primary` fill) and the note "We'll plan up to 5 sessions and keep rest days." At least one day stays on
  (the last one cannot be cleared). With the picker ON the "Max days you can be in the climbing gym" slider is gone: `days_per_week` = the number
  of chosen days (`daysFromPicker`) and `train_days` = the list, both saved. The collapsed About you summary lists the days ("V5 · Mon Wed Fri Sat").
  It is a plan input (`planInputsKey`), so the plan rebuilds on leave.
- What you can use (2026-12-17, behind `EQUIPMENT_ON` in `lib/flags.ts`, ON since v1.56 went live; off = hidden and never sent): in About you under the weekday picker, a labelled group of toggle chips (`.equip-chips`, wrapping, `.chip` pills, `aria-pressed`): Climbing gym, Hangboard, Board (Kilter, Moon, Tension), Campus board, Weights (ids gym, hangboard, board, campus, weights). Saved as `equipment` (list order). A plan input (`planInputsKey`), so the plan rebuilds on leave. The collapsed summary ends with it ("V5 · Climbing gym, Hangboard"). Plan page "Why this plan fits you": a "Your equipment" item with one bullet per workout left out for missing equipment ("Hangboard excluded: you do not have a hangboard", same `.plan-excluded` list as the injury bullets) and an "Edit what you can use" link. Backend shape (contract v1.56): `excluded[]` entries for equipment carry `equipment: [<one id>]` and a `reason` that names what stands in; the page shows the `reason` as written ("No hangboard: board climbing on small holds instead"), apart from the injury entries. `plan.equipment_note` (the no-gym line) is the item's text when set, and the matching `gym_sessions` bullet is not repeated. Empty chips = no restriction (hint "Leave empty if you can use everything.").
- Save status: ONE quiet 13 px line at the top of the page (`.save-status`, `role=status`): "Saving…",
  "Saved", or "Could not save. Retry" ("Updating your plan…" only shows if the user is still on the page when the rebuild runs).
- Whole numbers only: height, weight, added weight, reps and levels are whole (inputmode numeric everywhere; assisted weights use the
  "Assisted" switch, so no minus key is needed). On blur a decimal is rounded and an out-of-range value is clamped to
  the field's range, and the box shows that value (`normalizeForm`, tested). Text that is not a number clears. No number
  errors. Imperial height carries inches (6 ft 14 in → 7 ft 2 in) and clamps to 3 ft 3 in – 7 ft 7 in. Weights round in the
  user's unit (160.4 lb → 160 lb).
- Simplified layout (2026-12-17), top to bottom (no page subhead under the title): (1) one quiet save status line, right aligned
  (`.profile-status`, always reserves its height); (2) the hero card (`.profile-hero`): the estimated boulder grade big (34/38
  bold `--accent`), "Estimated boulder grade", then the limiter line from `grade_estimate.limiter` (the backend picks the lowest-scoring
  of two or more rated areas): "Limiter: V3 finger strength. We'll add hangboard work to your training plan." The promise names
  only what the plan really adds (`LIMITER_PLAN`: pulling = weighted pull-ups and lock-offs, finger = hangboard work); Power and
  Power endurance get "Limiter: V4 power." with no promise. One rated area: "Test another area to find your limiter."; none:
  "Test an area below to see it."; (3) "About you" card, COLLAPSIBLE (open at first): header = chevron + title, units chips on the
  right when open; open shows the intro "This helps us personalize your estimated boulder grade and training plan. For example,
  taller climbers need up to 4% less finger strength for the same grade, and female climbers have their own targets.", then
  two SLIDERS (`SliderField`, native range input, accent `--primary`, value on the right in `--accent` 16 semibold, end labels under the track): "Hardest grade you can send in a session" V1–V12 (a stored VB, V0 or V13+ still shows and saves; the thumb sits at the nearest end; `gradeToSlider` / `gradeFromSlider`, tested) and "Max days you can be in the climbing gym" 1–7 (muted line "Recovery matters, so your plan may use fewer days."; the value is still `days_per_week`, now meant as a MAXIMUM). Not set: "Not set" in muted text and a quiet thumb in the middle; the first move or a tap on the thumb sets it. Saves like any field (300 ms debounce), Height (cm, or ft + in)
  and Weight side by side, Sex, and a one-line nudge only when something is missing ("Add your grade or days a week to get a
  training plan." / "Add your weight to score your lifts."). Collapsed it shows a one-line summary (`aboutSummary`: "V5 · up to 3
  up to 3 days/wk · 5'10" · 161 lb · Male"). It collapses by itself when the user opens a strength area or focuses a strength field (click
  handler as well as focus: Safari does not focus buttons) and can be reopened by hand. (4) "Strength" card: "These strength
  benchmarks are based on 50K+ climbers." then four collapsible area rows (`.area-head`, 52 px, one open at a time, `aria-expanded`):
  Pulling strength, Finger strength, Power, Power endurance (keys general, max, power, power_endurance), each with its state on
  the right ("V5" in `--accent` when rated, "Entered", or "Not tested") and a chevron. Opening a row shows its tests (`TESTS` in
  `lib/profile.ts`: weighted pull-up and max pull-ups; max hang; campus board list; 4x4 grade and repeaters). Each test is its
  short label plus a "?" button (28 px, `aria-expanded`) that opens the how-to text. (5) the Recovery link. Below: one settings
  card (`.account-list`): the ready notice, Give feedback, and last the Google name + email on the left with Sign out on the right.
- Goal line under a test with a value (replaces the old badge card): "Hit +48 lb to get V6 strength" (`.goal`, 14/20, the action
  semibold `--accent`). It is the NEXT band above the user's current level in that test: `next_grade` and `next_target` from
  `/strength/score` (`lib/strengthGoal.ts` only formats them, tested). For the two 1RM tests `next_target` is the ratio
  (body + added) ÷ body, shown as ADDED weight in the user's unit, rounded up; others: "Hit 12 in a row", "Reach 1-4-7", "Finish a V6 4x4", "Hit 8 reps". At the
  top band: "You're at the top of our benchmarks". A weighted test with no body weight shows no goal and "Add your weight to see
  your goal and % of body weight."
- Weighted tests (pull-up, max hang): a − / + stepper (5 lb or kg per tap, 40 px buttons) around a whole-number box, an
  "Assisted" checkbox for a minus value, on the weighted pull-up ONLY (max hang is unassisted or not done: no Assisted switch, no minus, clamped at 0; so the number pad is enough; `splitAdded` / `joinAdded` / `stepAdded`, tested), and
  the live added % beside it ("27% of body weight"; assisted "-30%"); no weight: "Add your weight to see % of body weight."
  Other numbers use inputmode numeric boxes; the campus board is a list of ladder levels.
- No aerobic or rope tests. A test's value is added kg (negative = assisted), scored by the plan as (weight + added) ÷ weight;
  the page shows added ÷ weight. `tested_at` moves to today when any test value changes. `strength_tests` is one jsonb value:
  a save replaces it; the v1.31 keys the form never asks (`LEGACY_TEST_KEYS`) are stripped.
- Strength badge (v1.39 `plan.strength`) under each test with a value: "V8 1RM pull-up strength" (`--accent`), "Stronger
  than about 90% of climbers", a muted "Target for your grade: …" (`strengthChip`, tested). Only the two weighted tests
  set the plan's gaps; the plan page's "Your strength" line counts only those.
- The safety lines (`rule_notes`, the fixed disclaimer) are never shown here.

### Training plan (2026-12-01, `/plan`, contract v1.29 §2, v1.39 auto-rebuild; profile merged in 2026-12-01)
- Nav tab "Training plan". Shows the newest `training_plans` row, and subscribes to new rows (Realtime, owner rows):
  the server rebuilds the plan whenever an input changes (profile, injuries, a new or deleted own climb), so a
  rebuild shows without a reload. No "Make a new plan" or "Update my plan" button.
- No plan (zero state): H1 "Build your training plan", muted "A week of sessions from your grade, your training days
  and the tips from your recent climbs. Start with your grade and days; the rest is optional.", then the climbing
  profile form. Its button is "Make my plan" ("Making your plan…"): it saves the profile, then calls POST /plans. If
  that fails, the save bar says "Your profile is saved, but the plan was not made: … It also appears here by itself
  within a minute."
- With a plan: the head row is H1 + muted "Updated {date} · N days a week" and, on the right, a small ghost "Edit
  climbing profile" (it wraps under the title on phones). It opens the form in a `Sheet` (`.profile-sheet`, title
  "Climbing profile"): a bottom sheet up to 92svh that scrolls, its save bar sticky on `--surface`; from 768 px a
  right side panel, 440 px wide, full height. Save shows "Updating your plan…" while it saves and calls POST /plans,
  then "Saved. Your plan is up to date." (or "Saved. Your plan updates within a minute." if the call failed). The
  strength badges in the form refresh from the new plan.
- Plan view, top to bottom:
  - the head row;
  - one line (15/22): "Personalized to your strength, injuries, and recent attempts.";
  - "Your split": one row per training day (rest days left out) as a `<details>` card, closed at first: "Day 1" (semibold),
    the session title (16/22 semibold), the length on the right (muted) and a chevron. Opening shows the blocks ("name …
    4 × 3 a side · rest 2 min") under a hairline. Under the list, a muted "3 rest days" ("1 rest day"). No training
    days: "No training days this week.";
  - card "Why this plan fits you" (`.plan-why`), from the plan and `training_plans.inputs` only (`whyPlan` in
    `lib/plan.ts`): **Your grade** ("built for V5 and your 4 training days a week", needs `inputs.profile.max_grade`);
    **Your recent attempts** (each focus category's "N of your cues in the last 30 days were about feet." plus "Your
    sessions have feet drills for that." only when a session title names it; else "no coaching tips from your recent
    attempts yet"); **Your strength** (how many tests are below the target for the grade, then the strength badges);
    **Your injuries** (the injuries on file, and a bullet list, one per workout left out: "Hangboard excluded: Right wrist injury, phase 1 of 3 and Left hamstring injury, phase 2 of 4" (only workouts the injury-free plan would include; no list when none); or "No
    injuries are on file. Add them on the Recovery plan page…"). Never a safety line.
  - No "What to work on", no "Left out for safety", no `see_physio` banner, no `rule_notes`, no summary paragraph and no
    disclaimer on this page: the Recovery plan page owns the warnings.
- Last, under a `--border` hairline: wide ghost "Give feedback" → the feature-request sheet in plan mode (title "Give
  feedback", placeholder "What would make your training plan better?"; `feature_requests` with job_id null and the
  body prefixed "[plan] "; "Thanks — we read all feedback.").
- Events: `plan_made` {status, days, source}, `plan_view` {status} once per plan, `plan_feedback` {status} on send
  (never the text).

### Account (2026-12-01, `/account`; /profile redirects here)
- Nav tab "Account". H1 "Account". Card 1: the Google name (semibold; hidden when Google gives none), the email
  (muted), "From your Google account." Nothing is editable here.
- Card 2 (`.account-card`, rows split by a `--border` hairline, `.account-row`: title + muted line left, small
  ghost button right):
  - "Notify me when my videos are ready" (`NotifySetting`): "On for this browser." / "Blocked. Turn notifications on
    in your browser settings." / "Off." + "Turn on" (asks the browser). Hidden when the browser has no notifications.
  - "Feedback" / "Tell us what to make better." + "Give feedback" → the feature-request sheet in app mode (title
    "Give feedback", "What would make Sendsei better for you?", body prefixed "[app] "). No new event name.
- Under the cards: small ghost "Sign out", centered. Goes to "/".

### Recovery (2026-12-01, `/recovery`, contract v1.38)
- Nav tab "Recovery". Reads `injuries` and `recovery_plans` directly; every write is an API call (`lib/api.ts`).
  Pure logic (labels, draft, stepper state, checks) in `lib/recovery.ts`, node-tested. No analytics events; the
  user's words never leave the API calls.
- Empty (no injuries): H1 "Recovery", muted "Tell us what hurts. Sendsei writes a recovery plan, phase by phase.",
  a card with the label "Tell us about your injury" (17/22 semibold), a 6-row textarea (`.rec-text`, 168 px min,
  example placeholder), the hint "Where does it hurt, which moves hurt, and how did it happen?" (a counter shows
  near 1,000), and "Continue" (POST /injuries/extract; "Reading…"). With injuries, "Add another injury" opens the
  same step with a "Cancel".
- Confirm ("Is this right?"; "Edit injury" from ⋯ Edit): the red-flag banner first when extract says so; "We could
  not read the details. Pick them below." when source is "none". Card: "Your words" (italic) + "Change what I
  wrote"; chip rows (`.rec-chips`, 44 px chips, single choice, `aria-pressed`): Where (12 areas), Side (Left / Right /
  Both; tap again to clear), How bad (Mild / Moderate / Severe / Not sure), Now or before (Hurts now / Healed);
  "What hurts" (≤ 200) and "Name" (≤ 40, prefilled from the title or the area). Wide "Make my recovery plan" (POST
  /injuries, then POST /injuries/{id}/recovery-plan) or "Save changes" (PATCH with only the changed fields), and a
  wide ghost "Cancel". Missing picks: "Pick where it hurts, how bad it is…".
- Writing: the climbing sensei (`ss-job`), "Writing your recovery plan…" (18/24 semibold), muted "This takes up to
  30 seconds.". Then the new card scrolls into view and its title takes focus. If the plan fails, the card says
  "The plan was not made: …" with "Make a new plan".
- Injury card (`.rec-card`, newest first): only a plain short heading (20/26 semibold, the injury's name, e.g.
  "Wrist"), then its plan. No story, no ⋯ menu, no edit or delete. The disclaimer shows once, under a hairline, after
  the last card (muted small, word for word).
- Red flag (`red_flag = true`): only a `.banner.error` "See a doctor or physiotherapist before you train this." +
  "Some of what you described needs a professional to look at it first.", and the disclaimer.
- Stepper (`.rec-steps`): one step per phase plus "Done · Full climbing". Each step is a button: a 24 px dot (number,
  or a check) + name (13/17 semibold) + weeks (12/16). Done: `--success` filled dot with a white check. Current: 2 px
  `--accent` border, accent dot. Future: plain (`--border`, muted). Phones: a horizontal scroller (128 px steps,
  snap), the current step scrolled in with half of the one before showing. From 768 px all five fit (96 px, dot
  above the text).
- Phase view: no heading line (the stepper above already says the phase and weeks). "Daily recovery exercises" and "Checks" are two plain sections on the phase card (one label style
  `--type-label`, body rows `--type-body`, 16 px between; no inner panels or coloured left edges); the old `do` list is never shown (old plans still carry it); stacked
  on phones, two columns from
  1024 px (the Recovery column widens to 920 px there; Describe and Confirm stay 640). "Checks to move on":
  checkboxes, 44 px rows, saved at once (PATCH `checks_done`, optimistic, put back on error). "Move to next phase"
  is disabled until every check is ticked (hint "Tick every check to move on." / "All checks ticked. You can move
  on."); ghost "Go back a phase" from phase 2. `409 changed_meanwhile` reloads the rows.
- Pick-phase note (`.rec-pick-note`, muted small): "Pick the phase that matches how your injury feels now. Your training plan
  adjusts to it, so it is only accurate if the phase is right." sits directly under the H1 and above the body-part pills (not
  inside the card). Shown only when the selected injury has a plan that is not red-flag or Done. The card keeps a screen-reader-only
  "Phase N of M" live line. Selecting or moving a phase never scrolls the page (no scrollIntoView on a phase tap; the page keeps its position).
- Tapping a step that is not the current one moves the injury there (v1.51, PATCH `phase_index`, any phase or Done; one tap,
  no confirm; forward jumps tick the skipped checks, backward keep them). The step is disabled while it saves. A toast
  (`.toast`) says "Moved to phase X of Y" with Undo (back to the previous phase, 8 s). The current step does nothing; a red
  flag shows no stepper. A failed move puts the card back and shows the error under the card. (The read-only phase view
  now only appears from a remembered selection.) Done view: "You finished every phase. Keep the prevention work going so it
  stays healthy." + the last phase's Daily recovery exercises + "Go back a phase".


## Recovery: keep what the user wrote
- Describe text, a running "Reading…" and the "Is this right?" draft (new or editing one injury) live in
  `src/lib/recoveryDraft.ts`, outside the page, per user, mirrored to sessionStorage. A bottom-nav switch or a reload
  keeps them. Leaving during "Reading…" keeps the extract running; on return: Confirm with the draft, or Describe with
  the text and the error. A reload during Reading returns to Describe with the words (the request is gone).
- Cleared when the injury is saved, on Cancel and on sign out. Plans, injury lists and red-flag results are never saved
  (only the one red-flag yes/no the Confirm banner needs).

- Several injuries (contract v1.43, `/injuries/extract` returns `injuries[]`; the old single shape reads as a list of one):
  when the read is `llm`, every injury is complete (area, severity, status, name) and there is no red flag, Continue
  saves them and writes their plans with no Confirm screen ("Reading…", then the sensei "Writing your recovery plan…",
  then the injury list). Otherwise Confirm shows "Your words" once and one card per injury (labelled "Injury 1 of N",
  with Remove when N > 1); one "Make my recovery plans" saves all. A failed save returns to Confirm with the injuries
  not yet saved and the error; ones already saved are never sent again. "We could not read the details" shows only when
  the list is empty or the source is `none`.
- Recovery polish: Describe's hint ("Where does it hurt…") sits above the text field. One label for the whole wait,
  "Writing your recovery plan…" (Describe button, Confirm button, sensei screen). Injuries are saved together and their
  plans written together. The disclaimer shows once, after the last injury. Checks never disable: ticks apply at once and
  go out in order (coalesced to the latest, `src/lib/planSync.ts`); "Move to next phase" is chained after them; on a
  failure the card goes back to the last state the server confirmed. Only a phase move waits (its buttons and the
  checks are disabled for that moment).

## Recovery plan page (renamed from Recovery; nav label, title and tab say "Recovery plan")
- Top section (always open): "Edit injuries" with the hint above a textarea holding the words the user last wrote (the
  newest injury's text; typed text and nav/reload survive in `recoveryDraft`). One button, "Update my plan", disabled
  while the words are unchanged ("Change your words to get an updated plan. Progress on checks starts again.").
  First visit: "Tell us about your injury" + "Continue" (same field). Saving reads the words and takes the same path
  as before: complete and no red flag → saved and planned at once, else the Confirm screen; "Writing your recovery
  plan…" for the wait.
- A resave replaces: after every new injury is saved, the old injuries (and their plans) are deleted through the API
  (`DELETE /injuries/{id}`), then the new plans are written. A failed save leaves the old plans as they were. Progress
  on checks is lost on a resave.
- Confirm is only the fallback after reading (red flag or a missing detail): "Your words", one card per injury,
  "Make my recovery plan(s)"; Cancel and "Change what I wrote" return to the text field with the words. Saved
  injuries cannot be edited anywhere else.

## Recovery plan: tabs and a closed "Edit injuries" (2026-12-02)
- Under the H1: a small ghost button "Edit injuries" (the field is closed by default). Tapping it opens the card with
  the user's words, "Update my plan" and a ghost "Cancel" (closes it, drops typed text). It also stays open while text
  is being typed or saved, and after a nav switch with unsent text. First visit (no injuries): the field is shown
  directly. The old hint lines under the button are gone.
- With two or more injuries: a row of tabs (`.rec-tabs`, pill chips, scrolls sideways; the selected one is `--primary`),
  one per injury name ("Hamstring", "Right ankle", "Wrist"); only that injury's plan is shown. Arrow keys move between
  tabs. One injury: no tabs.
- Remembered per user in localStorage (`src/lib/recoveryView.ts`, ids and numbers only): the selected tab, and per
  injury the phase being viewed in the stepper (not the progress). It survives a reload, closing the app and a nav
  switch. A tab or phase that no longer exists (after a resave) falls back to the first tab / the current phase.
- "Why this plan fits you" copy: the grade line says the sessions the plan really has ("This week has 1 training
  day.") when they differ from the days a week; the attempts line is one sentence ("Most coaching tips from your last 30
  days of attempts were about feet (6) and reach (4).", never the word "cues"); injuries use their title or "left
  wrist", never "other"; left-out exercises show their plain name (before any colon), at most three, then "and N more".

## Training plan: CTAs, split, scroll cue (2026-12-02)
- "Your week" is now "Your split".
- "Why this plan fits you": a small ghost "Edit climbing profile" button under Your strength (opens the profile sheet) and
  a ghost "Edit injuries" link under Your injuries (goes to `/recovery?edit=1`, where the "Edit injuries" field starts
  open).
- Climbing profile form: no "optional" labels anywhere (the whole form is optional). One muted line on top: "Fill in what
  you know. Each part makes the plan more personal." The setup page's intro no longer says "the rest is optional".
- Scroll cue: while more of the form is below, a 28 px fade (`--surface` in the sheet, `--bg` on the page) sits just above
  the sticky Save bar (`.profile-savebar.has-more`); it fades out at the bottom. The next card peeks under the fade. No
  "scroll" text.

## Training plan session tabs (segmented bar)
- Up to 4 sessions: `.seg-tabs-list`, one joined bar (surface, 1 px `--border` ring, pill) across the card, equal-width tabs
  (`.seg-tab`, `--type-label`, selected = `--primary` fill), no scroll. Labels are the short session name only ("Footwork",
  "Strength", "Reach"; no number, no times a week), one line, ellipsis when too long. role tablist / tab, arrow keys.
- More than 4 sessions: the old scrolling `.chip` pills ("1 · Name · 2×/wk") with a fade (`.pill-tabs-wrap::after`) on the right edge.
- Recovery step pills are not changed.

## Design batch: one pill, tabs per session, first-visit states (2026-12-02)
- One pill for chips and tabs: `.chip` (min 44 px, 16 px side padding, 14/20, `--border` inset ring; selected = filled
  `--primary`, also `aria-selected="true"`). Tab rows are `.pill-tabs` (role tablist, wraps, arrow keys). `.rec-tab` is gone.
- Climbing profile: subhead "We'll use this to personalize your training plan." Order: Body, Climbing, Strength. Body has
  a "cm, kg" / "ft, lb" pill toggle (remembered per user in localStorage `ss-units:<uid>`; the DB stays metric).
  Grade label "Hardest grade you can currently send in 1 session". Strength labels "1 rep max hang (20mm edge, 7 seconds)"
  and "1 rep max pull-up" (label text only). Edit sheet button "Save and update plan"; first visit "Save and make my plan".
- Training plan: "Your split" stays as a summary; below it one pill tab per session ("Day N", remembered per user in
  `ss-plan-tab:<uid>`). The top "Edit climbing profile" button is removed (the CTA lives in "Why this plan fits you").
- Recovery plan: each tab shows its phase ("Wrist · 1/4", "Wrist · Done"; just the name with no plan or on a red flag).
  "Move to next phase" is pinned above the bottom nav (nav height + safe area) once every check is ticked.  The phase view shows no avoid list.
- First-visit empty states, short and friendly, one CTA, no safety note: Training plan ("Your training plan starts here",
  CTA "Fill in your climbing profile"); Recovery plan ("Hurt something? Tell us what and how it happened…", the text
  field); Video analysis keeps "No climbs yet" with its add-videos CTA.

### Follow-up (2026-12-02): flat profile form, reordered "Why this plan fits you"
- Climbing profile: no section headings or cards per section. One card of fields in order: Weight (with the "cm, kg" / "ft, lb"
  pill toggle beside it), Sex, grade, days a week, strength tests. This replaces the earlier Body/Climbing/Strength order.
- Why this plan fits you, in order: Your recent attempts; Your climbing profile (grade and days text, strength text and
  badges, "Edit climbing profile"); Your injuries ("Edit injuries"); then "Last updated <date> at <time>" in local time.
- The "Updated … · N days a week" line under the Training plan title is removed.

### Recovery: move freely between phases (2026-12-03)
- "Move to next phase" is always enabled (not on a red flag). The checks are optional tick boxes under the legend
  "Checks"; the hint says ticking is optional. The pinned bar holds "Move to next phase" (primary) and, from phase 2,
  a ghost "Go back a phase". On the last phase, next marks the injury done; from done, "Go back a phase" returns to the
  last phase. This replaces the "Tick every check to move on" rule above (the backend accepts next without all checks).

### Next phase ticks the checks; "Add attempts" (2026-12-03)
- "Move to next phase": the server ticks every check of the phase being left (contract v1.41) and returns `checks_done`;
  the page takes the returned row, shows the new current phase (not a picked past phase); the page does not scroll. Back
  leaves the ticks as they are.
- Why this plan fits you, "Your recent attempts": a small ghost "Add attempts" link to /groups/new (the add-videos flow),
  shown with or without recent attempts.

## Training plan pills, Recovery phase buttons and Edit injuries sheet (2026-12-03)
- Training plan: "Your split" is gone (and the rest-day count). Under the "Personalized…" line, one pill per kind of
  session (`sessionGroups` in `lib/plan.ts`): Project, Kilter (board climbing), 4x4s, Drills ("Climbing + … drills"),
  Strength. The same session on two days is one pill; two different drill sessions are named by focus ("Footwork", "Reach");
  other clashes are numbered ("Strength 1", "Strength 2"). The selected pill's card shows the title, length, then "Once a week" / "2× a week" (14/20 semibold,
  `--accent`), then the blocks. The selected pill is remembered per user.
- Recovery: "Last phase" (ghost, from phase 2) and "Next phase" (primary) sit side by side in equal columns; one
  button alone takes the full width. The Done view's back button also says "Last phase".
- Recovery: the injury pills show from one injury up, and their last pill is an outlined "Edit injuries" (not a tab).
  It opens a bottom sheet titled "Edit injuries" with the words field ("Your injuries, in your words"), "Update my
  plan" and "Cancel". `/recovery?edit=1` opens the sheet. First visit (no injuries): the field stays inline. The old
  small ghost "Edit injuries" button under the H1 is gone.

- Training plan rows: name + sets/rest + "How to ›" only. The per-exercise note ("Problems 2-3 grades below your max") shows at the top of the How to sheet (`.drill-for-you`); rows with no How to keep the note under the sets line.
- Training plan tab order: hard climbing (Project, 4x4s, Board…), then drills, then strength; first day within a group. Derived from `kind` + title, so stored plans work. The first tab is selected by default; the fallback pill numbers follow this order.
- Training plan "See my plan without injuries": a plain switch (`.switch`, role=switch, off by default, not remembered) in the "Your injuries" item of "Why this plan fits you", in the same row as "Edit injuries" (`.plan-why-actions`, wraps under it when the row is full, as at 375 px). Shown only when the plan has `without_injuries.sessions`. On: those sessions go through the same tabs and rows, the exclusion bullets are hidden, and one muted line under the row says it is the plan once healed.
  Flipping the switch scrolls the session tabs to the top of the view (below the sticky header; smooth, or a jump with reduced motion). Focus stays on the switch.

## Training plan: the 8-week block (2026-12-17, contract v1.56; reworked the same day)
- A plan with `plan.weeks` shows the block; an older plan (no `weeks`) renders as before (session tabs, one week). Logic is in `lib/block.ts` (tested); views in `components/PlanBlock.tsx`.
- ONE block card (`.block-card`): title "Week 3 of 9 · Train" (`--type-title`), "Back to this week" link when another week is shown, the "Lighter week: same days, fewer sets" line on deload weeks (and old retest weeks), or "Breakthrough week: fewer sessions, full effort on your attempts" on the breakthrough week (`weekNote`), then a stacked bar chart, a legend and a caption. One column per week (`.block-col`, one equal column per week (9 since v1.63; the count is `weeks.length`, set inline; min 44 px, so a phone scrolls), 4 px gap, a button, `aria-pressed`; tap = show that week; this replaces the old 8-cell bar). Top to bottom in a column: the phase (Train / Deload / Breakthrough from `week_type`; plans from before v1.63 keep Base / Build / Deload / Retest; 11 semibold muted), the load change vs the previous week as a pill (`.block-delta`: green = `--success` on a 16% tint when it is +10% or less or a drop; pink = `--hold-pink` 35% tint with `--text` above +10%; "–" for week 1), the bar (120 px slot; height = the week's planned load against the tallest week; segments stacked bottom-up: Finger strength `--primary`, Pulling strength `--accent`, Power `--ice-500`, Power endurance `--cog`, Technique + core `--border`; NO aerobic), "W3" and the week's Monday date ("Dec 14", from `block.started_on`). The current week has a 2 px `--primary` outline; the shown week has a `--surface-2` fill. Legend: five dots (`.lg-dot`) + names, 12/16. Caption (muted small): "Bar height is each week's planned training load. The percent is the change from the week before."
- Load numbers (contract v1.57): each week's `load.by_area` (effort-minutes: finger, pulling, power, power_endurance, technique; planned, not from logs) gives the bar segments and `load.total` its height; the percent pill is the backend's `load_change_pct` (rounded; null in week 1). Nothing is derived in the web. A stored v1.56 plan has a plain number in `load` and no `load_change_pct`: one neutral bar (`--border`) and the percent is computed from the totals.
- Week view: one card per training day (`.day-card`): weekday (13 semibold `--accent`, "· Today"), title and length (no Big / Medium / Light badges: removed 2026-12-17; the backend keeps `size` for its rules), then ALL its exercises, always open (no expand). Rest days are one muted line, "Rest: Tue, Thu". There is no "no plan" session: a stored plan that still has the old `open` kind (before v1.58) renders as a normal light card titled "Easy climbing" with the line "Easy climbing: flash new problems below your max"; new plans have a prescribed light session with real exercises. Current week = 1 + floor((today - `block.started_on`) / 7); after the last week a card "Your 9-week block is done" (length = `block.cycle_weeks`, else `weeks`, else 8) with "Start the next block" (POST /plans).
- No Done / Skipped / "How did it feel?" and no training-load-from-logs chart (removed 2026-12-17; the `session_logs` table and `GET /plans/load` stay unused by the web).
- Retest card (week 8 when `week.retest` is set): "Retest your strength" with "Enter your new numbers" → `/account?retest=<first test key>` (Profile opens with About you collapsed and that test's strength area open). After the profile holds a newer `tested_at` than the baseline: "Estimated grade V4 → V5" and one row per retest test, "before → after". Before = `plan.baseline` of the FIRST plan of the block (read by `block.started_on`), so a rebuild does not erase it; after = the profile's strength tests; grade after = POST /strength/score.
- `train_days` picker: see "Days you can train" under the profile page.

## Recovery plan page: Edit injuries, Daily recovery exercises, feedback (2026-12-17)
- "Edit injuries" is a small ghost button (`.rec-edit-btn`) on the title row, right of the "Recovery plan" h1 (wraps under it when narrow), in every state with injuries (no plan yet, a plan, all phases done). It is no longer the last pill. With no injuries the inline field is the editor, so there is no button.
- The phase section "Recovery exercises" is now "Daily recovery exercises" (phase view and the done view).
- Last on the page: a "Give feedback" ghost button (`.plan-feedback`, same as the Training plan) opening `FeatureRequestSheet kind="recovery"` (title "Give feedback", "What would make your recovery plan better?"; the body is stored with the prefix "[recovery] ").

## Training plan: "Your injuries" copy (2026-12-17)
- The item in "Why this plan fits you" is always shown. With one or more CURRENT injuries (past-only counts as none): "The plan avoids some exercises and lowers the intensity so your wrist and finger can heal. Once you fully recover, you can truly try hard and push your limits." (parts: the current injuries' names, lower case, de-duplicated, "a, b and c"; "injuries" when none has a name), with the exclusion bullets under it. With none: "The first rule of climbing progress is to not get injured. A rest day sets you back one day. An injury can set you back months." Never "see a physio".

## Profile: which section opens first (2026-12-17)
- On the first load of `/account` (once the row is read) the FIRST section, top to bottom, with an empty field opens; if all are filled none opens. About you: grade, training days (the weekday picker; the max days when the picker is off), height, weight or sex missing. Equipment does not count (empty is a valid answer). Then each Strength area in page order: any of its tests blank. One section open at a time; decided only on first load, never re-collapsed while the user edits. `/account?retest=<key>` still wins and opens that area (`firstEmptySection` in `lib/profile.ts`, tested).

## Design fixes batch (2026-12-17): touch targets, contrast, cues

**Rules for every page**
- Every tap target is at least 44 × 44 px (`--btn-sm` and `--btn-md` are both 44). A smaller visual may sit inside a 44 px hit area (the "?" circle is 28 px drawn with `::before` inside a 44 px button). Checkbox rows count by their label.
- Text is at least 12 px. The scale is 12 / 14 / 16 (no 11, 13 or 15).
- Accent text is `--accent` `#086A8C` (5.3:1 on cards, 5.8:1 on the page). Success text on tints uses `--success-strong`.
- Cards have a 1 px `--border` edge (`.card`; 2026-12-21: was `--card-edge`, which read as a heavy outline; `--card-edge` stays for the two home preview frames). Controls (inputs, pills, steppers, selects) use `--edge` (about 3:1). `--border` is also the hairline between rows.
- A row that scrolls sideways (`.scroll-fade`, hook `useScrollFade`) snaps, centres the active item on load and fades the edge that has more. The Plan chart, the Recovery injury pills and the Recovery phase stepper use it.
- Button verbs: "Back", "Done, next phase", "Edit …", "Add …", "Give feedback", "Sign out".

**Plan (`/plan`)**
- Four actions sit in one row near the top (`.plan-actions`): Add attempts, Edit climbing profile, Edit injuries, and the "See my plan without injuries" switch (own line). "Why this plan fits you" stays below as text, with no buttons except "Edit what you can use".
- Today's session is the first card (accent edge, always open). Other days are one-line rows (`.day-toggle`) that open on tap.
- The block chart has 44 px columns (it scrolls on a phone and centres the selected week), `W1`..`W8` labels, no date row. The title says "Starts <date>". The % pill text is at least 4.5:1.

**Recovery (`/recovery`)**
- "Edit injuries" is the last pill in the pill row again (44 px, opens its sheet). The title row shows "Injury 2 of 3" when there are several. Above the stepper: "Phase 3 of 4".
- Buttons: "Back" and "Done, next phase" (disabled until every check is ticked). A finished injury shows "Recovered" and no buttons (tap a step to go back).

**Profile (`/account`)**
- Inputs, selects, "?", steppers, weekday chips, the slider and the "Assisted" chip are 44 px. "Assisted" is a toggle chip (`aria-pressed`), not a checkbox.
- Save state: no line at the top. The header of the section last touched shows "Saving…" then "✓ Saved" (`.save-mark`). A failed save shows an error toast with Retry. A value pulled to its range shows a short toast ("Height: set to 7 ft 7 in max."; `clampNote`).

## Profile as full pages, Plan "Why" collapsed, Remove injury (2026-12-17, batch 2)

- **Profile index (`/account`)**: hero grade, then one card of 56 px rows (`.profile-row`): About you, then the four Strength areas. Each row has a short summary (About: grade, days, height, weight; area: grade, "Entered" or "Not tested") and a chevron. A row with an empty field gets a "Missing info" tag (`emptySections`; equipment never counts). Nothing opens by itself and nothing is sorted. Below: the Recovery link, then Notify, Give feedback and Sign out.
- **Section pages** (hash routes `#/account/about` and `#/account/strength`; the per-area pages were removed 2026-12-21): a header with a 44 px back arrow, the title and the "Saved" mark; then the fields. The arrow goes back in history (so a page opened from Plan returns to Plan); opened cold, it goes to the index. Saving, the error toast with Retry and the clamp toast work as before. The plan still rebuilds once, when the user leaves `/account/*`.
- Plan links: "Edit climbing profile" and "Edit what you can use" go to `/account/about`; the retest card and "Add strength data" go to `/account/strength` (Edit strength data).
- **Keyboard**: a focused field scrolls to the middle after 300 ms and again when the visual viewport resizes; the section page gets 50vh of padding while a field has focus.
- **Plan**: "Why this plan fits you" is collapsed by default: a 56 px+ header with a chevron and a one-line summary ("Built from your …"). Tap opens it in place. The four actions stay in the top row.
- **Recovery, last phase**: the buttons are "Back" and "Mark healed" (side by side, 44 px). "Mark healed" asks in a dialog ("Mark [wrist] as healed? Your plan will add back the exercises it left out."), then moves the plan to Done (`PATCH /recovery-plans/:id` with `phase_index = phases`), which sets the injury to past (healed) on the server and rebuilds the training plan. Nothing is deleted.
- **Injury tabs**: no "1/4" fraction. Each tab is the name over a 6 px healing bar: width = (finished phases + ticked share of this phase) / phases (`healProgress`); healed = 100% and `--success`; colour = the phase now (`--heal-0..3`, spread over the phases; `healStep`). The track uses the card colour so the fill keeps 3:1 on a selected tab too. The tab's `aria-label` is "Right ankle, 75% healed, phase 3 of 4". Tab height stays 44 px. Not added to the phase card header (it repeats the stepper there).

### Small removals (2026-12-17)
- Recovery: no "Moved to …" toast on phase moves (the "Phase N of M" line is a polite live region); no "Injury 2 of 3" subhead. Failed phase changes still show their error.
- Profile index: no "Injuries are in Recovery plan" link (injuries are reached from Plan and Recovery).

## Strength tests for climbers who cannot hang 20 mm yet (2026-12-17, contract v1.60)
- **Max hang** (Profile → Finger strength): the label is "Max hang, 7 s". Above the weight field, a row of four 44 px chips picks the edge: 35 / 30 / 25 / 20 mm (`role=radiogroup`, one row, default 20). **Campus** has a rung row: 20 / 30 mm. Both are behind `EDGE_ON` (flags.ts, false until MAIN says the DB migration is live); off = the chips are hidden and `finger_edge_mm` / `campus_rung_mm` are never sent. They are sent only when not 20 and only with their test.
- **Assisted weight**: the "Assisted" chip is gone. Both weighted tests (pull-up 1RM and max hang) take a minus: a 44 px "+ / −" sign toggle sits under the − / + stepper (a number pad has no minus key). The box shows the sign ("−10 kg"). Floor = max(−50, −body weight) (`loadFloor`); a value below it is clamped with the usual "set to … min" toast. Works without `EDGE_ON`.
- **Edge shown with the result**: the strength chip ("V4 finger strength (30 mm edge)"; campus "(30 mm rungs)" when not 20), the retest card ("−10 kg · 30 mm edge"), and the goal line. The goal uses the backend's `next_test` when it is set: "Next: −5 kg on a 30 mm edge" or "Next: body weight only on a 25 mm edge"; else the old "Hit +X" line.
- Scores are on the 20 mm scale (BE's assumption, not fitted data); the app only shows what `/strength/score` returns.

### Weighted fields: one box, type a minus (2026-12-17)
- The − / + stepper buttons and the "+ / −" sign toggle are gone. A weighted test (max hang, weighted pull-up) is ONE full-width 44 px box with the unit (kg / lb) inside, then the "% of body weight" line and the "Next: …" goal line.
- A minus means assistance and is typed ("-20"; U+2212 is read as a minus too). The box is `type="number" step="any"` with NO `inputmode`: iOS then shows the numbers-and-punctuation keyboard, which has a minus (the numeric and decimal pads do not). A lone "-" is not a value yet: nothing is saved or clamped mid-edit (`validity.badInput`); blur clamps to max(−50 kg, −body weight) with the usual toast. Fields that can never be negative keep a numeric pad.

### No flash of a wrong value on Profile (2026-12-18)
- Cause: the page drew the hero and area rows before `/strength/score` answered, so they showed the "no grade" placeholder ("Test an area below…", rows "Entered") for a moment. The score request also started only after the profile row had loaded (two requests in a row).
- Fix: (1) the request starts with the page, in parallel with the profile row; (2) the last answer is kept per user in localStorage (`scoreCache.ts`, try/catch) and drawn at once, then replaced by the fresh one; it is cleared on sign-out; (3) with nothing cached, the hero and the area rows show a skeleton (`.skeleton`, same size as the value, no text, `aria-busy`) until the answer or a failure arrives. A failed answer (no profile yet, offline) falls back to the placeholder text.
- Plan and Recovery already show a spinner until their data is there, so they have no placeholder to flash.

### Plan: real dates on sessions (2026-12-18)
- Each session header shows the date first: "Dec 14, Monday"; today: "Today, Dec 18, Thursday" (`dayLabel`). The date comes from `block.started_on` + the week + the weekday (`sessionDate`: the week starts 7 × (week − 1) days after the start, the session is the first matching weekday on or after it) until the backend sends a date per session. The selected week's sessions use that week's dates.
- Today's session is the first card and is open on load; the other days are rows. The block chart opens with the CURRENT week selected and centred (`useScrollFade`), not week 1; tapping another week selects it without re-centring.

### Plan: block start date, per-session dates, rest-day row (2026-12-18, contract v1.61)
- Under the intro line: "Started Dec 14" (or "Starts Dec 23" when ahead) with a 44 px "Edit". It shows the exact day the user picked (`block.picked_on`), else the block's Monday. Edit opens a card with a native `<input type="date">` (44 px, min = today − 63 days, max = today + 28 days, `startBounds`), a note, and Cancel / Save (44 px). Save calls `PATCH /plan/block`, then reloads the plan and selects the current week. A failure shows an error toast (role alert; "Pick a start date between 9 weeks ago and 4 weeks from now." etc.). Never saved from checks.
- Session labels use the backend's `session.date` (v1.61); older plans compute it from `started_on`.
- Today has a session: it is the first card, open. Today is a rest day: a one-line "Today, Dec 18, Friday · Rest day" row first, then the NEXT upcoming session open, the later ones as rows, and the days already past last as rows (`orderDays`). Other weeks: day order, all rows.
- Week 1, days before `picked_on`: the card keeps its text but the date and title use the muted colour (`.is-before`).

### Recovery: bullets, optimistic phase moves, health-bar colours (2026-12-18)
- **Checks are bullets**: the phase's checks are a plain list under "Before moving to next phase" (same `List` as "Daily recovery exercises"). No ticking, no stored tick state used in the UI, and "Next phase" is never disabled by checks (the backend `checks_done` is left alone).
- **Buttons**: "Next phase" (was "Done, next phase") and "Back"; the last phase keeps "Back" + "Mark healed" (behind its confirm).
- **Optimistic moves**: Next, Back, a stepper tap and "Mark healed" switch the stepper, the card, the "Phase N of M" line and the healing bar at once; the save runs in the background in order (`planSync`). Two quick taps queue and the last one wins; only the row after the last queued move is applied. A failure rolls the page back to the last phase the server confirmed and shows an error toast with Retry and Dismiss. The rows are re-read after a save (the injury may flip between current and past).
- **Healing bar**: progress = finished phases / phases (no ticks); healed = 100%. Colours run red → orange → amber → green: `--heal-3` is now a yellower green (`#5A8F00` light, `#9CCC65` dark, 3.4:1+ on the card), distinct from the full `--success` green used for healed.

### Beta badge (2026-12-18)
- Video analysis: a small "Beta" pill (accent text and 1 px accent ring on the card colour, 12 px/600) sits next to the title. It is a button with a 44 × 44 px tap area and `aria-label="About the beta"` (`BetaBadge`).
- Tap opens an in-page modal (native `<dialog>`, `modal` style): title "Beta", the text "Our AI coach is still in training and might miss a few things. Don't worry, a real coach will watch your climb and send notes within 24 hours.", and one 44 px "Got it" button. "Got it", Escape and a tap on the backdrop close it. Focus moves to "Got it" on open and back to the badge on close.

### Training days in few words (2026-12-18)
- The About you row summary and any other day list use `daysLabel`: all seven → "Every day", Mon–Fri exactly → "Weekdays", Sat + Sun exactly → "Weekends", otherwise the short list ("Mon Wed Fri"). The Plan page shows no training-day list (only the rest days), so only the Profile summary changed.

## Progressive onboarding (2026-12-18)
- **Flow** (`lib/unlock.ts`, pure and tested): a new user sees ONLY Profile in the nav (the other tabs are hidden, not greyed) and every other app route sends them to Profile. About you complete (grade, training days, height, weight, sex; equipment does not count) opens Recovery. Showing the Recovery page opens Plan. Showing the Plan page opens Video analysis. An unlock is never taken back. An existing user (any training plan, climb or injury, checked once per user and kept) has everything open and sees no animation, dot or nudge. **Server-backed (BE v1.62)**: `GET /onboarding` on load, when the tab shows again and after a profile save; `POST /onboarding/seen {page}` when Recovery or Plan is shown (Video analysis has no server mark). The first read of a visit is silent (existing users and unlocks from another device get no poof); an unlock that arrives later in the visit plays once. 409 or a network error on the mark is ignored. If `GET /onboarding` fails, the old local rules apply so nobody is locked out. If that check fails too, the state is unknown and everything stays open (fail open, no animation).
- **Where**: `UnlockProvider` (state: opened, viewed, animation played; re-read when the tab becomes visible; existing-user count check only as the offline fallback), `RequireUnlocked` (route gate inside `RequireInvite`; waits until the state is known so nobody with data is bounced; showing the page marks it viewed), `BottomNav` (filters tabs).
- **Unlock moment**: the new nav slot plays a "ninja poof" once per unlock (remembered per user in localStorage): 7 smoke puffs burst out and fade around the slot and the icon pops in, ~700 ms, CSS only. `prefers-reduced-motion`: a 300 ms fade, no puffs. A small accent dot (`.nav-dot`) marks an open tab until its page has been viewed.
- **Nudges** (`NextNudge`, a 44 px outlined row): Profile → "Next: check your recovery plan" (until Recovery has been viewed); Recovery → "Next: see your training plan"; Plan → "Next: add your first climb".

## Training plan: the 9-week cycle (2026-12-18, contract v1.63)

- Every block is a 9-week cycle: `block.weeks` = `block.cycle_weeks` = 9. Each week has `week_type` ("train" | "deload" | "breakthrough"), `week_index` (1-9) and `cycle_weeks`. The backend orders them (train 1-3, deload 4, train 5-7, deload 8 with the retest, breakthrough 9). The web NEVER hard-codes these positions: the label, the lighter note and the retest card all read the week's own fields (`phaseName`, `weekNote`, `week.retest`).
- Labels: Train / Deload / Breakthrough (`phaseName`). Breakthrough has fewer sessions (at most 3 climbs, strength days are rest), not fewer sets, so it gets its own note instead of "Lighter week".
- Old plans stay as they were: no `cycle_weeks` and `weeks` 8 means an 8-week block with the old Base / Build / Deload / Retest names (`blockLength`, `phaseName` fallback). `BLOCK_WEEKS` = 9 is only the default for new data.
- The block ends 63 days after it starts; the start picker accepts today − 63 days .. today + 28 days (`startBounds`).
- Not yet seen against the live backend (v1.63 was not deployed when this was built): checked with unit tests only.

v1.64 (same day): the backend adds the same fields under new names. `kind` (= `week_type`) and `week_in_cycle` (= `week_index`) on each week; `cycle_length` (= `cycle_weeks`) and `cycle_number` on the block. The web reads the new name first and falls back to the v1.63 name, then to `phase` / 8 weeks (`weekKind`, `blockLength`). `cycle_number` is typed but not shown. After week 9 the backend starts the next cycle on rebuild, so a "block is done" card only appears for a stale plan.

## Homepage rewrite (2026-12-18, signed-out)
- Three blocks: hero (one demo video, short headline, "Get the app"), a 3-card carousel, a final "Get the app".
- Carousel (`HomeCarousel`): CSS scroll-snap, one card plus a peek of the next, dots and arrows (44 px), arrow keys/Home/End on the track, no autoplay, smooth scroll off under `prefers-reduced-motion`. Pure index maths in `src/lib/carousel.ts`.
- Cards show a `PhoneFrame` preview with fixed demo data from `src/lib/homeDemo.ts`. The plan card uses the real `BlockChart`; strength and recovery are small components that reuse the real `.profile-*` and `.rec-*` classes. Previews are `inert` and `aria-hidden`. They never show the safety note or principle names.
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
  purple) with a legend; the % above each bar is the week's load against the highest earlier week (`loadVsPeak`).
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

- Order on Plan: week chart, then ONE line "Start date [field]" (`.plan-started`, row, label no-wrap, field fills the rest), then the week's days. The old stacked start date block above the chart is gone.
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
- **Rank up line.** "You're now mogging {pct}% of climbers." replaces "Pulling strength is now V7" ONLY when the area score carries a numeric `percentile` from 0 to 100 (`rankLine`, `validPct` in `lib/rankUp`; shown as a whole number); otherwise the grade line stays. No percentage is ever invented or hardcoded. The area name stays above the ring and the grade inside it.

## Recovery scroll region and ring progress (2026-12-21)

- **Recovery: the exercises and checks card is its own scroll area.** The frozen glass block (injury pills, phase cards, Back / Mark healed / Next phase) stays at the top. Under it the card (`.rec-scroll`, focusable, `role="region"`, "Recovery exercises and checks") has `max-height: max(200px, 100dvh - top inset - block height (--rec-sticky-h, measured with the ResizeObserver) - gaps - nav)`, so short content is just content height and long content scrolls inside. The scrollbar never hides: `::-webkit-scrollbar` 6 px, thumb `--text-muted` at 50%, transparent track (Firefox: `scrollbar-width: thin`, `scrollbar-color`), `scrollbar-gutter: stable`. A faint bottom fade (`--surface-2`) shows while more is below (`data-more`). `overscroll-behavior: auto`: at the end of the list the scroll continues on the page (disclaimer, feedback, Edit/Clear injuries rows). A phase change scrolls the card back to the top (smooth; instant under reduced motion). Under 480 px tall the card is not a scroller.
- **Area ring = progress to the NEXT grade.** 0% at the floor of the current grade, 100% at the next grade, full at the top grade; the text inside is still the current grade. Source: `grade_estimate.areas[].progress` (0-1) when the backend sends it; else the mean over the area's tests with a value of `(value - grade_floor) / (next_target - grade_floor)` clamped 0-1 (campus: a step) in `lib/ringProgress.ts`. Minimum visible fill 4%.
- **Rank up!:** the ring sweeps from the old progress to full, the grade rolls, then the ring restarts at the new grade's progress (springs back over 450 ms; instant when skipped or under reduced motion).
- **Spacing in the Recovery card:** padding `--sp-4` (16 px) on all sides; the first heading has no top margin (16 px to the heading box, same as the sides); headings have `--sp-3` below; 24 px between "Daily recovery exercises" and "Before moving to next phase". The gap from the glass block to the card is `--sp-3`.

## Landing: phone screenshots carousel and "Get the app" (2026-12-21)

- **Carousel = screenshots of the app in a generic phone frame.** Slides (one per screen, sentence-case caption under the phone, no uppercase): Plan ("A plan built around you"), video analysis ("See what to fix in your climb"), Recovery, Strength data (rings), Rank up. `PhoneShot`: dark rounded body (38 px radius, 6 px bezel, `--edge` hairline), a dynamic-island pill, the image at `aspect-ratio: 390 / 844` (WebP 780x1688, `width`/`height` set, first slide eager, the rest `loading="lazy"`, descriptive `alt`). No brand marks. Mechanics unchanged (scroll-snap, arrows, dots, arrow keys, reduced motion) plus a soft 24 px edge fade. Mobile: one phone centred (`--phone-w: min(256px, 66vw)`), the neighbours peek at both edges; the first and last can sit in the middle. ≥768 px: 216 px phones, three in view, the centre one `scale(1.06)`, the others `0.86` at 70% opacity (spring, none under reduced motion). The hero demo video (`/demo` clip) is unchanged.
- **Screenshots are static assets in `public/landing/*.webp`** (≤ ~120 KB each, dark, 2x). They show INVENTED demo data from the dev fake backend, never a real account. **Regenerate:** run `npm run dev`, then `node scripts/landing-shots.mjs` (optionally a screen name: `plan`, `video`, `recovery`, `strength`, `rankup`). It drives headless Chrome at 390x844 @2x and converts with `cwebp` (`brew install webp`). The app screens come from `dev-shots.html` (DEV only, not in the production build): the real pages with a fake signed-in user and the fixtures in `src/dev/shotsData.ts` (a 9-week plan on week 5, two invented injuries, strength tests and ring progress). The video slide is the public demo clip page with its heading and scroll hint hidden. Re-run after a visible UI change to one of these screens.
- **Header "Get the app" is a SECONDARY button** (ghost: `--edge` outline, `--text`): the header has no filled button; "Log in" is a quiet text button (no outline, `--text`, 44 px target), so Get the app is the only outlined one. The one filled CTA is the "Log in" in the final section on desktop (phones and tablets in a browser tab: the install button there). Touch/browser tab: it opens the install sheet as before.
- **QR card grows out of the button** (desktop, fine pointer; both "Get the app" buttons). The card is always rendered and toggled with `data-open`: closed = `scale(0.6)`, opacity 0, `visibility: hidden`, `pointer-events: none`; open = `scale(1)`, opacity 1 (260 ms `--ease-spring`); closing reverses in 160 ms. CSS transitions retarget mid-way, so hover out/in is interruptible; no layout shift (absolute). `transform-origin` is the button's centre in the card's coordinates (`qrOrigin` in `lib/qrCard.ts`, set from layout offsets, which a scale does not change; updated by a ResizeObserver), so a right-aligned header button grows the card from near its top-right corner. The card keeps its solid white background and fixed QR colours (contrast; not glass). Open/close rules unchanged (hover, focus, blur, Esc). Reduced motion: fade only.

## Recovery phase length (2026-12-21)

- Phase cards show the LENGTH of the phase, not its week range: `phaseLength` (lib/recovery.ts) turns the backend's `weeks` text into `3 weeks` ("Weeks 4–6"), `1 week` ("Week 3", "Weeks 2–2"), `2+ weeks` ("Weeks 5–6+"), `10+ weeks` ("Weeks 10+"); length = end − start + 1. Text it cannot read is shown as sent. The accessible name carries it too ("Phase 2 of 5, Isometric, 3 weeks, current"). The compact card (up to 900 px tall) still hides the line. BE v1.80 adds `min_weeks` / `max_weeks` (whole weeks 1-12, new plans only): when both are valid the card shows `{min}-{max} weeks` (same number: `{n} weeks`, 1: `1 week`); stored plans without them keep the length computed from `weeks`.

## Video tap feedback, grade bars, plan note (2026-12-21)
- **Pause/play flash**: a tap on the video shows a 56 px round icon (pause, or play after the first play) for 600 ms, fading out. It is a floating layer, so it uses the video-control glass (`--vc-btn`). Reduced motion: no animation (it just disappears at 600 ms).
- **Grade bars** (Profile): every area on one scale V1..VX, X = the smallest `max_grade` among the areas (V10 when the backend sends none). Lowest grade first, areas with no grade last. A thin `--bg` tick marks each grade. A caption above ("Grade by area, V1 to VX") names the bars; the ring in each strength section says "To next grade". The bar is "how strong", the ring is "how far to the next grade".
- **Rank up**: also for the overall estimated boulder grade (`overall`, shown last). Several rank-ups show one page at a time, each with Next / Continue.
- **Your input** (Plan, in "Why this plan fits you", under "Your climbing profile"): a multi-line note, 1000 characters max, a counter, a Save button (not autosave: a save can rebuild the plan), one status line. Stored in `profiles.user_input` (v1.81). Honest copy: "We use this when we build your injury recovery plans." (the training sessions do not read it yet; do not promise they change).
- **Campus wording**: "ladder 1-2-3-4 on 30 mm rungs, feet on"; the how-to explains a ladder (rung numbers from the bottom).
- **Tension area**: `moon_board_v`, `kilter_board_v`, `board_other_v` (V grade 0-17), behind `TENSION_ON` (false until BE v1.81 is deployed).
- **Campus feet**: Feet off / Feet on chips (`campus_feet`, behind `CAMPUS_FEET_ON`); level 7 is hidden (it grades like level 6); the caption uses the backend's `next_label`.
- Bar scale end X = `grade_estimate.scale_max_grade` when sent.

## Status colours (2026-12-21)
One set for ALL status (success, warning, error), in `src/styles/tokens.css`: dark `--success #5FD38D`, `--warning #F2B04A`, `--danger #F26D6D` (on `--surface #141416`); light keeps the AA-safe `#2E7D32`, `#8A5A00`, `#A4161A`. `--success-bg`, `--warning-bg`, `--danger-bg` are 14% tints for a track or a banner. Rules: only for status, never decoration; never the only cue (always a text label, plus sr-only status text); info stays neutral / accent (Glacier), not a status colour; a lower week's percent stays `--delta-down` grey, never red.
- **Grade bars** (Profile): fill colour by the gap between the area grade and the estimated boulder grade: at or above = success ("on target"), 1 below = warning, 2 or more below = danger ("below V3" counts as grade 2). No estimated grade = accent. Rings stay accent (progress = accent).
- **Injury chips** (Recovery): the healing bar colour by phase p of n: p = 1 danger; the last two phases success; between = warning; n <= 2: first danger, last success; healed = success. Screen readers get "phase p of n" / "healed".
