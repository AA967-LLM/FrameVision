import type { Vec2, Quad, Rect } from "../config/types";

/**
 * Sorts 4 points by angle around their centroid.
 */
export function orderQuad(points: [Vec2, Vec2, Vec2, Vec2]): Quad {
  const cx = points.reduce((s, p) => s + p.x, 0) / 4;
  const cy = points.reduce((s, p) => s + p.y, 0) / 4;
  const sorted = [...points].sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
  return sorted as Quad;
}

/**
 * Calculates polygon area of a 4-point quadrilateral.
 * Used to filter out degenerate (near-zero area) bowtie shapes.
 */
export function polygonArea(pts: Vec2[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a / 2);
}

/**
 * Computes bounding box for a Quad.
 */
export function quadBoundingBox(quad: Quad): Rect {
  const xs = quad.map((p) => p.x);
  const ys = quad.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return {
    x: minX,
    y: minY,
    w: Math.max(...xs) - minX,
    h: Math.max(...ys) - minY,
  };
}

/**
 * Traces quad path on 2D context.
 */
export function tracePath(ctx: CanvasRenderingContext2D, quad: Quad) {
  ctx.beginPath();
  ctx.moveTo(quad[0].x, quad[0].y);
  for (let i = 1; i < 4; i++) {
    ctx.lineTo(quad[i].x, quad[i].y);
  }
  ctx.closePath();
}

/** Linear interpolation helper for 2D points */
export function lerpPt(a: Vec2, b: Vec2, t: number): Vec2 {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}
