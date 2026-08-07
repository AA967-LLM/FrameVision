import { HandTracker } from "./tracking/handTracker";
import { Compositor } from "./rendering/compositor";
import { StyleEngine, type StyleEngineStatus } from "./styling/styleEngine";
import { STYLE_PRESETS } from "./gallery/stylePresets";
import { computeLiveQuad } from "./frames/liveFrame";
import { drawFrameOutline, drawFingertipMarkers, OUTLINE_COLOR_LIVE_STYLE, OUTLINE_COLOR_FALLBACK, OUTLINE_COLOR_NORMAL } from "./rendering/frameOverlay";
import "./style.css";

async function main() {
  const statusEl = document.getElementById("status")!;
  const rawVideo = document.getElementById("raw-video") as HTMLVideoElement;
  const styledVideo = document.getElementById("styled-video") as HTMLVideoElement;
  const outputCanvas = document.getElementById("output-canvas") as HTMLCanvasElement;
  const apiKeyInput = document.getElementById("api-key-input") as HTMLInputElement;
  const connectBtn = document.getElementById("connect-btn") as HTMLButtonElement;
  const presetsEl = document.getElementById("style-presets")!;

  let stageWidth = window.innerWidth;
  let stageHeight = window.innerHeight;
  outputCanvas.width = stageWidth;
  outputCanvas.height = stageHeight;

  let compositor = new Compositor(outputCanvas, stageWidth, stageHeight);

  window.addEventListener("resize", () => {
    stageWidth = window.innerWidth;
    stageHeight = window.innerHeight;
    outputCanvas.width = stageWidth;
    outputCanvas.height = stageHeight;
    compositor = new Compositor(outputCanvas, stageWidth, stageHeight);
  });

  // --- webcam ---
  const rawStream = await navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: stageWidth }, height: { ideal: stageHeight } },
  });
  rawVideo.srcObject = rawStream;
  await rawVideo.play();

  let activeStyleId = STYLE_PRESETS[0].id;
  let usingFallback = true; // true until a real Decart connection is live

  function updateStatusText(status: StyleEngineStatus) {
    usingFallback = status !== "live";
    const messages: Record<StyleEngineStatus, string> = {
      idle: "Placeholder filter active",
      connecting: "Connecting to Decart…",
      live: "Live AI style transform active",
      fallback: "No API key — placeholder filter",
      error: "Connection error — placeholder filter",
    };
    statusEl.textContent = messages[status];
  }

  const styleEngine = new StyleEngine(updateStatusText);

  connectBtn.addEventListener("click", async () => {
    const key = apiKeyInput.value;
    const preset = STYLE_PRESETS.find((p) => p.id === activeStyleId)!;
    const initialPrompt = preset.prompt || STYLE_PRESETS.find((p) => p.id !== "normal")!.prompt;
    const connected = await styleEngine.connect(rawStream, key, initialPrompt, (stream) => {
      styledVideo.srcObject = stream;
      styledVideo.play();
    });
    if (!connected) {
      styledVideo.srcObject = rawStream;
      await styledVideo.play();
    }
  });

  function renderPresetButtons() {
    presetsEl.innerHTML = "";
    for (const preset of STYLE_PRESETS) {
      const btn = document.createElement("button");
      btn.className = "style-btn" + (preset.id === activeStyleId ? " active" : "");
      btn.textContent = preset.label;
      btn.addEventListener("click", async () => {
        activeStyleId = preset.id;
        renderPresetButtons();
        if (preset.id !== "normal") {
          await styleEngine.setPrompt(preset.prompt);
        }
      });
      presetsEl.appendChild(btn);
    }
  }
  renderPresetButtons();

  styledVideo.srcObject = rawStream;
  await styledVideo.play();

  statusEl.textContent = "Loading hand tracking model…";
  const handTracker = new HandTracker();
  await handTracker.init();
  updateStatusText("fallback");

  function frame() {
    const now = performance.now();
    const hands = handTracker.update(rawVideo, now, stageWidth, stageHeight);
    const liveQuad = computeLiveQuad(hands);

    compositor.drawBase(rawVideo);
    const isNormalMode = activeStyleId === "normal";
    if (liveQuad) {
      if (isNormalMode) {
        compositor.drawLivePreview(liveQuad, rawVideo, false);
      } else {
        compositor.drawLivePreview(liveQuad, styledVideo, usingFallback);
      }
    }

    const ctx = compositor.context;
    const outlineColor = isNormalMode ? OUTLINE_COLOR_NORMAL : usingFallback ? OUTLINE_COLOR_FALLBACK : OUTLINE_COLOR_LIVE_STYLE;
    drawFrameOutline(ctx, liveQuad, outlineColor);
    drawFingertipMarkers(ctx, hands);

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

main().catch((err) => {
  const statusEl = document.getElementById("status");
  if (statusEl) statusEl.textContent = `Error: ${err.message}`;
  console.error(err);
});
