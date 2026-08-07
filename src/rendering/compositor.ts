import { computeCoverRect } from "./coverRect";
import { screenRectToSourceRect } from "./frameCrop";
import { FALLBACK_CSS_FILTER } from "../styling/styleEngine";
import type { Quad } from "../config/types";
import { quadBoundingBox, tracePath } from "../frames/quadGeometry";

/**
 * Draws the final visible frame: raw video full-screen as the base, and — if
 * a frame is currently formed — a live preview of the active style clipped
 * exactly to that quad shape, continuously following the hands (no locking).
 */
export class Compositor {
  private ctx: CanvasRenderingContext2D;
  private width: number;
  private height: number;

  constructor(outputCanvas: HTMLCanvasElement, width: number, height: number) {
    this.width = width;
    this.height = height;
    this.ctx = outputCanvas.getContext("2d")!;
  }

  get context(): CanvasRenderingContext2D {
    return this.ctx;
  }

  drawBase(rawVideo: HTMLVideoElement) {
    const crop = computeCoverRect(rawVideo.videoWidth, rawVideo.videoHeight, this.width, this.height);
    this.ctx.save();
    this.ctx.translate(this.width, 0);
    this.ctx.scale(-1, 1); // mirror
    this.ctx.drawImage(rawVideo, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, this.width, this.height);
    this.ctx.restore();
  }

  drawLivePreview(liveQuad: Quad, styledSource: HTMLVideoElement, useFallbackFilter: boolean) {
    const bbox = quadBoundingBox(liveQuad);
    const coverCrop = computeCoverRect(styledSource.videoWidth, styledSource.videoHeight, this.width, this.height);
    const sourceRect = screenRectToSourceRect(bbox, coverCrop, this.width, this.height);

    this.ctx.save();
    // clip to the exact quad shape, in absolute canvas coordinates — this
    // clip stays fixed even as we then apply a mirror transform below, so
    // the visible region is precisely the quad, not its bounding box
    tracePath(this.ctx, liveQuad);
    this.ctx.clip();

    this.ctx.filter = useFallbackFilter ? FALLBACK_CSS_FILTER : "none";
    this.ctx.translate(bbox.x + bbox.w, bbox.y);
    this.ctx.scale(-1, 1); // mirror
    this.ctx.drawImage(styledSource, sourceRect.x, sourceRect.y, sourceRect.w, sourceRect.h, 0, 0, bbox.w, bbox.h);
    this.ctx.restore();
  }
}
