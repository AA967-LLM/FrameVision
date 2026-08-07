import type { Vec2, Quad, Rect } from "../config/types";

/**
 * Sorts 4 points by angle around their centroid, producing a simple
 * (non-self-intersecting) quadrilateral regardless of the input order. This
 * is what turns "4 fingertips somewhere in space" into a proper frame shape
 * instead of a bowtie or an axis-aligned box.
 */
export function orderQuad(points: [Vec2, Vec2, Vec2, Vec2]): Quad {
  const cx = points.reduce((s, p) => s + p.x, 0) / 4;
  const cy = points.reduce((s, p) => s + p.y, 0) / 4;
  const sorted = [...points].sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
  return sorted as Quad;
}

export function quadBoundingBox(quad: Quad): Rect {
  const xs = quad.map((p) => p.x);
  const ys = quad.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return { x: minX, y: minY, w: Math.max(...xs) - minX, h: Math.max(...ys) - minY };
}

/** Traces the quad as a canvas path on the given context — caller handles fill/stroke/clip. */
export function tracePath(ctx: CanvasRenderingContext2D, quad: Quad) {
  ctx.beginPath();
  ctx.moveTo(quad[0].x, quad[0].y);
  ctx.lineTo(quad[1].x, quad[1].y);
  ctx.lineTo(quad[2].x, quad[2].y);
  ctx.lineTo(quad[3].x, quad[3].y);
  ctx.closePath();
}
