import { computeCoverRect } from "./coverRect";
import { screenRectToSourceRect } from "./frameCrop";
import { proFilterEngine } from "./proFilterEngine";
import type { Quad, FallbackFilterType, FilterAdjustments } from "../config/types";
import type { EyeCoords } from "../tracking/faceTracker";
import type { PreciseEyeLandmarks } from "../tracking/faceMeshEngine";
import { quadBoundingBox, tracePath } from "../frames/quadGeometry";

export class Compositor {
  private ctx: CanvasRenderingContext2D;
  private width: number;
  private height: number;
  private tempCropCanvas: HTMLCanvasElement;
  private tempCropCtx: CanvasRenderingContext2D;
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  public isRecording: boolean = false;

  constructor(outputCanvas: HTMLCanvasElement, width: number, height: number) {
    this.width = width;
    this.height = height;
    this.ctx = outputCanvas.getContext("2d", { willReadFrequently: true })!;

    this.tempCropCanvas = document.createElement("canvas");
    this.tempCropCtx = this.tempCropCanvas.getContext("2d", { willReadFrequently: true })!;
  }

  get context(): CanvasRenderingContext2D {
    return this.ctx;
  }

  drawBase(rawVideo: HTMLVideoElement, mirror: boolean = true) {
    if (!rawVideo.videoWidth || !rawVideo.videoHeight) return;
    const crop = computeCoverRect(rawVideo.videoWidth, rawVideo.videoHeight, this.width, this.height);

    this.ctx.save();
    if (mirror) {
      this.ctx.translate(this.width, 0);
      this.ctx.scale(-1, 1);
    }
    this.ctx.drawImage(rawVideo, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, this.width, this.height);
    this.ctx.restore();
  }

  drawLivePreview(
    liveQuad: Quad,
    styledSource: HTMLVideoElement,
    useFallbackFilter: boolean,
    fallbackType: FallbackFilterType,
    adjustments?: FilterAdjustments,
    mirror: boolean = true,
    referenceImg?: HTMLImageElement | null,
    isFaceSwapActive: boolean = false,
    userFaceCoords?: { x?: number; y?: number; w: number; h: number; cx?: number; cy?: number } | null,
    eyeCoords?: EyeCoords | null,
    userMesh?: PreciseEyeLandmarks | null,
    avatarMesh?: PreciseEyeLandmarks | null
  ) {
    if (!styledSource.videoWidth || !styledSource.videoHeight) return;

    const bbox = quadBoundingBox(liveQuad);
    if (bbox.w <= 2 || bbox.h <= 2) return;

    const coverCrop = computeCoverRect(styledSource.videoWidth, styledSource.videoHeight, this.width, this.height);
    const sourceRect = screenRectToSourceRect(bbox, coverCrop, this.width, this.height);

    // Prepare temp crop canvas for style rendering
    if (this.tempCropCanvas.width !== Math.floor(bbox.w) || this.tempCropCanvas.height !== Math.floor(bbox.h)) {
      this.tempCropCanvas.width = Math.max(1, Math.floor(bbox.w));
      this.tempCropCanvas.height = Math.max(1, Math.floor(bbox.h));
    }

    const cropW = this.tempCropCanvas.width;
    const cropH = this.tempCropCanvas.height;
    const tempCtx = this.tempCropCtx;

    tempCtx.clearRect(0, 0, cropW, cropH);

    tempCtx.save();
    if (mirror) {
      tempCtx.translate(cropW, 0);
      tempCtx.scale(-1, 1);
    }
    tempCtx.drawImage(styledSource, sourceRect.x, sourceRect.y, sourceRect.w, sourceRect.h, 0, 0, cropW, cropH);
    tempCtx.restore();

    // If using fallback filter, process with proFilterEngine
    if (useFallbackFilter) {
      proFilterEngine.applyFilter(
        this.tempCropCanvas,
        tempCtx,
        cropW,
        cropH,
        fallbackType,
        adjustments,
        referenceImg,
        isFaceSwapActive,
        this.width,
        this.height,
        bbox.x,
        bbox.y,
        userFaceCoords,
        eyeCoords,
        userMesh,
        avatarMesh
      );
    }

    // Clip & draw styled crop into main canvas
    this.ctx.save();
    tracePath(this.ctx, liveQuad);
    this.ctx.clip();
    this.ctx.drawImage(this.tempCropCanvas, bbox.x, bbox.y, bbox.w, bbox.h);
    this.ctx.restore();
  }

  /** Captures a snapshot data URL of either the cropped framed region or full view */
  takeSnapshot(isFramedOnly: boolean = true, liveQuad: Quad | null = null): string {
    if (isFramedOnly && liveQuad) {
      const bbox = quadBoundingBox(liveQuad);
      const snapCanvas = document.createElement("canvas");
      snapCanvas.width = Math.max(1, Math.floor(bbox.w));
      snapCanvas.height = Math.max(1, Math.floor(bbox.h));
      const sCtx = snapCanvas.getContext("2d")!;
      sCtx.drawImage(
        this.ctx.canvas,
        Math.floor(bbox.x),
        Math.floor(bbox.y),
        Math.floor(bbox.w),
        Math.floor(bbox.h),
        0,
        0,
        Math.floor(bbox.w),
        Math.floor(bbox.h)
      );
      return snapCanvas.toDataURL("image/png");
    }
    return this.ctx.canvas.toDataURL("image/png");
  }

  /** Start recording live canvas output to WebM video */
  startRecording(onComplete: (videoBlob: Blob) => void) {
    if (this.isRecording) return;
    this.recordedChunks = [];
    try {
      const stream = this.ctx.canvas.captureStream(30);
      this.mediaRecorder = new MediaRecorder(stream, { mimeType: "video/webm" });

      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          this.recordedChunks.push(event.data);
        }
      };

      this.mediaRecorder.onstop = () => {
        const blob = new Blob(this.recordedChunks, { type: "video/webm" });
        onComplete(blob);
      };

      this.mediaRecorder.start();
      this.isRecording = true;
    } catch (e) {
      console.error("Video recording failed", e);
    }
  }

  /** Stop recording video */
  stopRecording() {
    if (!this.isRecording || !this.mediaRecorder) return;
    this.mediaRecorder.stop();
    this.isRecording = false;
  }
}
