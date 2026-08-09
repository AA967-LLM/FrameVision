# 🖼️ FrameVision

**FrameVision** is a real-time, hand-tracked magic viewport and pupil-locked AI face swap web application built with MediaPipe Tasks Vision, HTML5 Canvas, and WebGL.

> 🌟 **Attribution & Credit**: The 2-hand anatomical framing quad gesture concept ("L" finger frame) and fingertip tracking geometry are inspired by and credited to **Sophia Yang** ([`sophiamyang/finger-frame-effect-lucy`](https://github.com/sophiamyang/finger-frame-effect-lucy)).

---

## ⚡ Quick Start

```bash
# Install dependencies
npm install

# Start local dev server
npm run dev

# Build production bundle
npm run build
```

Open `http://localhost:5173/FrameVision/` in your browser and grant webcam permissions.

---

## 📐 Key Features & Architecture

* **4-Point Hand Framing Quad**: Form an "L" shape with both hands to create an active magic viewport window.
* **MediaPipe 478-Point Face Mesh & Iris Refinement**: Dense 3D face landmarker with explicit iris centroid extraction (`468–472` Left Iris, `473–477` Right Iris).
* **Cover-Crop Aspect Ratio Transformation Matrix**: Converts raw camera coordinates `[0, 1]` to 16:9 stage space with zero aspect ratio drift.
* **2D Similarity Transformation Matrix**: Aligns avatar photo eyes $a_L, a_R$ directly to real eyes $u_L, u_R$ with 0 nostril offset.
* **Decoupled One Euro Filter**: Smooths live 60 FPS webcam tracking, explicitly bypassed for static avatar images to eliminate filter contamination.
* **Front & Center Image Mesh Inspector**: Interactive modal inspecting MediaPipe landmark tracking on uploaded photos.

---

## 🛡️ Security & Virus Scan Audit Report

* **NPM Audit**: `0 vulnerabilities`
* **Data Privacy**: 100% Client-Side WebGL execution. **Zero webcam video frames or images are ever transmitted to any external server.**
* **Local WebGL/WASM Processing**: Fully functional offline.

---

## 📖 Technical Guide

For detailed mathematical formulas and implementation details, see [**`guide.html`**](guide.html).

---

## 📄 License & Credits

* Gesture concept inspired by [sophiamyang/finger-frame-effect-lucy](https://github.com/sophiamyang/finger-frame-effect-lucy).
* MIT License.
