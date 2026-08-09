# FrameVision Constitution

## 1. Project Overview
FrameVision is a real-time, hand-tracked live AI style transfer web application. Users form a frame with their fingers (thumb and index of both hands) and watch a live stylized window follow their movements in real-time.

## 2. Technical Guardrails & Standards
- **Framework & Build**: Vite + TypeScript (ESNext, strict type checks).
- **Styling**: Vanilla CSS with modern glassmorphism, responsive CSS grid/flexbox, custom animations, custom properties.
- **Hand Tracking**: MediaPipe Vision HandLandmarker (GPU accelerated).
- **AI Streaming**: Decart AI Realtime SDK `@decartai/sdk` for live video-to-video style streaming.
- **Fallback Engine**: Multi-pass Canvas 2D / WebGL real-time image processing for offline/no-key usage.
- **Audio System**: Web Audio API synthesized sound feedback (zero external audio files required).

## 3. UI/UX Principles
- Dark, ambient, glassmorphic UI with glowing HUD elements.
- Instant feedback: high FPS hand-tracking visual markers, bounding quad outline, state indicators.
- Non-intrusive controls: sleek auto-hiding floating panels with micro-animations.
- Mobile-friendly and responsive.
