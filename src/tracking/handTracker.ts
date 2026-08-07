import { HandLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import { GESTURE } from "../config/constants";
import type { HandFrameState, Vec2, Handedness } from "../config/types";

type LandmarkPoint = { x: number; y: number };

const WRIST = 0;
const THUMB_TIP = 4;
const THUMB_IP = 3;
const INDEX_TIP = 8;
const INDEX_PIP = 6;

function dist(a: LandmarkPoint, b: LandmarkPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Wraps MediaPipe's HandLandmarker and derives, per hand: the thumb/index
 * fingertip positions (the frame's corner points) and whether this hand is
 * currently "framing" (thumb + index extended, Sophia's original gesture).
 */
export class HandTracker {
  private landmarker: HandLandmarker | null = null;
  private states = new Map<Handedness, HandFrameState>();
  private pendingFraming = new Map<Handedness, { value: boolean; sinceMs: number }>();

  async init() {
    const vision = await FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
    );
    this.landmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath:
          "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
        delegate: "GPU",
      },
      runningMode: "VIDEO",
      numHands: 2,
    });
  }

  update(video: HTMLVideoElement, timestampMs: number, canvasWidth: number, canvasHeight: number): HandFrameState[] {
    if (!this.landmarker) return [];

    const result = this.landmarker.detectForVideo(video, timestampMs);
    const seen = new Set<Handedness>();

    for (let i = 0; i < result.landmarks.length; i++) {
      const raw = result.landmarks[i];
      const handedness = result.handedness[i]?.[0]?.categoryName as Handedness | undefined;
      if (!handedness) continue;

      const wrist = raw[WRIST];
      const isThumbExtended = dist(raw[THUMB_TIP], wrist) > dist(raw[THUMB_IP], wrist) * GESTURE.THUMB_EXTENDED_RATIO;
      const isIndexExtended = dist(raw[INDEX_TIP], wrist) > dist(raw[INDEX_PIP], wrist) * GESTURE.EXTENDED_RATIO;
      const rawFraming = isThumbExtended && isIndexExtended;
      const isFraming = this.debounceFraming(handedness, rawFraming, timestampMs);

      const toScreen = (p: LandmarkPoint): Vec2 => ({ x: (1 - p.x) * canvasWidth, y: p.y * canvasHeight }); // mirrored

      this.states.set(handedness, {
        handedness,
        present: true,
        thumbTip: toScreen(raw[THUMB_TIP]),
        indexTip: toScreen(raw[INDEX_TIP]),
        isFraming,
      });
      seen.add(handedness);
    }

    for (const [handedness, state] of this.states) {
      if (!seen.has(handedness)) {
        this.states.set(handedness, { ...state, present: false, thumbTip: null, indexTip: null, isFraming: false });
      }
    }

    return Array.from(this.states.values());
  }

  private debounceFraming(handedness: Handedness, rawValue: boolean, nowMs: number): boolean {
    const pending = this.pendingFraming.get(handedness);
    const stable = this.states.get(handedness)?.isFraming ?? false;

    if (!pending || pending.value !== rawValue) {
      this.pendingFraming.set(handedness, { value: rawValue, sinceMs: nowMs });
      return stable; // keep showing the last stable value until the new one holds long enough
    }

    const heldFor = nowMs - pending.sinceMs;
    // debounce only the "turning off" direction — becoming true should feel
    // instant, but a brief single-frame dropout shouldn't collapse the frame
    if (rawValue || heldFor >= GESTURE.FRAMING_DROP_DEBOUNCE_MS) {
      return rawValue;
    }
    return stable;
  }
}
