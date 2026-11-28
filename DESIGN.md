# Micro-Beta design system: Mono ice

**Source of truth:** [Micro-Beta Design System (artifact)](https://claude.ai/artifact/STyFzHX4CzP71sGVpnSg5D)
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
Overlay layers: skeleton (no face points) and COG always; plumb line, reach arrow and joint angles only for the
selected cue (`layersFor` in `src/lib/overlay.ts`). Base of support is never drawn.

**Video controls (on the video, same in both themes):** `--vc-fg` `#FFF` (icons, scrubber fill, times),
`--vc-btn` / `--vc-btn-press` Deep 900 at 62% / 82% (play circles, icon buttons), `--vc-rail` white 40%, `--vc-scrim`
(Deep 900 gradient, 80% at the bottom edge to 0%), `--vc-scrim-top` (Deep 900, 35% at the top edge to 0%),
`--vc-sheet` Deep 900 at 86% (Legend sheet), `--vc-focus` `#8EE3FF` (focus ring on the video; the page
`--accent` is too dark on video). Fall mark on the scrubber = `--ov-fall`, dashed.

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
- Cards: filled `--surface-2`, no outline, no shadow. Alerts: same fill plus a 3 px colored left edge.
- Top bar: frosted (`--frost`, blur 14 px).
- Motion: fast 120 ms, base 200 ms. Respect `prefers-reduced-motion`.
- Loader and logo: the COG dot over a dashed plumb line.

## Components (class → spec)

| Class | Spec component |
|---|---|
| `.btn`, `.btn.ghost`, `.btn.small`, `.btn.wide` | Primary, secondary, small, large (all pills) |
| `.card`, `.cue-card`, `.job-row` | One card style (cue card: see below) |
| `.pill.ready` / `.pill.analyzing` / `.pill.failed` | Status chips that differ by shape: dot / pulsing ring / ✕ |
| `.banner.warn` / `.error` / `.info` | Upload warning / error / note |
| `.stepper` | Job status (Uploaded → Analyzing → Ready) |
| `.vc-center`, `.vc-bar`, `.vc-btn` | Video controls on the video (see below) |
| `.scrubber-*`, `.cue-dot` | Video scrubber inside `.vc-bar`: ice thumb, dashed fall mark, dashed ghost windows, cue dots (`.ghosted` ring) |
| `.vc-top`, `.vc-icon`, `.vc-sheet` | On-video icon buttons and the Legend sheet (see Video controls) |
| `.disclosure` (`<details>`) | Clickable disclosure card (see below) |
| `.icon-btn` | Icon button (see below) |
| `.toast` | Toast (see below) |
| `.demo-row`, `.demo-card` | Landing "Try a demo" row (see below) |

### Page header row (job page)
- `.page-head` replaces the app bar on the job page: one sticky, frosted row (same as `.topbar`).
- Left to right: back `.icon-btn` (← to My videos), the clip's date as the title (17 px semibold, one line,
  ellipsis), the status pill only while not ready, then Share and the ⋯ menu. No "Ready" pill on a ready clip.
- Icon buttons in the header have no fill until hover (`--surface-hover`).

### ⋯ menu
- `MoreMenu`: `.icon-btn` with three dots (`aria-haspopup="menu"`), opens `.menu.right` under it.
- Items are `button.menu-item` (44 px). Destructive items use `.danger` (`--danger` text). A disabled item says why
  in `.menu-item-hint`.
- Keyboard: ArrowDown on the button opens it and focuses the first item; arrows, Home and End move; Escape closes
  and returns focus to the button; Tab or a tap outside closes it.
- The job page's ⋯ menu holds "Delete video", which opens the existing delete confirmation.

### Icon button
- 44 px circle, `--surface` fill, `--text` icon (22 px line icon, 2 px stroke). Hover `--surface-hover`,
  pressed `scale(.98)`, disabled 40% opacity, focus ring as all buttons. `.on` = primary fill (rating thumbs).
- Always has `aria-label` and a `title` tooltip with the same word.
- Share: one share glyph everywhere (box with an up arrow), top-right of the result screen header, next to the
  status pill. Tap = make the link, then the system share sheet where there is one, else copy the link.

### Toast
- Short status after an action (e.g. "Link copied. It works until you delete the video."). Bottom center, above the
  safe area, up to 420 px wide. Frosted like the top bar (`--frost`, blur 14 px, `--border` hairline, soft shadow).
- `role="status"`; hides after 4 s. Error: `.toast.error` = 3 px `--danger` left edge, `.err` text, `role="alert"`.
- If the link cannot be copied, the toast shows the link in a read-only field and a "Close" link, and stays open.

### Video controls
- Every player control sits **on** the video. There is no control row under it.
- Before the first play: only `.vc-center` (64 px circle, middle of the video). After the first play, seek or cue
  jump: only the `.vc-btn` in the bar (44 px circle, play/pause). The bar button's slot is reserved from the start
  (`.reserved`: hidden, `inert`, out of the tab order), so the track never moves; it fades in (no fade with reduced motion). The center button never comes back, so it never covers the
  overlay of a paused moment.
- `.vc-bar`: along the bottom edge, over `--vc-scrim`: the play/pause button (after the first play), the track, and
  one time label `current / total` (12 px, `--vc-fg`). The fall is the dashed mark on the track only (no text).
- Track: 28 px visual, 44 px hit area (`::after`).
- Cue dots `.cue-dot`: one per cue moment, on the track. 10 px white dot with a Deep outline; the dot of the cue
  open in the carousel is 14 px `--cog` with a glow. Each has a 44 px hit area and sits above the track, so a tap
  on a dot opens its cue instead of seeking.
- Sync both ways: a tap on a dot or on a cue's timestamp seeks the video and opens that cue in the carousel;
  swiping the carousel highlights that cue's dot; playing past a cue's moment opens that cue, except within
  2.5 s of the viewer touching the carousel.
- `.vc-top`: top-right corner over `--vc-scrim-top` (light). Fixed order, left to right: Ghost (when the result has
  one), Legend, Overlay (eye at the right edge). Toggling Overlay never adds or removes a button: while it is off,
  Ghost and Legend stay in place at 40% opacity, `aria-disabled`, tooltip "Turn on Overlay to use"; the Legend sheet
  closes. They come back as they were (the Ghost choice is kept). `.vc-icon` buttons, 40 px circles with a 44 px hit
  area, `--vc-btn` fill, white 20 px line icons:
  - Overlay (`aria-pressed`): eye; off = eye with a slash and 75% white.
  - Legend (`aria-expanded`): list icon; open = `--cog` ring.
  - Ghost (`aria-pressed`, tooltip "Suggested movement"; only when the result has a ghost):
    dashed figure icon; off = 75% white. On by default; the viewer's choice is kept in `localStorage`
    (`mb.ghost`, inside try/catch). v1.12: one ghost per attempt that ends in a fall, from the last moment of
    control to controlling the target hold. The ghost of the attempt on screen is drawn whenever the current frame
    is inside its `start_frame..end_frame`, whatever cue is open. v1.11 ghosts (no `attempt`) keep the old rule: only
    the open cue's ghost, only inside its window. Overlay off hides the ghost drawing, its track marks and its dot
    ring. The Legend lists "Ghost: suggested movement (estimate)" while a ghost is shown.
  - Ghost window on the track `.scrubber-ghost`: a thin 2 px dashed `--ov-ghost-tag` segment just under the rail
    for each ghost in the play window, so the viewer knows when to look. `pointer-events: none`: taps go to the
    track and the cue dots.
  - When the visible ghost has a `cue_index`, that cue's dot gets `.ghosted`: a 2 px `--ov-ghost-tag` ring outside
    its outline, only while the ghost is visible. Tapping the dot or card still plays the cue's moment.
- Legend sheet `.vc-sheet`: small panel under the corner icons, `--vc-sheet` fill with blur, `--r-card`,
  white text, an X button. Closes on the X, Escape, or a tap outside the sheet. Starts closed on every visit
  (no stored choice).
- Above the video, one row only when needed: attempt chips, and "Full video" (link) on the right.
- The overlay canvas still fills the whole video box, so overlay coordinates do not change.
- `.video-stage` holds the video and its controls. Its height is capped on load to the screen height below its
  top minus 8 px (measured, so a filming tip above it is counted), so the whole video and bar fit without
  scrolling. `.video-box` inside keeps the video's own ratio, is centered, and holds the video, the overlay canvas and
  all on-video controls. When capped, the space at its sides is the page background (never black, so it does not
  read as a border). The overlay canvas fills `.video-box`, so it always matches the drawn video.
- Below 640 px the stage is full-bleed: it spans the screen width (negative `--gutter` margins) and the video box
  has no corner radius. From 640 px up the video box has `--r-card` corners and is at most `62vh` tall.

### Cue card
- Three rows: title (17/22 semibold), advice (15/21 muted, at most 3 lines), and one footer row: the time as small
  muted text ("▶ 0:02.3", 13 px, not a button) on the left, thumbs up and down on the right. No label, no divider,
  no details, no category or confidence on the card.
- The whole card is a button (`role="button"`, `aria-label` "Play cue: <title>, at <time>", Enter and Space):
  a tap scrolls the video into view if needed (`scroll-margin-top` clears the sticky header), seeks to the cue,
  opens it (its track dot is highlighted) and plays. Hover `--surface-hover`, pointer cursor, focus ring.
- Tap vs swipe: a pointer that moves more than 10 px is a swipe of the carousel and never seeks.
- The open cue's card keeps a 2 px `--accent` inner ring.
- Thumbs: `.thumb-btn` ghost icon buttons, 32 px circle, 44 px hit area, muted until hover; pressed = primary fill.
  Clicks on them never reach the card. Thumbs-down opens a bottom sheet (`dialog.sheet`): "What was wrong?" with
  `wrong_cue` and `wrong_fall_frame` chips and an optional note (≤ 500 characters), Close and Done. Same
  `cue_feedback` row per cue (`rating`, `flag`, `note`). Tapping thumbs-down again clears the rating.

### Bottom sheet
- `dialog.sheet` (modal): a `--surface` panel at the bottom, top corners `--r-card`, `--scrim` backdrop, up to
  480 px wide. Closes on Escape, a tap on the backdrop, Close or Done. Slides up 16 px (no motion with reduced motion).

### Result page order
- Header row, (safety note), player, "Why you fell", cue carousel, then two disclosures: "Still can't do it?" and
  "Analysis details".
- Filming tips (`result.warnings`) only ever show inside Analysis details, under a "Filming tips" eyebrow. Never at
  the top of the page. They come first in Analysis details when hold checks were skipped (`camera.moved` with
  `camera.tracked` not true), else last.

### Landing and demo clips (public, no sign-in)
Goal: waitlist joins. Join is the only filled button on these pages.
- Landing order: hero (h1, one-line lead, `WaitlistForm`, "Have an invite? Sign in" text link), "Try a demo" row,
  "How it works" card (3 short lines), "Get an invite" card (`#waitlist`, second `WaitlistForm`). Email and Join are
  above the fold at 375x812.
- `WaitlistForm` (`src/components/WaitlistForm.tsx`): email field + filled "Join" pill in `.form-row`, then the muted
  note "Invite only for now. Join and we'll email you when there's a spot." Errors in `.err` under the field. After a
  join (a repeat email counts) every form on the page becomes `.waitlist-done`: "**You're on the list.** We invite new
  climbers each week." (`--surface-2`, `--cog` left edge). Remembered per browser (`mb.waitlist`, in try/catch).
- Optional phone under the email row (never in the row, so email + Join keep their place): visible label
  "Phone (optional)", `type="tel"`, `autoComplete="tel"`, and the muted helper "We'll text you once when your invite
  is ready. Msg & data rates may apply. Reply STOP to opt out." Typing a number is the SMS consent: the insert then
  adds `phone` (E.164, `toE164` in `src/lib/phone.ts`: 10 digits = +1, 11 digits starting 1 = +1, a leading + kept)
  and `sms_consent_at`. An invalid number shows an inline error under the field and nothing is sent. Landing shows
  the field always; the demo banner shows it once the email is valid (`phoneAfterEmail`), so the video stays large.
- "Try a demo" `.demo-row`: a horizontal row of `.demo-card`s that swipes and snaps, full-bleed like the cue
  carousel. Card: 136 px wide, 3:4 thumb (`--r-inner`, `--surface-2` while loading, `loading="lazy"`; a missing thumb
  leaves the plain placeholder), the length in a `.tile-dur` chip (`m:ss`), and the top cue title under it (13 px
  medium, 2 lines max; the fall reason if there is no cue). Shown only when `demo/clips/index.json` loads.
- `#/demo/:clip`: `.banner.info` with "Want this for your climbs? Join the waitlist." (15 px semibold), a
  `WaitlistForm` without the note, "Have an invite? Sign in", then "← Previous", "n of N", "Next →". Then the normal
  result view (read-only: no thumbs, notes or share), video `preload="metadata"`. A missing or unreadable clip shows
  the ErrorBox; a missing one has no Try again.
- Funnel counts (`src/lib/track.ts`): one row in `public.funnel_events (event, clip, created_at)` per event, anon
  insert only, fire and forget (errors ignored, never blocks the UI). Events: `landing_view` (once per page load),
  `demo_open` and `demo_play` (once per clip per page load), `join_submit`, `join_ok` (clip set on demo pages, max 64
  chars). Dev builds only log, unless `VITE_TRACK=1`. Never send an email, user id or other personal data.
- `#/demo` (synthetic stick figure) stays as a dev fixture.

### Disclosure
- `<details class="disclosure">`: the one card style (`--surface-2`, `--r-card`). The whole summary row is the button.
- Summary: min 52 px, title (16 px semibold) over a muted one-line hint of what is inside, and a 36 px `.chev`
  circle (`--surface`, `--border` ring) on the right. Hover `--surface-hover`, pointer cursor, focus ring.
  No native marker.
- Body: 16 px side padding, 14 px under the last item.

## Voice

Cues are commands of 12 words or fewer: body part + action ("Drop your left knee before you reach.").
Errors say what happened and what to do ("Your feet left the frame at 0:12. Step back and film again.").
No grade shaming.

## Accessibility

Tap targets ≥ 44 × 44 px. Never color alone: badges carry text, overlay lines differ in style.
Every cue is also text below the video. Follow light/dark and reduce-motion settings.
