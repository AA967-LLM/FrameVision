import { handTracker } from "./tracking/handTracker";
import { faceTracker } from "./tracking/faceTracker";
import { faceMeshEngine } from "./tracking/faceMeshEngine";
import { Compositor } from "./rendering/compositor";
import { StyleEngine, getDecartModelConstraints, type StyleEngineStatus } from "./styling/styleEngine";
import { STYLE_PRESETS } from "./gallery/stylePresets";
import {
  drawFrameOutline,
  drawFingertipMarkers,
  drawFaceMeshVisualizer,
  drawAvatarMeshVisualizer,
  renderFullscreenImageInspector,
  OUTLINE_COLOR_LIVE_STYLE,
  OUTLINE_COLOR_FALLBACK,
  OUTLINE_COLOR_NORMAL,
} from "./rendering/frameOverlay";
import { soundFX } from "./audio/soundFX";
import { galleryStore } from "./gallery/galleryStore";
import type { FilterAdjustments, StylePreset } from "./config/types";
import "./style.css";

async function main() {
  // --- DOM Elements ---
  const rawVideo = document.getElementById("raw-video") as HTMLVideoElement;
  const styledVideo = document.getElementById("styled-video") as HTMLVideoElement;
  const outputCanvas = document.getElementById("output-canvas") as HTMLCanvasElement;
  const flashOverlay = document.getElementById("flash-overlay") as HTMLDivElement;

  const statusBadge = document.getElementById("status-badge")!;
  const statusText = document.getElementById("status-text")!;
  const fpsCounter = document.getElementById("fps-counter")!;
  const resIndicator = document.getElementById("res-indicator")!;

  const apiKeyInput = document.getElementById("api-key-input") as HTMLInputElement;
  const connectBtn = document.getElementById("connect-btn") as HTMLButtonElement;
  const decartTimer = document.getElementById("decart-timer")!;
  const presetsCarousel = document.getElementById("style-presets-carousel")!;
  const categoryTabs = document.querySelectorAll(".cat-tab");

  // Top Buttons
  const btnSnapshot = document.getElementById("btn-snapshot") as HTMLButtonElement;
  const btnRecord = document.getElementById("btn-record") as HTMLButtonElement;
  const recLabel = document.getElementById("rec-label") as HTMLSpanElement;
  const btnGallery = document.getElementById("btn-gallery") as HTMLButtonElement;
  const galleryCountBadge = document.getElementById("gallery-count") as HTMLSpanElement;
  const btnAdjust = document.getElementById("btn-adjust") as HTMLButtonElement;
  const btnSettings = document.getElementById("btn-settings") as HTMLButtonElement;
  const btnSound = document.getElementById("btn-sound") as HTMLButtonElement;
  const soundIcon = document.getElementById("sound-icon") as HTMLSpanElement;
  const btnHelp = document.getElementById("btn-help") as HTMLButtonElement;

  // Banner
  const gestureBanner = document.getElementById("gesture-banner")!;
  const bannerClose = document.getElementById("banner-close")!;

  // Modals
  const modalGallery = document.getElementById("modal-gallery")!;
  const modalHelp = document.getElementById("modal-help")!;
  const modalAdjust = document.getElementById("modal-adjust")!;
  const modalSettings = document.getElementById("modal-settings")!;
  const galleryGrid = document.getElementById("gallery-grid")!;
  const galleryEmpty = document.getElementById("gallery-empty")!;
  const btnClearGallery = document.getElementById("btn-clear-gallery")!;

  // Controls
  const customPromptInput = document.getElementById("custom-prompt-input") as HTMLTextAreaElement;
  const btnApplyPrompt = document.getElementById("btn-apply-prompt") as HTMLButtonElement;
  const sliderBrightness = document.getElementById("slider-brightness") as HTMLInputElement;
  const sliderContrast = document.getElementById("slider-contrast") as HTMLInputElement;
  const sliderSaturation = document.getElementById("slider-saturation") as HTMLInputElement;
  const valBrightness = document.getElementById("val-brightness")!;
  const valContrast = document.getElementById("val-contrast")!;
  const valSaturation = document.getElementById("val-saturation")!;
  const btnResetAdjust = document.getElementById("btn-reset-adjust") as HTMLButtonElement;

  const cameraSelect = document.getElementById("camera-select") as HTMLSelectElement;
  const toggleMirror = document.getElementById("toggle-mirror") as HTMLInputElement;
  const toggleSound = document.getElementById("toggle-sound") as HTMLInputElement;

  // --- State Variables ---
  let stageWidth = window.innerWidth;
  let stageHeight = window.innerHeight;
  outputCanvas.width = stageWidth;
  outputCanvas.height = stageHeight;

  let isMirroring = true;
  let activeCategory = "All";
  let activePreset: StylePreset = STYLE_PRESETS[0];
  let usingFallback = true;
  let decartConnectTime = 0;
  let decartTimerInterval: number | null = null;
  const customImageInput = document.getElementById("custom-image-input") as HTMLInputElement;

  let activeRefImageElement: HTMLImageElement | null = null;
  let activeRefImageSrc: string = "";

  const localFileUpload = document.getElementById("local-file-upload") as HTMLInputElement;
  const btnUploadFile = document.getElementById("btn-upload-file") as HTMLButtonElement;
  const btnDummyDisney = document.getElementById("btn-dummy-disney") as HTMLButtonElement;
  const btnDummyHero = document.getElementById("btn-dummy-hero") as HTMLButtonElement;
  const btnDummyAnime = document.getElementById("btn-dummy-anime") as HTMLButtonElement;
  const btnDummyCyber = document.getElementById("btn-dummy-cyber") as HTMLButtonElement;
  const btnClearImage = document.getElementById("btn-clear-image") as HTMLButtonElement;
  const refImgPreviewBox = document.getElementById("ref-img-preview-box")!;
  const refImgPreview = document.getElementById("ref-img-preview") as HTMLImageElement;
  const refImgName = document.getElementById("ref-img-name")!;

  let adjustments: FilterAdjustments = {
    brightness: 1.0,
    contrast: 1.0,
    saturation: 1.0,
    edgeStrength: 1.0,
  };

  let currentLiveQuad: ReturnType<typeof handTracker.update>["quad"] = null;

  // --- Compositor & Webcam ---
  let compositor = new Compositor(outputCanvas, stageWidth, stageHeight);

  window.addEventListener("resize", () => {
    stageWidth = window.innerWidth;
    stageHeight = window.innerHeight;
    outputCanvas.width = stageWidth;
    outputCanvas.height = stageHeight;
    compositor = new Compositor(outputCanvas, stageWidth, stageHeight);
    resIndicator.textContent = `${stageWidth}×${stageHeight}`;
  });

  resIndicator.textContent = `${stageWidth}×${stageHeight}`;

  // Webcam stream initialization
  let currentRawStream: MediaStream | null = null;

  async function startWebcam(deviceId?: string) {
    if (currentRawStream) {
      currentRawStream.getTracks().forEach((t) => t.stop());
    }

    const modelSpecs = getDecartModelConstraints();

    try {
      const videoConstraints = deviceId
        ? { deviceId: { exact: deviceId }, width: { ideal: modelSpecs.width }, height: { ideal: modelSpecs.height }, frameRate: { ideal: modelSpecs.fps } }
        : { width: { ideal: modelSpecs.width }, height: { ideal: modelSpecs.height }, frameRate: { ideal: modelSpecs.fps }, facingMode: "user" };

      currentRawStream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraints,
        audio: false,
      });
    } catch {
      try {
        currentRawStream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      } catch (err) {
        console.error("Camera access denied or unavailable:", err);
        statusText.textContent = "Camera Permission Denied / Unavailable";
        return;
      }
    }

    rawVideo.srcObject = currentRawStream;
    rawVideo.muted = true;
    rawVideo.volume = 0;
    await rawVideo.play().catch((e) => console.warn("rawVideo play warning:", e));

    styledVideo.srcObject = currentRawStream;
    styledVideo.muted = true;
    styledVideo.volume = 0;
    await styledVideo.play().catch((e) => console.warn("styledVideo play warning:", e));
  }

  await startWebcam();
  await handTracker.init();
  await faceTracker.init();
  await faceMeshEngine.init();

  // Enumerate cameras
  async function enumerateCameras() {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = devices.filter((d) => d.kind === "videoinput");
      cameraSelect.innerHTML = "";
      videoDevices.forEach((device, index) => {
        const option = document.createElement("option");
        option.value = device.deviceId;
        option.textContent = device.label || `Camera ${index + 1}`;
        cameraSelect.appendChild(option);
      });
    } catch {
      // ignore
    }
  }
  await enumerateCameras();

  cameraSelect.addEventListener("change", () => {
    startWebcam(cameraSelect.value);
  });

  // --- Style Engine & Decart AI ---
  function updateStatusUI(status: StyleEngineStatus) {
    usingFallback = status !== "live";
    statusBadge.className = "badge " + (status === "live" ? "live" : "fallback");

    const messages: Record<StyleEngineStatus, string> = {
      idle: "⚡ PC GPU Neural Engine",
      connecting: "Connecting Decart Lucy 2.5…",
      live: "☁️ Decart Lucy 2.5 Realtime",
      fallback: "⚡ PC GPU Neural Engine",
      error: "Decart Error — PC GPU Active",
    };
    statusText.textContent = messages[status];

    if (status === "live") {
      soundFX.playConnectSuccess();
      connectBtn.textContent = "Disconnect AI";
      connectBtn.classList.add("disconnect");
      decartTimer.classList.remove("timer-hidden");
      if (!decartTimerInterval) {
        decartConnectTime = Date.now();
        decartTimerInterval = window.setInterval(updateTimerDisplay, 1000);
      }
    } else {
      connectBtn.textContent = "Connect AI";
      connectBtn.classList.remove("disconnect");
      decartTimer.classList.add("timer-hidden");
      if (decartTimerInterval) {
        clearInterval(decartTimerInterval);
        decartTimerInterval = null;
      }
    }
  }

  function updateTimerDisplay() {
    const elapsedSec = Math.floor((Date.now() - decartConnectTime) / 1000);
    const m = Math.floor(elapsedSec / 60)
      .toString()
      .padStart(2, "0");
    const s = (elapsedSec % 60).toString().padStart(2, "0");
    decartTimer.textContent = `${m}:${s}`;
  }

  const styleEngine = new StyleEngine(updateStatusUI);

  connectBtn.addEventListener("click", async () => {
    soundFX.playClick();
    if (styleEngine.status === "live" || styleEngine.status === "connecting") {
      styleEngine.disconnect();
      styledVideo.srcObject = currentRawStream;
      await styledVideo.play();
      return;
    }

    const key = apiKeyInput.value.trim();
    if (!key) {
      alert("Please enter your Decart API key to connect live AI streaming.");
      return;
    }

    const initialPrompt = activePreset.prompt || "Change the style of the video to a 3D animated movie";
    const connected = await styleEngine.connect(currentRawStream!, key, initialPrompt, (remoteStream) => {
      styledVideo.srcObject = remoteStream;
      styledVideo.play();
    });

    if (!connected) {
      styledVideo.srcObject = currentRawStream;
      await styledVideo.play();
    }
  });

  // --- Style Presets & Carousel ---
  function renderStyleCards() {
    presetsCarousel.innerHTML = "";
    const filtered =
      activeCategory === "All" ? STYLE_PRESETS : STYLE_PRESETS.filter((p) => p.category === activeCategory);

    for (const preset of filtered) {
      const card = document.createElement("div");
      card.className = "style-card" + (preset.id === activePreset.id ? " active" : "");
      card.innerHTML = `
        <span class="style-card-icon">${preset.icon}</span>
        <span class="style-card-label">${preset.label}</span>
      `;

      card.addEventListener("click", async () => {
        soundFX.playClick();
        activePreset = preset;
        customPromptInput.value = preset.prompt;
        renderStyleCards();

        if (preset.id !== "normal" && styleEngine.status === "live") {
          await styleEngine.setPrompt(preset.prompt);
        }
      });

      presetsCarousel.appendChild(card);
    }
  }

  categoryTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      soundFX.playClick();
      categoryTabs.forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      activeCategory = tab.getAttribute("data-cat") || "All";
      renderStyleCards();
    });
  });

  renderStyleCards();
  customPromptInput.value = activePreset.prompt;

  // --- Hand Tracker & MediaPipe ---

  // --- Snapshot & Gallery ---
  function updateGalleryBadge() {
    const snaps = galleryStore.getSnapshots();
    galleryCountBadge.textContent = String(snaps.length);
  }
  updateGalleryBadge();

  function triggerSnapshot() {
    soundFX.playSnap();
    flashOverlay.classList.add("active");
    setTimeout(() => flashOverlay.classList.remove("active"), 120);

    const isFramed = !!currentLiveQuad;
    const dataUrl = compositor.takeSnapshot(isFramed, currentLiveQuad);

    galleryStore.addSnapshot({
      dataUrl,
      styleId: activePreset.id,
      styleLabel: activePreset.label,
      prompt: activePreset.prompt,
      isFramedOnly: isFramed,
    });

    updateGalleryBadge();
  }

  btnSnapshot.addEventListener("click", () => {
    triggerSnapshot();
  });

  // Video Recording
  btnRecord.addEventListener("click", () => {
    soundFX.playClick();
    if (compositor.isRecording) {
      compositor.stopRecording();
      btnRecord.classList.remove("highlight");
      recLabel.textContent = "Record";
    } else {
      compositor.startRecording((blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `FrameVision_Record_${Date.now()}.webm`;
        a.click();
      });
      btnRecord.classList.add("highlight");
      recLabel.textContent = "Stop REC";
    }
  });

  // Gallery Render
  function renderGalleryModal() {
    const snaps = galleryStore.getSnapshots();
    galleryGrid.innerHTML = "";

    if (snaps.length === 0) {
      galleryEmpty.style.display = "flex";
      return;
    }
    galleryEmpty.style.display = "none";

    snaps.forEach((snap) => {
      const item = document.createElement("div");
      item.className = "gallery-item";
      item.innerHTML = `
        <img class="gallery-thumb" src="${snap.dataUrl}" alt="${snap.styleLabel}" />
        <div class="gallery-info">
          <span class="gallery-title">${snap.styleLabel}</span>
          <div class="gallery-actions">
            <button class="btn-sm btn-dl">💾</button>
            <button class="btn-sm btn-del">🗑️</button>
          </div>
        </div>
      `;

      item.querySelector(".btn-dl")?.addEventListener("click", () => {
        const a = document.createElement("a");
        a.href = snap.dataUrl;
        a.download = `FrameVision_${snap.styleId}_${snap.timestamp}.png`;
        a.click();
      });

      item.querySelector(".btn-del")?.addEventListener("click", () => {
        galleryStore.deleteSnapshot(snap.id);
        renderGalleryModal();
        updateGalleryBadge();
      });

      galleryGrid.appendChild(item);
    });
  }

  btnClearGallery.addEventListener("click", () => {
    if (confirm("Clear all saved gallery snapshots?")) {
      galleryStore.clearAll();
      renderGalleryModal();
      updateGalleryBadge();
    }
  });

  const btnFaceSwap = document.getElementById("btn-faceswap") as HTMLButtonElement;
  const faceSwapLabel = document.getElementById("faceswap-label")!;
  let isFaceSwapActive = false;

  btnFaceSwap.addEventListener("click", () => {
    soundFX.playClick();
    isFaceSwapActive = !isFaceSwapActive;
    if (isFaceSwapActive) {
      btnFaceSwap.classList.add("active");
      faceSwapLabel.textContent = "Face Swap ON";
      if (!activeRefImageElement) {
        setReferenceImage("/dummy_anime.jpg", "Anime Dummy Avatar");
      }
    } else {
      btnFaceSwap.classList.remove("active");
      faceSwapLabel.textContent = "Face Swap";
    }
  });

  // Modal Triggers
  btnGallery.addEventListener("click", () => {
    soundFX.playClick();
    renderGalleryModal();
    modalGallery.classList.remove("hidden");
  });

  btnHelp.addEventListener("click", () => {
    soundFX.playClick();
    modalHelp.classList.remove("hidden");
  });

  btnAdjust.addEventListener("click", () => {
    soundFX.playClick();
    modalAdjust.classList.remove("hidden");
  });

  btnSettings.addEventListener("click", () => {
    soundFX.playClick();
    modalSettings.classList.remove("hidden");
  });

  document.querySelectorAll(".modal-close").forEach((btn) => {
    btn.addEventListener("click", () => {
      soundFX.playClick();
      btn.closest(".modal-backdrop")?.classList.add("hidden");
    });
  });

  bannerClose.addEventListener("click", () => {
    gestureBanner.classList.add("hidden");
  });

  // Adjustments Sliders
  function updateAdjustments() {
    adjustments.brightness = parseFloat(sliderBrightness.value);
    adjustments.contrast = parseFloat(sliderContrast.value);
    adjustments.saturation = parseFloat(sliderSaturation.value);

    valBrightness.textContent = sliderBrightness.value;
    valContrast.textContent = sliderContrast.value;
    valSaturation.textContent = sliderSaturation.value;
  }

  [sliderBrightness, sliderContrast, sliderSaturation].forEach((input) => {
    input.addEventListener("input", updateAdjustments);
  });

  btnResetAdjust.addEventListener("click", () => {
    soundFX.playClick();
    sliderBrightness.value = "1.0";
    sliderContrast.value = "1.0";
    sliderSaturation.value = "1.0";
    updateAdjustments();
  });

  function setReferenceImage(src: string, label: string) {
    if (!src) {
      activeRefImageElement = null;
      activeRefImageSrc = "";
      refImgPreviewBox.classList.add("hidden");
      customImageInput.value = "";
      return;
    }

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      activeRefImageElement = img;
      activeRefImageSrc = src;
      refImgPreview.src = src;
      refImgName.textContent = label;
      refImgPreviewBox.classList.remove("hidden");
    };
    img.src = src;
  }

  btnUploadFile.addEventListener("click", () => {
    soundFX.playClick();
    localFileUpload.click();
  });

  localFileUpload.addEventListener("change", () => {
    const file = localFileUpload.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target?.result as string;
        setReferenceImage(dataUrl, file.name);
      };
      reader.readAsDataURL(file);
    }
  });

  btnDummyDisney.addEventListener("click", () => {
    soundFX.playClick();
    setReferenceImage("/dummy_disney.jpg", "Disney 3D Pixar Avatar");
  });

  btnDummyHero.addEventListener("click", () => {
    soundFX.playClick();
    setReferenceImage("/dummy_superhero.jpg", "Superhero Avatar");
  });

  btnDummyAnime.addEventListener("click", () => {
    soundFX.playClick();
    setReferenceImage("/dummy_anime.jpg", "Studio Ghibli Avatar");
  });

  btnDummyCyber.addEventListener("click", () => {
    soundFX.playClick();
    setReferenceImage("/dummy_cyberpunk.jpg", "Cyber Ninja Avatar");
  });

  const btnMainUpload = document.getElementById("btn-main-upload") as HTMLButtonElement;
  const mainFileUpload = document.getElementById("main-file-upload") as HTMLInputElement;
  const btnFitToggle = document.getElementById("btn-fit-toggle") as HTMLButtonElement;
  let stretchToFace = true;

  const btnFaceGrid = document.getElementById("btn-facegrid") as HTMLButtonElement;
  const faceGridLabel = document.getElementById("facegrid-label")!;
  let isFaceGridActive = true;

  btnFaceGrid.addEventListener("click", () => {
    soundFX.playClick();
    isFaceGridActive = !isFaceGridActive;
    if (isFaceGridActive) {
      btnFaceGrid.classList.add("highlight");
      faceGridLabel.textContent = "Face Grid ON";
    } else {
      btnFaceGrid.classList.remove("highlight");
      faceGridLabel.textContent = "Face Grid OFF";
    }
  });

  const btnAvatarGrid = document.getElementById("btn-avatargrid") as HTMLButtonElement;
  const avatarGridLabel = document.getElementById("avatargrid-label")!;
  let isAvatarGridActive = true;

  btnAvatarGrid.addEventListener("click", () => {
    soundFX.playClick();
    isAvatarGridActive = !isAvatarGridActive;
    if (isAvatarGridActive) {
      btnAvatarGrid.classList.add("highlight");
      avatarGridLabel.textContent = "Image Grid ON";
    } else {
      btnAvatarGrid.classList.remove("highlight");
      avatarGridLabel.textContent = "Image Grid OFF";
    }
  });

  const btnInspectImage = document.getElementById("btn-inspect-image") as HTMLButtonElement;
  const modalInspector = document.getElementById("modal-image-inspector") as HTMLDivElement;
  const btnCloseInspector = document.getElementById("btn-close-inspector") as HTMLButtonElement;
  const inspectorCanvas = document.getElementById("inspector-canvas") as HTMLCanvasElement;
  let isInspectorOpen = false;

  if (btnInspectImage && modalInspector && btnCloseInspector) {
    btnInspectImage.addEventListener("click", async () => {
      soundFX.playClick();
      if (!activeRefImageElement) return;
      isInspectorOpen = true;
      modalInspector.classList.remove("hidden");

      const mesh = await faceMeshEngine.detectAvatarMeshAsync(activeRefImageElement);
      renderFullscreenImageInspector(inspectorCanvas, mesh, activeRefImageElement);
    });

    btnCloseInspector.addEventListener("click", () => {
      soundFX.playClick();
      isInspectorOpen = false;
      modalInspector.classList.add("hidden");
    });
  }

  btnMainUpload.addEventListener("click", () => {
    soundFX.playClick();
    mainFileUpload.click();
  });

  mainFileUpload.addEventListener("change", () => {
    const file = mainFileUpload.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target?.result as string;
        setReferenceImage(dataUrl, file.name);
        if (!isFaceSwapActive) {
          isFaceSwapActive = true;
          btnFaceSwap.classList.add("active");
          faceSwapLabel.textContent = "Face Swap ON";
        }
      };
      reader.readAsDataURL(file);
    }
  });

  document.querySelectorAll(".avatar-thumb-btn[data-src]").forEach((btn) => {
    btn.addEventListener("click", () => {
      soundFX.playClick();
      document.querySelectorAll(".avatar-thumb-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const src = btn.getAttribute("data-src")!;
      const label = btn.getAttribute("data-label")!;
      setReferenceImage(src, label);
      if (!isFaceSwapActive) {
        isFaceSwapActive = true;
        btnFaceSwap.classList.add("active");
        faceSwapLabel.textContent = "Face Swap ON";
      }
    });
  });

  btnFitToggle.addEventListener("click", () => {
    soundFX.playClick();
    stretchToFace = !stretchToFace;
    btnFitToggle.textContent = stretchToFace ? "📐 Stretch to Face" : "📐 Natural Fit";
  });

  btnClearImage.addEventListener("click", () => {
    soundFX.playClick();
    setReferenceImage("", "");
  });

  btnApplyPrompt.addEventListener("click", async () => {
    soundFX.playClick();
    const prompt = customPromptInput.value.trim();
    const imgUrl = customImageInput.value.trim() || activeRefImageSrc;
    if (prompt && styleEngine.status === "live") {
      await styleEngine.setPrompt(prompt, imgUrl || undefined);
      alert("Decart AI prompt & reference image updated!");
    }
  });

  // Settings Toggles
  toggleMirror.addEventListener("change", () => {
    isMirroring = toggleMirror.checked;
  });

  toggleSound.addEventListener("change", () => {
    soundFX.setEnabled(toggleSound.checked);
    soundIcon.textContent = toggleSound.checked ? "🔊" : "🔇";
  });

  btnSound.addEventListener("click", () => {
    toggleSound.checked = !toggleSound.checked;
    soundFX.setEnabled(toggleSound.checked);
    soundIcon.textContent = toggleSound.checked ? "🔊" : "🔇";
  });

  // Keyboard Shortcuts (1-9 for presets, Space for Snapshot, Esc to Close)
  window.addEventListener("keydown", (e) => {
    if (document.activeElement?.tagName === "INPUT" || document.activeElement?.tagName === "TEXTAREA") {
      return;
    }

    if (e.code === "Space") {
      e.preventDefault();
      triggerSnapshot();
    } else if (e.code === "Escape") {
      document.querySelectorAll(".modal-backdrop").forEach((m) => m.classList.add("hidden"));
    } else {
      const idx = parseInt(e.key, 10) - 1;
      if (idx >= 0 && idx < STYLE_PRESETS.length) {
        activePreset = STYLE_PRESETS[idx];
        customPromptInput.value = activePreset.prompt;
        renderStyleCards();
        if (activePreset.id !== "normal" && styleEngine.status === "live") {
          styleEngine.setPrompt(activePreset.prompt, activeRefImageSrc || undefined);
        }
      }
    }
  });

  // --- Main Animation & Render Loop ---
  let lastTime = performance.now();
  let frameCount = 0;
  let wasFraming = false;

  function renderLoop(now: number) {
    // FPS Calculation
    frameCount++;
    if (now - lastTime >= 1000) {
      const fps = Math.round((frameCount * 1000) / (now - lastTime));
      fpsCounter.textContent = `${fps} FPS`;
      frameCount = 0;
      lastTime = now;
    }

    // Detect Hands & Compute Live Quad Boundary (Sophia Yang's anatomical algorithm)
    const { hands, quad: liveQuad, presence } = handTracker.update(rawVideo, now, stageWidth, stageHeight);
    currentLiveQuad = liveQuad;

    // Play chime when framing state turns ON
    const isFraming = !!liveQuad;
    if (isFraming && !wasFraming) {
      soundFX.playFrameLock();
    }
    wasFraming = isFraming;

    // 1. Draw Raw Camera Base
    compositor.drawBase(rawVideo, isMirroring);

    // Detect Real-Time User Face & Eye Coordinates (MediaPipe FaceDetector Keypoints)
    const { faceBox, eyeCoords } = faceTracker.update(rawVideo, now, stageWidth, stageHeight);
    const userMesh = faceMeshEngine.updateUserMesh(rawVideo, now, stageWidth, stageHeight);
    const avatarMesh = activeRefImageElement ? faceMeshEngine.getAvatarMesh(activeRefImageElement) : null;

    let userFaceCoords = faceBox;
    if (!userFaceCoords && liveQuad) {
      const minX = Math.min(liveQuad[0].x, liveQuad[1].x, liveQuad[2].x, liveQuad[3].x);
      const maxX = Math.max(liveQuad[0].x, liveQuad[1].x, liveQuad[2].x, liveQuad[3].x);
      const minY = Math.min(liveQuad[0].y, liveQuad[1].y, liveQuad[2].y, liveQuad[3].y);
      const maxY = Math.max(liveQuad[0].y, liveQuad[1].y, liveQuad[2].y, liveQuad[3].y);
      const qw = maxX - minX;
      const qh = maxY - minY;
      userFaceCoords = {
        x: minX,
        y: minY,
        w: qw,
        h: qh,
        cx: minX + qw / 2,
        cy: minY + qh * 0.48,
      };
    }

    // 2. Draw Framed Live Preview (Decart AI or Procedural Shader)
    const isNormalMode = activePreset.id === "normal";
    if (liveQuad && presence > 0.01) {
      if (isNormalMode) {
        compositor.drawLivePreview(liveQuad, rawVideo, false, "normal", adjustments, isMirroring);
      } else {
        compositor.drawLivePreview(
          liveQuad,
          styledVideo,
          usingFallback,
          activePreset.fallbackType,
          adjustments,
          isMirroring,
          activeRefImageElement,
          isFaceSwapActive,
          userFaceCoords,
          eyeCoords,
          userMesh,
          avatarMesh
        );
      }
    }

    // 3. Draw HUD Frame Outline, Fingertip Markers, and Visual Face Mesh Grid
    const ctx = compositor.context;
    const outlineColor = isNormalMode
      ? OUTLINE_COLOR_NORMAL
      : usingFallback
      ? OUTLINE_COLOR_FALLBACK
      : OUTLINE_COLOR_LIVE_STYLE;

    if (isFaceGridActive) {
      drawFaceMeshVisualizer(ctx, userMesh, eyeCoords);
    }

    if (isAvatarGridActive && isFaceSwapActive) {
      drawAvatarMeshVisualizer(ctx, avatarMesh, activeRefImageElement);
    }

    if (isInspectorOpen && activeRefImageElement) {
      renderFullscreenImageInspector(inspectorCanvas, avatarMesh, activeRefImageElement);
    }

    drawFrameOutline(ctx, liveQuad, outlineColor, activePreset.label, presence);
    drawFingertipMarkers(ctx, hands);

    requestAnimationFrame(renderLoop);
  }

  requestAnimationFrame(renderLoop);
}

main().catch((err) => {
  console.error("FrameVision Main Loop Error:", err);
});
