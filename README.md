# Palm Paint — Live Style Frame

Frame a region with both hands (thumb + index of each), the frame follows
your fingers live and shows the active style inside it — no locking, no
freezing, just a continuous window into the styled world. Live AI style
transform via Decart. Gesture concept inspired by
[sophiamyang/finger-frame-effect-lucy](https://github.com/sophiamyang/finger-frame-effect-lucy).

## How it works

1. Pick a style from the bottom bar — **Normal** (no style, just plain video)
   is the default and first option, so nothing is applied until you
   explicitly choose one.
2. Extend thumb + index on both hands (an "L" shape per hand). The actual
   quadrilateral connecting all four fingertips — both thumbs and both index
   tips — shows a live preview of the active style, continuously following
   your hands as you move them.
3. **Outline color tells you the state**: cyan = a real style is actively
   live via Decart; amber = placeholder fallback filter (no key, or not
   connected); white = "Normal" is selected on purpose, showing unfiltered
   video.
4. Fingertip dots + a connecting line mark exactly where each corner is
   being read from.

## Fixes in this version

- **Connection-status race condition**: the code was attaching Decart's
  `connectionChange` listener *after* `connect()` resolved. If the
  connection had already reached "connected" during that call (the common
  case), that transition event fired before anything was listening for it,
  so the app's status got stuck showing "connecting"/fallback forever even
  though the real styled stream was already playing — which meant the
  placeholder CSS filter kept getting layered on top of the real AI output,
  producing an odd tinted look and an outline that never turned cyan. Fixed
  by checking `getConnectionState()` immediately after connect resolves,
  not just relying on future events.
- **Frame flicker**: the live frame was recomputed with zero smoothing, so
  a single noisy hand-tracking frame could make it vanish and reappear
  instantly. Added a short debounce (`FRAMING_DROP_DEBOUNCE_MS`) — only on
  the "stop framing" direction, so forming the frame still feels instant.
- **Normal option**: added as the default, first preset — shows the plain
  camera feed with no style and no fallback filter, so you always have a
  clean baseline to compare against.

Both `console.log`/`console.warn` calls were added around the Decart
connection state and `setPrompt` calls — if style switching still doesn't
visibly change anything after this fix, check the browser devtools console
first; it'll show the actual connection state transitions and whether each
setPrompt call is even reaching a connected client.

## Run it

```bash
npm install
npm run dev
```

## About the API key

Real AI style transform is powered by [Decart](https://platform.decart.ai/)'s
realtime video model (`lucy-restyle-latest`). Paste your key into the bottom
bar and click **Connect** — the frame outline switches to cyan once it's
live. Without a key, a basic CSS filter stands in (amber outline) so the app
is still fully demoable.

## Style presets

9 styles included: Anime, Sketch, Watercolor, Cyberpunk, Oil Painting, Pop
Art, Noir, Pixel Art, Claymation. Each is just a text prompt — edit
`src/gallery/stylePresets.ts` to add, remove, or tweak any of them.

## What's implemented

- Thumb/index fingertip tracking + framing detection
  (`src/tracking/handTracker.ts`)
- Quad geometry: ordering 4 arbitrary fingertip points into a proper simple
  polygon (`src/frames/quadGeometry.ts`)
- Stateless per-frame live quad computation — no memory, no locking
  (`src/frames/liveFrame.ts`)
- Screen-to-source-video coordinate mapping for cropping the styled feed to
  the frame's bounding box (`src/rendering/frameCrop.ts`)
- Compositor: full-screen base video + live preview clipped exactly to the
  quad shape (`src/rendering/compositor.ts`)
- Dotted frame outline (color reflects fallback vs. live style) and
  fingertip markers (`src/rendering/frameOverlay.ts`)
- Decart realtime connection wrapper with CSS-filter fallback
  (`src/styling/styleEngine.ts`)

## Tuning

`src/config/constants.ts`:

- `EXTENDED_RATIO` / `THUMB_EXTENDED_RATIO` — how confidently a finger must
  extend to count as "framing."
- `MIN_FRAME_SIZE_PX` — smallest frame (in screen px) that counts as real
  and gets shown.

## Known rough edges to expect on first run

- Gesture thresholds are starting guesses — expect to tune them against
  your actual hands and lighting.
- The Decart model name (`lucy-restyle-latest`) is current as of this build
  but can change on their end — check the SDK or docs if `connect()` errors
  with a "model not found" message.
