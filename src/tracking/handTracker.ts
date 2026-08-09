import { HandLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import type { HandFrameState, Quad, Vec2 } from "../config/types";
import { polygonArea } from "../frames/quadGeometry";
import { normalizedToCoverStagePixel } from "./faceMeshEngine";

export interface LandmarkPoint {
  x: number;
  y: number;
  z: number;
}

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

const THUMB_TIP = 4;
const INDEX_TIP = 8;
const WRIST = 0;
const MIDDLE_MCP = 9;

const LERP_SMOOTH_FACTOR = 0.35;
const MAX_LOST_FRAMES = 12;
const JUMP_CONFIRM_FRAMES = 4;

/**
 * Sophia Yang's Hand Tracker Engine with Cover-Crop Stage Coordinate Space Mapping.
 */
export class HandTracker {
  private landmarker: HandLandmarker | null = null;
  private corners: Quad | null = null; // Smoothed quad corners
  private presence: number = 0;
  private lostFrames: number = 0;
  private jumpFrames: number = 0;
  private frameActive: boolean = false;
  private isDemoMode: boolean = false;

  constructor() {
    const urlParams = new URLSearchParams(window.location.search);
    this.isDemoMode = urlParams.has("demo");
  }

  async init() {
    if (this.isDemoMode) {
      console.log("HandTracker running in ?demo simulated mode");
      return;
    }

    try {
      const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
      );
      try {
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          numHands: 2,
          minHandDetectionConfidence: 0.4,
          minHandPresenceConfidence: 0.4,
          minTrackingConfidence: 0.4,
        });
      } catch (gpuErr) {
        console.warn("HandLandmarker GPU delegate failed, falling back to CPU:", gpuErr);
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
            delegate: "CPU",
          },
          runningMode: "VIDEO",
          numHands: 2,
          minHandDetectionConfidence: 0.4,
          minHandPresenceConfidence: 0.4,
          minTrackingConfidence: 0.4,
        });
      }
    } catch (err) {
      console.error("HandTracker init error:", err);
    }
  }

  update(
    video: HTMLVideoElement,
    timestampMs: number,
    canvasWidth: number,
    canvasHeight: number
  ): { hands: HandFrameState[]; quad: Quad | null; presence: number } {
    let landmarks: LandmarkPoint[][] = [];

    if (this.isDemoMode) {
      landmarks = this.generateFakeHands(timestampMs / 1000);
    } else if (this.landmarker && video.readyState >= 2) {
      try {
        const result = this.landmarker.detectForVideo(video, timestampMs);
        if (result && result.landmarks) {
          landmarks = result.landmarks;
        }
      } catch (err) {
        console.warn("Frame detection error:", err);
      }
    }

    const vW = video.videoWidth || 640;
    const vH = video.videoHeight || 480;

    // Convert hand landmark to pixel-accurate cover-crop stage coordinate space (matching faceMeshEngine)
    const toPixel = (lm: LandmarkPoint): Vec2 =>
      normalizedToCoverStagePixel(lm.x, lm.y, vW, vH, canvasWidth, canvasHeight, true);

    const handStates: HandFrameState[] = landmarks.map((raw, idx) => ({
      handedness: idx === 0 ? "Left" : "Right",
      present: true,
      thumbTip: toPixel(raw[THUMB_TIP]),
      indexTip: toPixel(raw[INDEX_TIP]),
      isFraming: this.frameActive,
    }));

    // Compute raw target quad if exactly 2 hands detected
    let targetQuad: Quad | null = null;
    if (landmarks.length === 2) {
      targetQuad = this.computeAnatomicalQuad(landmarks, toPixel, canvasWidth, canvasHeight);
    }

    // Velocity-adaptive smoothing + dropout hold + teleport rejection logic
    if (targetQuad) {
      if (!this.corners) {
        this.lostFrames = 0;
        this.frameActive = true;
        this.jumpFrames = 0;
        this.corners = targetQuad;
        this.presence = Math.min(1, this.presence + 0.12);
      } else {
        const moved =
          targetQuad.reduce((s, p, i) => s + dist(p, this.corners![i]), 0) / 4;

        if (moved > canvasWidth * 0.3 && ++this.jumpFrames < JUMP_CONFIRM_FRAMES) {
          if (++this.lostFrames > MAX_LOST_FRAMES) {
            this.presence = Math.max(0, this.presence - 0.05);
          }
        } else {
          this.lostFrames = 0;
          this.frameActive = true;
          this.jumpFrames = 0;

          const adaptiveAlpha = Math.min(0.8, LERP_SMOOTH_FACTOR + moved / 120);

          this.corners = this.corners.map((prev, i) => ({
            x: prev.x + (targetQuad![i].x - prev.x) * adaptiveAlpha,
            y: prev.y + (targetQuad![i].y - prev.y) * adaptiveAlpha,
          })) as Quad;

          this.presence = Math.min(1, this.presence + 0.15);
        }
      }
    } else {
      if (++this.lostFrames > MAX_LOST_FRAMES) {
        this.frameActive = false;
        this.corners = null;
        this.presence = Math.max(0, this.presence - 0.08);
      }
    }

    return {
      hands: handStates,
      quad: this.corners,
      presence: this.presence,
    };
  }

  private computeAnatomicalQuad(
    landmarks: LandmarkPoint[][],
    toPixel: (lm: LandmarkPoint) => Vec2,
    canvasWidth: number,
    canvasHeight: number
  ): Quad | null {
    const h0 = landmarks[0];
    const h1 = landmarks[1];

    const p0 = {
      index: toPixel(h0[INDEX_TIP]),
      thumb: toPixel(h0[THUMB_TIP]),
      wrist: toPixel(h0[WRIST]),
      mcp: toPixel(h0[MIDDLE_MCP]),
    };
    const p1 = {
      index: toPixel(h1[INDEX_TIP]),
      thumb: toPixel(h1[THUMB_TIP]),
      wrist: toPixel(h1[WRIST]),
      mcp: toPixel(h1[MIDDLE_MCP]),
    };

    const leftHand = p0.index.x < p1.index.x ? p0 : p1;
    const rightHand = p0.index.x < p1.index.x ? p1 : p0;

    const indexDist = dist(leftHand.index, rightHand.index);
    const thumbDist = dist(leftHand.thumb, rightHand.thumb);
    const minSpan = Math.min(canvasWidth, canvasHeight) * 0.05;

    if (indexDist < minSpan && thumbDist < minSpan) {
      return null;
    }

    const pts: Quad = [leftHand.index, rightHand.index, rightHand.thumb, leftHand.thumb];

    const minAreaRatio = this.frameActive ? 0.0005 : 0.005;
    if (polygonArea(pts) < canvasWidth * canvasHeight * minAreaRatio) {
      return null;
    }

    return pts;
  }

  private generateFakeHands(t: number): LandmarkPoint[][] {
    const cx = 0.5 + Math.sin(t * 0.8) * 0.15;
    const cy = 0.5 + Math.cos(t * 0.6) * 0.1;
    const size = 0.2 + Math.sin(t * 1.2) * 0.04;

    const leftWrist = { x: cx - size, y: cy + size, z: 0 };
    const leftIndex = { x: cx - size, y: cy - size, z: 0 };
    const leftThumb = { x: cx - size * 0.2, y: cy + size, z: 0 };
    const leftMiddle = { x: cx - size, y: cy, z: 0 };

    const rightWrist = { x: cx + size, y: cy + size, z: 0 };
    const rightIndex = { x: cx + size, y: cy - size, z: 0 };
    const rightThumb = { x: cx + size * 0.2, y: cy + size, z: 0 };
    const rightMiddle = { x: cx + size, y: cy, z: 0 };

    const fakeLeft: LandmarkPoint[] = new Array(21).fill(leftWrist);
    fakeLeft[WRIST] = leftWrist;
    fakeLeft[INDEX_TIP] = leftIndex;
    fakeLeft[THUMB_TIP] = leftThumb;
    fakeLeft[MIDDLE_MCP] = leftMiddle;

    const fakeRight: LandmarkPoint[] = new Array(21).fill(rightWrist);
    fakeRight[WRIST] = rightWrist;
    fakeRight[INDEX_TIP] = rightIndex;
    fakeRight[THUMB_TIP] = rightThumb;
    fakeRight[MIDDLE_MCP] = rightMiddle;

    return [fakeLeft, fakeRight];
  }
}

export const handTracker = new HandTracker();
