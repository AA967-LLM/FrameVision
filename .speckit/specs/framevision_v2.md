# Feature Specification: FrameVision V2 - Ultimate Real-time Hand-Framed AI Art Experience

## User Stories & Objectives
1. **As a user**, I want to hold up my hands in an 'L' frame shape to instantly crop and transform that portion of the live webcam feed into a stunning artistic style.
2. **As a user**, I want a rich set of artwork presets (Anime, Cyberpunk, Oil Painting, Pencil Sketch, Watercolor, Pop Art Halftone, Film Noir, Pixel Art, Claymation, Matrix, Synthwave) that look distinct and beautiful both online (via Decart AI) and offline (via local real-time Canvas shader filters).
3. **As a user**, I want to capture snapshots and short video clips of my framed artwork, view them in a gallery, and download them.
4. **As a user**, I want a futuristic, glassmorphic HUD user interface complete with live stats (FPS, resolution, connection status), gesture calibration help, sound effects, camera selectors, and custom prompt options.

## Core Component Architecture
- `src/config/types.ts`: Extended types for presets, snapshots, audio, camera options, shader settings.
- `src/config/constants.ts`: Expanded style configuration, preset definitions, default options.
- `src/tracking/handTracker.ts`: Hand tracking with gesture state, smoothing, distance calculation.
- `src/styling/styleEngine.ts`: Decart AI Realtime API integration with status callbacks.
- `src/rendering/proFilterEngine.ts`: Advanced Canvas 2D image processing filters for offline/fallback mode (Sobel edges, Halftone, Pixelation, Dual-tone Chromatic Aberration, Color Quantization, Grain, Posterization).
- `src/rendering/compositor.ts`: Multi-layer compositor with support for mirroring, custom filters, snapshot generation, video recording.
- `src/rendering/frameOverlay.ts`: Glowing HUD corner brackets, dotted quad outlines, fingertip pulse markers, crosshairs.
- `src/audio/soundFX.ts`: Web Audio API sound synthesizer for clicks, snap shutter, frame detect chime, connection status sounds.
- `src/gallery/galleryStore.ts`: Snapshot storage (IndexedDB / localStorage) with download/delete capabilities.
- `src/ui/`: UI components & modals (Toolbar, Gallery Modal, Help Modal, Custom Style Modal).
