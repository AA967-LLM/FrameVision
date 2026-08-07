import type { HandFrameState, Quad } from "../config/types";
import { tracePath } from "../frames/quadGeometry";

export const OUTLINE_COLOR_LIVE_STYLE = "rgba(125, 216, 255, 0.9)"; // a real style is actively applied
export const OUTLINE_COLOR_FALLBACK = "rgba(255, 190, 90, 0.85)"; // placeholder filter / nothing real selected
export const OUTLINE_COLOR_NORMAL = "rgba(255, 255, 255, 0.7)"; // "Normal" selected — no style at all, by choice

/** Draws the frame's dotted quad outline in the given color (see the two exported color constants above). */
export function drawFrameOutline(ctx: CanvasRenderingContext2D, quad: Quad | null, color: string) {
  if (!quad) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  tracePath(ctx, quad);
  ctx.stroke();
  ctx.restore();
}

/** Draws small markers at each hand's thumb and index fingertip, connected by a thin line, so the frame corners read clearly. */
export function drawFingertipMarkers(ctx: CanvasRenderingContext2D, hands: HandFrameState[]) {
  for (const hand of hands) {
    if (!hand.present || !hand.thumbTip || !hand.indexTip) continue;

    const color = hand.isFraming ? "rgba(125, 216, 255, 0.95)" : "rgba(255, 255, 255, 0.5)";

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(hand.thumbTip.x, hand.thumbTip.y);
    ctx.lineTo(hand.indexTip.x, hand.indexTip.y);
    ctx.stroke();

    ctx.fillStyle = color;
    for (const point of [hand.thumbTip, hand.indexTip]) {
      ctx.beginPath();
      ctx.arc(point.x, point.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
