import { FRAME } from "../config/constants";
import type { HandFrameState, Quad, Vec2 } from "../config/types";
import { orderQuad, quadBoundingBox } from "./quadGeometry";

/**
 * Computes the current live frame quad from both hands' fingertips, every
 * frame — no memory, no locking. The frame simply exists whenever both
 * hands are actively framing, and moves/reshapes continuously with them.
 */
export function computeLiveQuad(hands: HandFrameState[]): Quad | null {
  const framingHands = hands.filter((h) => h.present && h.isFraming && h.thumbTip && h.indexTip);
  if (framingHands.length !== 2) return null;

  const points: [Vec2, Vec2, Vec2, Vec2] = [
    framingHands[0].thumbTip!,
    framingHands[0].indexTip!,
    framingHands[1].thumbTip!,
    framingHands[1].indexTip!,
  ];
  const quad = orderQuad(points);
  const bbox = quadBoundingBox(quad);
  if (bbox.w < FRAME.MIN_FRAME_SIZE_PX || bbox.h < FRAME.MIN_FRAME_SIZE_PX) return null;

  return quad;
}
