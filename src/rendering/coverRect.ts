export interface CoverRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/**
 * Given a source's natural dimensions and a target box, returns the crop
 * rect (in source coordinates) that fills the target without distortion —
 * the canvas equivalent of CSS `object-fit: cover`.
 */
export function computeCoverRect(srcWidth: number, srcHeight: number, destWidth: number, destHeight: number): CoverRect {
  if (srcWidth <= 0 || srcHeight <= 0) {
    return { sx: 0, sy: 0, sw: srcWidth, sh: srcHeight };
  }
  const srcAspect = srcWidth / srcHeight;
  const destAspect = destWidth / destHeight;

  let sw = srcWidth;
  let sh = srcHeight;
  if (srcAspect > destAspect) {
    sw = srcHeight * destAspect;
  } else {
    sh = srcWidth / destAspect;
  }
  return { sx: (srcWidth - sw) / 2, sy: (srcHeight - sh) / 2, sw, sh };
}
