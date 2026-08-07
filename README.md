# FrameVision

Frame anything with your bare hands and watch it transform into a live AI
art style — no mouse, no keyboard, just your fingers. Gesture concept
inspired by [sophiamyang/finger-frame-effect-lucy](https://github.com/sophiamyang/finger-frame-effect-lucy).

## Run it

npm install
npm run dev

Open the printed local URL and allow camera access.

## How to use it

1. **Pick a style** from the bar at the bottom of the screen. **Normal** is
   selected by default — plain camera, no effect — until you choose one.
2. **Form a frame**: hold up both hands and extend your thumb and index
   finger on each (an "L" shape). The shape connecting all four fingertips
   becomes a live window showing the selected style, and it follows your
   hands as you move them.
3. **Watch the outline color** to know what you're looking at:
   - Cyan — a real AI style is live (connected to Decart)
   - Amber — placeholder filter only (no API key, or not connected)
   - White — "Normal" selected on purpose, no effect applied
4. Small dots mark your thumb and index fingertips so you can see exactly
   what the frame is tracking.

## Styles available

Normal, Anime, Sketch, Watercolor, Cyberpunk, Oil Painting, Pop Art, Noir,
Pixel Art, Claymation.

## Using real AI styling (optional)

The live AI effect runs on Decart. To use it:

1. Get an API key from Decart.
2. Paste it into the field at the bottom and click Connect.
3. This bills per second while connected — click Disconnect as soon as
   you're done. A live counter shows how long you've been connected. The
   app also disconnects automatically if you close the tab.

No key? The app still works fully — you just get a placeholder filter
instead of the real AI effect, at no cost.

## Deploying

npm run deploy
