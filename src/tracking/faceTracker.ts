import { FaceDetector, FilesetResolver } from "@mediapipe/tasks-vision";
import { normalizedToCoverStagePixel } from "./faceMeshEngine";

export interface FaceBox {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

export interface EyeCoords {
  leftEye: { x: number; y: number };
  rightEye: { x: number; y: number };
  eyeCenter: { x: number; y: number };
  eyeDistance: number;
  eyeAngle: number;
}

/**
 * Real-Time MediaPipe Face & Eye Keypoint Tracker with Cover-Crop Matrix.
 */
export class FaceTracker {
  private detector: FaceDetector | null = null;
  public faceBox: FaceBox | null = null;
  public eyeCoords: EyeCoords | null = null;
  public isDetected: boolean = false;

  async init() {
    try {
      const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
      );
      try {
        this.detector = await FaceDetector.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite",
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          minDetectionConfidence: 0.35,
        });
      } catch (gpuErr) {
        console.warn("FaceDetector GPU delegate failed, falling back to CPU:", gpuErr);
        this.detector = await FaceDetector.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite",
            delegate: "CPU",
          },
          runningMode: "VIDEO",
          minDetectionConfidence: 0.35,
        });
      }
    } catch (err) {
      console.error("FaceTracker init error:", err);
    }
  }

  update(
    video: HTMLVideoElement,
    timestampMs: number,
    stageWidth: number,
    stageHeight: number
  ): { faceBox: FaceBox | null; eyeCoords: EyeCoords | null } {
    if (!this.detector || video.readyState < 2) {
      return { faceBox: null, eyeCoords: null };
    }

    try {
      const result = this.detector.detectForVideo(video, timestampMs);
      if (result && result.detections && result.detections.length > 0) {
        const det = result.detections[0];
        const bbox = det.boundingBox;
        const vW = video.videoWidth || 640;
        const vH = video.videoHeight || 480;

        if (bbox) {
          const normX = bbox.originX / vW;
          const normY = bbox.originY / vH;
          const normW = bbox.width / vW;
          const normH = bbox.height / vH;

          // Convert origin & dimensions using Cover-Crop Transformation Matrix
          const topLeft = normalizedToCoverStagePixel(normX + normW, normY, vW, vH, stageWidth, stageHeight, false);
          const bottomRight = normalizedToCoverStagePixel(normX, normY + normH, vW, vH, stageWidth, stageHeight, false);

          const screenX = Math.min(topLeft.x, bottomRight.x);
          const screenY = Math.min(topLeft.y, bottomRight.y);
          const screenW = Math.abs(bottomRight.x - topLeft.x);
          const screenH = Math.abs(bottomRight.y - topLeft.y);

          const padW = screenW * 0.25;
          const padH = screenH * 0.35;

          const fx = Math.max(0, screenX - padW / 2);
          const fy = Math.max(0, screenY - padH * 0.4);
          const fw = screenW + padW;
          const fh = screenH + padH;

          this.faceBox = {
            x: fx,
            y: fy,
            w: fw,
            h: fh,
            cx: fx + fw / 2,
            cy: fy + fh / 2,
          };

          // Extract Eye Keypoints with Cover-Crop Matrix
          if (det.keypoints && det.keypoints.length >= 2) {
            const kp0 = det.keypoints[0];
            const kp1 = det.keypoints[1];

            const eye0 = normalizedToCoverStagePixel(kp0.x, kp0.y, vW, vH, stageWidth, stageHeight, true);
            const eye1 = normalizedToCoverStagePixel(kp1.x, kp1.y, vW, vH, stageWidth, stageHeight, true);

            const eyeLeft = eye0.x < eye1.x ? eye0 : eye1;
            const eyeRight = eye0.x < eye1.x ? eye1 : eye0;

            const cx = (eyeLeft.x + eyeRight.x) / 2;
            const cy = (eyeLeft.y + eyeRight.y) / 2;
            const dist = Math.hypot(eyeRight.x - eyeLeft.x, eyeRight.y - eyeLeft.y);
            const angle = Math.atan2(eyeRight.y - eyeLeft.y, eyeRight.x - eyeLeft.x);

            this.eyeCoords = {
              leftEye: eyeLeft,
              rightEye: eyeRight,
              eyeCenter: { x: cx, y: cy },
              eyeDistance: dist,
              eyeAngle: angle,
            };
          }

          this.isDetected = true;
          return { faceBox: this.faceBox, eyeCoords: this.eyeCoords };
        }
      }
    } catch (e) {
      console.warn("Face/Eye detection frame error:", e);
    }

    this.isDetected = false;
    return { faceBox: null, eyeCoords: null };
  }
}

export const faceTracker = new FaceTracker();
