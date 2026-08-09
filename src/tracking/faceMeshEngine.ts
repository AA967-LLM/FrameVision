import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import { computeCoverRect } from "../rendering/coverRect";

export interface Landmark2D {
  x: number;
  y: number;
}

export interface PreciseEyeLandmarks {
  leftEyeCenter: Landmark2D;
  rightEyeCenter: Landmark2D;
  leftIrisCenter: Landmark2D;
  rightIrisCenter: Landmark2D;
  eyeAnchor: Landmark2D;
  noseTip: Landmark2D;
  nostrils: Landmark2D;
  mouthCenter: Landmark2D;
  chin: Landmark2D;
  forehead: Landmark2D;
  leftCheek: Landmark2D;
  rightCheek: Landmark2D;
  eyeDistance: number;
  eyeAngle: number;
  faceWidth: number;
  faceHeight: number;
}

/**
 * One Euro Filter for smooth temporal jitter reduction.
 */
class OneEuroFilter {
  private xPrev: number | null = null;
  private dxPrev: number = 0;

  filter(x: number, alpha: number = 0.35): number {
    if (this.xPrev === null) {
      this.xPrev = x;
      return x;
    }
    const dx = x - this.xPrev;
    const edx = alpha * dx + (1 - alpha) * this.dxPrev;
    this.dxPrev = edx;

    const filtered = alpha * x + (1 - alpha) * this.xPrev;
    this.xPrev = filtered;
    return filtered;
  }
}

class LandmarkSmoother {
  private filters: Map<string, OneEuroFilter> = new Map();

  smoothPoint(key: string, pt: Landmark2D): Landmark2D {
    if (!this.filters.has(`${key}_x`)) {
      this.filters.set(`${key}_x`, new OneEuroFilter());
      this.filters.set(`${key}_y`, new OneEuroFilter());
    }
    const fx = this.filters.get(`${key}_x`)!.filter(pt.x, 0.4);
    const fy = this.filters.get(`${key}_y`)!.filter(pt.y, 0.4);
    return { x: fx, y: fy };
  }
}

/**
 * Cover-Crop Pixel Transformation Engine.
 * Converts raw normalized MediaPipe coordinates [0, 1] into pixel-accurate screen stage coordinates
 * by applying CSS object-fit: cover aspect-ratio crop matrix math.
 */
export function normalizedToCoverStagePixel(
  normX: number,
  normY: number,
  videoWidth: number,
  videoHeight: number,
  stageWidth: number,
  stageHeight: number,
  isMirrored: boolean = true
): Landmark2D {
  const vW = videoWidth || 640;
  const vH = videoHeight || 480;
  const sW = stageWidth || 1920;
  const sH = stageHeight || 1080;

  const crop = computeCoverRect(vW, vH, sW, sH);

  // Mirror X if camera is mirrored
  const targetNormX = isMirrored ? 1 - normX : normX;

  const rawVx = targetNormX * vW;
  const rawVy = normY * vH;

  const cropVx = rawVx - crop.sx;
  const cropVy = rawVy - crop.sy;

  const screenX = (cropVx / crop.sw) * sW;
  const screenY = (cropVy / crop.sh) * sH;

  return { x: screenX, y: screenY };
}

/**
 * High-Precision MediaPipe Face Landmarker Engine with Dynamic Uploaded Image Detection.
 */
export class FaceMeshEngine {
  private landmarker: FaceLandmarker | null = null;
  public userMesh: PreciseEyeLandmarks | null = null;
  private avatarMeshCache: Map<string, PreciseEyeLandmarks> = new Map();
  private avatarDetectionPromises: Map<string, Promise<PreciseEyeLandmarks>> = new Map();
  private smoother = new LandmarkSmoother();
  private claheCanvas: HTMLCanvasElement = document.createElement("canvas");
  private claheCtx: CanvasRenderingContext2D = this.claheCanvas.getContext("2d", { willReadFrequently: true })!;

  async init() {
    try {
      const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
      );
      try {
        this.landmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          numFaces: 1,
          minFaceDetectionConfidence: 0.3,
          minFacePresenceConfidence: 0.3,
        });
      } catch (gpuErr) {
        console.warn("FaceLandmarker GPU delegate failed, falling back to CPU:", gpuErr);
        this.landmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
            delegate: "CPU",
          },
          runningMode: "VIDEO",
          numFaces: 1,
          minFaceDetectionConfidence: 0.3,
          minFacePresenceConfidence: 0.3,
        });
      }
    } catch (err) {
      console.error("FaceMeshEngine init error:", err);
    }
  }

  private applyCLAHEPreprocessing(video: HTMLVideoElement): HTMLCanvasElement {
    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 480;

    if (this.claheCanvas.width !== vw || this.claheCanvas.height !== vh) {
      this.claheCanvas.width = vw;
      this.claheCanvas.height = vh;
    }

    this.claheCtx.filter = "contrast(1.35) brightness(1.1) saturate(1.1)";
    this.claheCtx.drawImage(video, 0, 0, vw, vh);
    this.claheCtx.filter = "none";

    return this.claheCanvas;
  }

  /** Compute pixel-accurate landmarks using Cover-Crop Transformation Matrix */
  private computePreciseLandmarks(
    landmarks: { x: number; y: number; z: number }[],
    videoWidth: number,
    videoHeight: number,
    stageWidth: number,
    stageHeight: number,
    isMirrored: boolean = true,
    enableSmoothing: boolean = true
  ): PreciseEyeLandmarks {
    const p = (idx: number): Landmark2D => {
      const lm = landmarks[idx];
      if (!lm) return { x: stageWidth * 0.5, y: stageHeight * 0.5 };
      return normalizedToCoverStagePixel(lm.x, lm.y, videoWidth, videoHeight, stageWidth, stageHeight, isMirrored);
    };

    // Iris indices (468–472 left, 473–477 right)
    let leftIrisCenter: Landmark2D;
    let rightIrisCenter: Landmark2D;

    if (landmarks.length >= 478) {
      const leftIrisIndices = [468, 469, 470, 471, 472];
      const rightIrisIndices = [473, 474, 475, 476, 477];

      let lx = 0, ly = 0;
      leftIrisIndices.forEach((idx) => { const pt = p(idx); lx += pt.x; ly += pt.y; });
      leftIrisCenter = { x: lx / 5, y: ly / 5 };

      let rx = 0, ry = 0;
      rightIrisIndices.forEach((idx) => { const pt = p(idx); rx += pt.x; ry += pt.y; });
      rightIrisCenter = { x: rx / 5, y: ry / 5 };
    } else {
      const l33 = p(33), l133 = p(133), r263 = p(263), r362 = p(362);
      leftIrisCenter = { x: (l33.x + l133.x) / 2, y: (l33.y + l133.y) / 2 };
      rightIrisCenter = { x: (r263.x + r362.x) / 2, y: (r263.y + r362.y) / 2 };
    }

    // Explicitly decoupled temporal filter parameter (enableSmoothing)
    const sLeftIris = enableSmoothing ? this.smoother.smoothPoint("leftIris", leftIrisCenter) : leftIrisCenter;
    const sRightIris = enableSmoothing ? this.smoother.smoothPoint("rightIris", rightIrisCenter) : rightIrisCenter;

    const noseTip = enableSmoothing ? this.smoother.smoothPoint("noseTip", p(1)) : p(1);
    const nostrils = enableSmoothing ? this.smoother.smoothPoint("nostrils", p(2)) : p(2);
    const mouthCenter = enableSmoothing ? this.smoother.smoothPoint("mouthCenter", p(13)) : p(13);
    const chin = enableSmoothing ? this.smoother.smoothPoint("chin", p(152)) : p(152);
    const forehead = enableSmoothing ? this.smoother.smoothPoint("forehead", p(10)) : p(10);
    const leftCheek = enableSmoothing ? this.smoother.smoothPoint("leftCheek", p(234)) : p(234);
    const rightCheek = enableSmoothing ? this.smoother.smoothPoint("rightCheek", p(454)) : p(454);

    const eyeAnchor: Landmark2D = {
      x: (sLeftIris.x + sRightIris.x) / 2,
      y: (sLeftIris.y + sRightIris.y) / 2,
    };

    const screenLeftEye = sLeftIris.x < sRightIris.x ? sLeftIris : sRightIris;
    const screenRightEye = sLeftIris.x < sRightIris.x ? sRightIris : sLeftIris;

    const eyeDist = Math.hypot(screenRightEye.x - screenLeftEye.x, screenRightEye.y - screenLeftEye.y);
    const eyeAngle = Math.atan2(screenRightEye.y - screenLeftEye.y, screenRightEye.x - screenLeftEye.x);

    const faceW = Math.hypot(rightCheek.x - leftCheek.x, rightCheek.y - leftCheek.y);
    const faceH = Math.hypot(chin.y - forehead.y, chin.x - forehead.x);

    return {
      leftEyeCenter: sLeftIris,
      rightEyeCenter: sRightIris,
      leftIrisCenter: sLeftIris,
      rightIrisCenter: sRightIris,
      eyeAnchor,
      noseTip,
      nostrils,
      mouthCenter,
      chin,
      forehead,
      leftCheek,
      rightCheek,
      eyeDistance: Math.max(10, eyeDist),
      eyeAngle,
      faceWidth: Math.max(20, faceW),
      faceHeight: Math.max(20, faceH),
    };
  }

  /**
   * Tracks user webcam facial landmarks
   */
  updateUserMesh(
    video: HTMLVideoElement,
    timestampMs: number,
    stageWidth: number,
    stageHeight: number
  ): PreciseEyeLandmarks | null {
    if (!this.landmarker || video.readyState < 2) return null;

    try {
      const claheFrame = this.applyCLAHEPreprocessing(video);
      const result = this.landmarker.detectForVideo(claheFrame, timestampMs);

      if (result && result.faceLandmarks && result.faceLandmarks.length > 0) {
        const raw = result.faceLandmarks[0];
        const vW = video.videoWidth || 640;
        const vH = video.videoHeight || 480;
        this.userMesh = this.computePreciseLandmarks(raw, vW, vH, stageWidth, stageHeight, true);
        return this.userMesh;
      }
    } catch (e) {
      console.warn("User FaceMesh tracking frame error:", e);
    }
    return null;
  }

  /**
   * Runs MediaPipe face tracking on an uploaded avatar image to compute its exact eye landmarks
   */
  async detectAvatarMeshAsync(img: HTMLImageElement | HTMLCanvasElement): Promise<PreciseEyeLandmarks> {
    const key = img instanceof HTMLImageElement ? img.src : "canvas";
    if (this.avatarMeshCache.has(key)) {
      return this.avatarMeshCache.get(key)!;
    }

    if (this.avatarDetectionPromises.has(key)) {
      return this.avatarDetectionPromises.get(key)!;
    }

    const promise = (async () => {
      const sw = (img as HTMLImageElement).naturalWidth || img.width || 500;
      const sh = (img as HTMLImageElement).naturalHeight || img.height || 500;

      // Default fallback grid if landmark detection fails
      const fallbackMesh: PreciseEyeLandmarks = {
        leftEyeCenter: { x: sw * 0.38, y: sh * 0.35 },
        rightEyeCenter: { x: sw * 0.62, y: sh * 0.35 },
        leftIrisCenter: { x: sw * 0.38, y: sh * 0.35 },
        rightIrisCenter: { x: sw * 0.62, y: sh * 0.35 },
        eyeAnchor: { x: sw * 0.50, y: sh * 0.35 },
        noseTip: { x: sw * 0.50, y: sh * 0.50 },
        nostrils: { x: sw * 0.50, y: sh * 0.56 },
        mouthCenter: { x: sw * 0.50, y: sh * 0.66 },
        chin: { x: sw * 0.50, y: sh * 0.88 },
        forehead: { x: sw * 0.50, y: sh * 0.10 },
        leftCheek: { x: sw * 0.18, y: sh * 0.50 },
        rightCheek: { x: sw * 0.82, y: sh * 0.50 },
        eyeDistance: sw * 0.24,
        eyeAngle: 0,
        faceWidth: sw * 0.64,
        faceHeight: sh * 0.78,
      };

      if (!this.landmarker) {
        this.avatarMeshCache.set(key, fallbackMesh);
        return fallbackMesh;
      }

      try {
        // Draw image onto offscreen canvas for MediaPipe detection
        const tempCanvas = document.createElement("canvas");
        tempCanvas.width = sw;
        tempCanvas.height = sh;
        const ctx = tempCanvas.getContext("2d")!;
        ctx.drawImage(img, 0, 0, sw, sh);

        const result = this.landmarker.detect(tempCanvas);
        if (result && result.faceLandmarks && result.faceLandmarks.length > 0) {
          const raw = result.faceLandmarks[0];
          // Unmirrored X coordinates for avatar photo space (isMirrored = false, enableSmoothing = false)
          const avatarMesh = this.computePreciseLandmarks(raw, sw, sh, sw, sh, false, false);
          this.avatarMeshCache.set(key, avatarMesh);
          return avatarMesh;
        }
      } catch (err) {
        console.warn("Avatar image FaceLandmarker detection notice:", err);
      }

      this.avatarMeshCache.set(key, fallbackMesh);
      return fallbackMesh;
    })();

    this.avatarDetectionPromises.set(key, promise);
    return promise;
  }

  /** Sync accessor for avatar mesh (returns cached or fallback) */
  getAvatarMesh(img: HTMLImageElement | HTMLCanvasElement): PreciseEyeLandmarks {
    const key = img instanceof HTMLImageElement ? img.src : "canvas";
    if (this.avatarMeshCache.has(key)) {
      return this.avatarMeshCache.get(key)!;
    }
    // Trigger async detection in background
    this.detectAvatarMeshAsync(img);

    const sw = (img as HTMLImageElement).naturalWidth || img.width || 500;
    const sh = (img as HTMLImageElement).naturalHeight || img.height || 500;
    return {
      leftEyeCenter: { x: sw * 0.38, y: sh * 0.35 },
      rightEyeCenter: { x: sw * 0.62, y: sh * 0.35 },
      leftIrisCenter: { x: sw * 0.38, y: sh * 0.35 },
      rightIrisCenter: { x: sw * 0.62, y: sh * 0.35 },
      eyeAnchor: { x: sw * 0.50, y: sh * 0.35 },
      noseTip: { x: sw * 0.50, y: sh * 0.50 },
      nostrils: { x: sw * 0.50, y: sh * 0.56 },
      mouthCenter: { x: sw * 0.50, y: sh * 0.66 },
      chin: { x: sw * 0.50, y: sh * 0.88 },
      forehead: { x: sw * 0.50, y: sh * 0.10 },
      leftCheek: { x: sw * 0.18, y: sh * 0.50 },
      rightCheek: { x: sw * 0.82, y: sh * 0.50 },
      eyeDistance: sw * 0.24,
      eyeAngle: 0,
      faceWidth: sw * 0.64,
      faceHeight: sh * 0.78,
    };
  }
}

export const faceMeshEngine = new FaceMeshEngine();
