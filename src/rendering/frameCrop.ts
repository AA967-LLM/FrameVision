import type { CoverRect } from "./coverRect";
import type { Rect } from "../config/types";

/**
 * Given a rect in mirrored screen space (e.g. a locked/live frame's position
 * on the full-screen display) plus the cover-crop already applied to fit the
 * source video to the screen, returns the corresponding rect in the source
 * video's own (unmirrored) pixel coordinates — so that region can be drawn
 * or captured directly from the source.
 */
export function screenRectToSourceRect(screenRect: Rect, coverCrop: CoverRect, screenWidth: number, screenHeight: number): Rect {
  const scaleX = coverCrop.sw / screenWidth;
  const scaleY = coverCrop.sh / screenHeight;

  // horizontal is mirrored: screen x increases left-to-right as displayed,
  // but the source video is not mirrored, so screen-left corresponds to
  // source-right. Map both edges and take the resulting min as sx.
  const leftEdgeSourceX = coverCrop.sx + (screenWidth - screenRect.x) * scaleX;
  const rightEdgeSourceX = coverCrop.sx + (screenWidth - (screenRect.x + screenRect.w)) * scaleX;

  const sx = Math.min(leftEdgeSourceX, rightEdgeSourceX);
  const sw = Math.abs(leftEdgeSourceX - rightEdgeSourceX);
  const sy = coverCrop.sy + screenRect.y * scaleY;
  const sh = screenRect.h * scaleY;

  return { x: sx, y: sy, w: sw, h: sh };
}
