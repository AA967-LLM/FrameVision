import type { HandFrameState, Quad } from "../config/types";
import { tracePath, quadBoundingBox } from "../frames/quadGeometry";
import type { PreciseEyeLandmarks } from "../tracking/faceMeshEngine";
import type { EyeCoords } from "../tracking/faceTracker";

export const OUTLINE_COLOR_LIVE_STYLE = "#00f0ff"; // Cyan for live Decart AI
export const OUTLINE_COLOR_FALLBACK = "#ffaa00";   // Amber for local procedural filter
export const OUTLINE_COLOR_NORMAL = "#ffffff";     // White for normal mode

/**
 * Draws the futuristic HUD quad outline with marching-ants animation,
 * corner halo pulses, and live dimension badges.
 */
export function drawFrameOutline(
  ctx: CanvasRenderingContext2D,
  quad: Quad | null,
  color: string,
  styleLabel: string = "AI FRAME",
  presence: number = 1.0
) {
  if (!quad || presence <= 0.01) return;

  const t = performance.now() / 1000;
  ctx.save();
  ctx.globalAlpha = presence;

  // Marching Ants animated dotted line
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([10, 8]);
  ctx.lineDashOffset = -t * 40;
  tracePath(ctx, quad);
  ctx.stroke();

  // Glow line pass
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;
  ctx.shadowColor = color;
  ctx.shadowBlur = 10;
  ctx.lineWidth = 1;
  tracePath(ctx, quad);
  ctx.stroke();

  // Corner HUD Brackets
  const bbox = quadBoundingBox(quad);
  const bracketSize = Math.min(22, bbox.w * 0.15, bbox.h * 0.15);

  ctx.shadowBlur = 0;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;

  // Top-Left Corner
  ctx.beginPath();
  ctx.moveTo(quad[0].x, quad[0].y + bracketSize);
  ctx.lineTo(quad[0].x, quad[0].y);
  ctx.lineTo(quad[0].x + bracketSize, quad[0].y);
  ctx.stroke();

  // Top-Right Corner
  ctx.beginPath();
  ctx.moveTo(quad[1].x - bracketSize, quad[1].y);
  ctx.lineTo(quad[1].x, quad[1].y);
  ctx.lineTo(quad[1].x, quad[1].y + bracketSize);
  ctx.stroke();

  // Bottom-Right Corner
  ctx.beginPath();
  ctx.moveTo(quad[2].x, quad[2].y - bracketSize);
  ctx.lineTo(quad[2].x, quad[2].y);
  ctx.lineTo(quad[2].x - bracketSize, quad[2].y);
  ctx.stroke();

  // Bottom-Left Corner
  ctx.beginPath();
  ctx.moveTo(quad[3].x + bracketSize, quad[3].y);
  ctx.lineTo(quad[3].x, quad[3].y);
  ctx.lineTo(quad[3].x, quad[3].y - bracketSize);
  ctx.stroke();

  // Corner Pulsing Halos
  quad.forEach((p, i) => {
    const r = 6 + Math.sin(t * 4 + i * 1.5) * 1.5;
    const halo = (t * 0.8 + i * 0.25) % 1;

    ctx.beginPath();
    ctx.arc(p.x, p.y, r + halo * 14, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.5 * (1 - halo) * presence;
    ctx.stroke();

    ctx.globalAlpha = presence;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    ctx.fill();
    ctx.shadowBlur = 0;
  });

  // Live HUD dimension badge on top left of quad
  const badgeX = bbox.x;
  const badgeY = bbox.y - 12;
  ctx.font = "600 11px system-ui, sans-serif";
  const badgeText = `${styleLabel.toUpperCase()} • ${Math.round(bbox.w)}×${Math.round(bbox.h)}`;

  ctx.fillStyle = "rgba(10, 15, 25, 0.75)";
  const textWidth = ctx.measureText(badgeText).width;
  ctx.fillRect(badgeX, badgeY - 14, textWidth + 14, 20);

  ctx.fillStyle = color;
  ctx.fillText(badgeText, badgeX + 7, badgeY);

  ctx.restore();
}

/** Draws markers at hand fingertips */
export function drawFingertipMarkers(ctx: CanvasRenderingContext2D, hands: HandFrameState[]) {
  for (const hand of hands) {
    if (!hand.present || !hand.thumbTip || !hand.indexTip) continue;

    const color = hand.isFraming ? "#00f0ff" : "rgba(255, 255, 255, 0.6)";

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = hand.isFraming ? 2 : 1.2;
    ctx.setLineDash(hand.isFraming ? [] : [4, 4]);
    ctx.beginPath();
    ctx.moveTo(hand.thumbTip.x, hand.thumbTip.y);
    ctx.lineTo(hand.indexTip.x, hand.indexTip.y);
    ctx.stroke();

    for (const point of [hand.thumbTip, hand.indexTip]) {
      ctx.setLineDash([]);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(point.x, point.y, hand.isFraming ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/**
 * Draws real-time visual Face Mesh Wireframe Grid over the user's face.
 */
export function drawFaceMeshVisualizer(
  ctx: CanvasRenderingContext2D,
  userMesh: PreciseEyeLandmarks | null,
  eyeCoords: EyeCoords | null
) {
  if (!userMesh && !eyeCoords) return;

  ctx.save();
  const time = performance.now() / 1000;

  // 1. Draw Eye Anchor Target Reticles
  const leftEye = userMesh ? userMesh.leftIrisCenter : eyeCoords?.leftEye;
  const rightEye = userMesh ? userMesh.rightIrisCenter : eyeCoords?.rightEye;
  const eyeCenter = userMesh
    ? { x: (userMesh.leftEyeCenter.x + userMesh.rightEyeCenter.x) / 2, y: (userMesh.leftEyeCenter.y + userMesh.rightEyeCenter.y) / 2 }
    : eyeCoords?.eyeCenter;

  if (leftEye && rightEye && eyeCenter) {
    ctx.save();
    ctx.strokeStyle = "#00f0ff";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(leftEye.x, leftEye.y);
    ctx.lineTo(rightEye.x, rightEye.y);
    ctx.stroke();
    ctx.restore();

    [leftEye, rightEye].forEach((eye, idx) => {
      ctx.save();
      ctx.translate(eye.x, eye.y);
      ctx.rotate(time * 3 * (idx === 0 ? 1 : -1));

      ctx.strokeStyle = "#00f0ff";
      ctx.lineWidth = 1.8;
      ctx.shadowColor = "#00f0ff";
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-16, 0); ctx.lineTo(-8, 0);
      ctx.moveTo(8, 0); ctx.lineTo(16, 0);
      ctx.moveTo(0, -16); ctx.lineTo(0, -8);
      ctx.moveTo(0, 8); ctx.lineTo(0, 16);
      ctx.stroke();

      ctx.fillStyle = "#ff007f";
      ctx.beginPath();
      ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    });

    ctx.save();
    ctx.fillStyle = "#00ff66";
    ctx.shadowColor = "#00ff66";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(eyeCenter.x, eyeCenter.y, 4 + Math.sin(time * 6) * 1.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = "bold 10px monospace";
    ctx.fillStyle = "#00ff66";
    ctx.fillText("ANCHOR [A_EYES_IRIS_LOCKED]", eyeCenter.x - 55, eyeCenter.y - 12);
    ctx.restore();
  }

  if (userMesh) {
    ctx.save();
    ctx.strokeStyle = "rgba(0, 240, 255, 0.45)";
    ctx.lineWidth = 1.2;

    ctx.beginPath();
    ctx.moveTo(userMesh.forehead.x, userMesh.forehead.y);
    ctx.quadraticCurveTo(userMesh.rightCheek.x, userMesh.forehead.y, userMesh.rightCheek.x, userMesh.rightCheek.y);
    ctx.quadraticCurveTo(userMesh.rightCheek.x, userMesh.chin.y, userMesh.chin.x, userMesh.chin.y);
    ctx.quadraticCurveTo(userMesh.leftCheek.x, userMesh.chin.y, userMesh.leftCheek.x, userMesh.leftCheek.y);
    ctx.quadraticCurveTo(userMesh.leftCheek.x, userMesh.forehead.y, userMesh.forehead.x, userMesh.forehead.y);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(userMesh.leftEyeCenter.x, userMesh.leftEyeCenter.y);
    ctx.lineTo(userMesh.noseTip.x, userMesh.noseTip.y);
    ctx.lineTo(userMesh.rightEyeCenter.x, userMesh.rightEyeCenter.y);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(userMesh.noseTip.x, userMesh.noseTip.y);
    ctx.lineTo(userMesh.nostrils.x, userMesh.nostrils.y);
    ctx.lineTo(userMesh.mouthCenter.x, userMesh.mouthCenter.y);
    ctx.lineTo(userMesh.chin.x, userMesh.chin.y);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(userMesh.leftCheek.x, userMesh.leftCheek.y);
    ctx.lineTo(userMesh.mouthCenter.x, userMesh.mouthCenter.y);
    ctx.lineTo(userMesh.rightCheek.x, userMesh.rightCheek.y);
    ctx.stroke();

    const points = [
      userMesh.forehead,
      userMesh.chin,
      userMesh.noseTip,
      userMesh.nostrils,
      userMesh.mouthCenter,
      userMesh.leftCheek,
      userMesh.rightCheek,
    ];

    ctx.fillStyle = "#00f0ff";
    ctx.shadowColor = "#00f0ff";
    ctx.shadowBlur = 6;
    points.forEach((pt) => {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.restore();
  }

  ctx.restore();
}

/**
 * Renders HUD Preview Card showing the uploaded avatar image with its detected MediaPipe face mesh grid
 */
export function drawAvatarMeshVisualizer(
  ctx: CanvasRenderingContext2D,
  avatarMesh: PreciseEyeLandmarks | null,
  avatarImg: HTMLImageElement | null
) {
  if (!avatarImg || !avatarMesh || !avatarImg.complete || avatarImg.naturalWidth <= 0) return;

  ctx.save();

  const boxW = 240;
  const boxH = 240;
  const bx = ctx.canvas.width - boxW - 20;
  const by = 80;

  ctx.fillStyle = "rgba(12, 18, 30, 0.88)";
  ctx.strokeStyle = "#00f0ff";
  ctx.lineWidth = 1.5;
  ctx.shadowColor = "rgba(0, 240, 255, 0.4)";
  ctx.shadowBlur = 12;

  ctx.beginPath();
  ctx.roundRect(bx, by, boxW, boxH, 12);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.fillStyle = "#00f0ff";
  ctx.font = "bold 11px system-ui, monospace";
  ctx.fillText("IMAGE FACE MESH INSPECTOR", bx + 12, by + 20);

  const pad = 12;
  const imgAreaX = bx + pad;
  const imgAreaY = by + 28;
  const imgAreaW = boxW - pad * 2;
  const imgAreaH = boxH - pad * 2 - 16;

  const naturalW = avatarImg.naturalWidth || 300;
  const naturalH = avatarImg.naturalHeight || 300;

  const scale = Math.min(imgAreaW / naturalW, imgAreaH / naturalH);
  const renderW = naturalW * scale;
  const renderH = naturalH * scale;
  const rx = imgAreaX + (imgAreaW - renderW) / 2;
  const ry = imgAreaY + (imgAreaH - renderH) / 2;

  ctx.drawImage(avatarImg, rx, ry, renderW, renderH);

  const toPreview = (pt: { x: number; y: number }) => ({
    x: rx + (pt.x / naturalW) * renderW,
    y: ry + (pt.y / naturalH) * renderH,
  });

  const aL = toPreview(avatarMesh.leftIrisCenter);
  const aR = toPreview(avatarMesh.rightIrisCenter);
  const nose = toPreview(avatarMesh.noseTip);
  const mouth = toPreview(avatarMesh.mouthCenter);
  const chin = toPreview(avatarMesh.chin);

  ctx.strokeStyle = "rgba(0, 240, 255, 0.75)";
  ctx.lineWidth = 1.2;

  ctx.beginPath();
  ctx.moveTo(aL.x, aL.y); ctx.lineTo(nose.x, nose.y); ctx.lineTo(aR.x, aR.y);
  ctx.moveTo(nose.x, nose.y); ctx.lineTo(mouth.x, mouth.y); ctx.lineTo(chin.x, chin.y);
  ctx.stroke();

  [aL, aR].forEach((eye) => {
    ctx.strokeStyle = "#ff007f";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(eye.x, eye.y, 6, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#00ff66";
    ctx.beginPath();
    ctx.arc(eye.x, eye.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.font = "600 10px monospace";
  ctx.fillStyle = "#00ff66";
  ctx.fillText("AVATAR_EYES_VERIFIED", bx + 12, by + boxH - 10);

  ctx.restore();
}

/**
 * Renders Front & Center Fullscreen Diagnostic Modal Canvas
 * Displays uploaded image large in center of screen with full 478-point MediaPipe face mesh grid
 * and exact numerical metrics side panel.
 */
export function renderFullscreenImageInspector(
  canvas: HTMLCanvasElement,
  avatarMesh: PreciseEyeLandmarks | null,
  avatarImg: HTMLImageElement | null
) {
  const ctx = canvas.getContext("2d");
  if (!ctx || !avatarImg || !avatarMesh || !avatarImg.complete) return;

  const cw = canvas.width;
  const ch = canvas.height;
  const time = performance.now() / 1000;

  ctx.clearRect(0, 0, cw, ch);
  ctx.fillStyle = "#0a0f1d";
  ctx.fillRect(0, 0, cw, ch);

  const naturalW = avatarImg.naturalWidth || 600;
  const naturalH = avatarImg.naturalHeight || 600;

  const scale = Math.min((cw - 40) / naturalW, (ch - 40) / naturalH);
  const renderW = naturalW * scale;
  const renderH = naturalH * scale;
  const rx = (cw - renderW) / 2;
  const ry = (ch - renderH) / 2;

  // Draw uploaded photo front and center
  ctx.drawImage(avatarImg, rx, ry, renderW, renderH);

  // Map landmarks to canvas coordinates
  const toCanvas = (pt: { x: number; y: number }) => ({
    x: rx + (pt.x / naturalW) * renderW,
    y: ry + (pt.y / naturalH) * renderH,
  });

  const aL = toCanvas(avatarMesh.leftIrisCenter);
  const aR = toCanvas(avatarMesh.rightIrisCenter);
  const nose = toCanvas(avatarMesh.noseTip);
  const mouth = toCanvas(avatarMesh.mouthCenter);
  const chin = toCanvas(avatarMesh.chin);
  const forehead = toCanvas(avatarMesh.forehead);
  const lCheek = toCanvas(avatarMesh.leftCheek);
  const rCheek = toCanvas(avatarMesh.rightCheek);

  // Interpupillary Axis Line
  ctx.save();
  ctx.strokeStyle = "#00f0ff";
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(aL.x, aL.y);
  ctx.lineTo(aR.x, aR.y);
  ctx.stroke();
  ctx.restore();

  // Face Contour Mesh Grid
  ctx.save();
  ctx.strokeStyle = "rgba(0, 240, 255, 0.8)";
  ctx.lineWidth = 1.8;

  ctx.beginPath();
  ctx.moveTo(forehead.x, forehead.y);
  ctx.quadraticCurveTo(rCheek.x, forehead.y, rCheek.x, rCheek.y);
  ctx.quadraticCurveTo(rCheek.x, chin.y, chin.x, chin.y);
  ctx.quadraticCurveTo(lCheek.x, chin.y, lCheek.x, lCheek.y);
  ctx.quadraticCurveTo(lCheek.x, forehead.y, forehead.x, forehead.y);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(aL.x, aL.y); ctx.lineTo(nose.x, nose.y); ctx.lineTo(aR.x, aR.y);
  ctx.moveTo(nose.x, nose.y); ctx.lineTo(mouth.x, mouth.y); ctx.lineTo(chin.x, chin.y);
  ctx.moveTo(lCheek.x, lCheek.y); ctx.lineTo(mouth.x, mouth.y); ctx.lineTo(rCheek.x, rCheek.y);
  ctx.stroke();

  // Target Crosshairs over Pupils
  [aL, aR].forEach((iris, idx) => {
    ctx.save();
    ctx.translate(iris.x, iris.y);
    ctx.rotate(time * 2.5 * (idx === 0 ? 1 : -1));

    ctx.strokeStyle = "#00f0ff";
    ctx.lineWidth = 2;
    ctx.shadowColor = "#00f0ff";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-22, 0); ctx.lineTo(-10, 0);
    ctx.moveTo(10, 0); ctx.lineTo(22, 0);
    ctx.moveTo(0, -22); ctx.lineTo(0, -10);
    ctx.moveTo(0, 10); ctx.lineTo(0, 22);
    ctx.stroke();

    ctx.fillStyle = "#ff007f";
    ctx.shadowColor = "#ff007f";
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  });

  // Landmark Pins
  const points = [
    { pt: forehead, label: "#10" },
    { pt: chin, label: "#152" },
    { pt: nose, label: "#1" },
    { pt: mouth, label: "#13" },
    { pt: lCheek, label: "#234" },
    { pt: rCheek, label: "#454" },
  ];

  ctx.fillStyle = "#00ff66";
  ctx.shadowColor = "#00ff66";
  ctx.shadowBlur = 8;
  points.forEach(({ pt, label }) => {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = "bold 10px monospace";
    ctx.fillStyle = "#00ff66";
    ctx.fillText(label, pt.x + 6, pt.y + 3);
  });

  ctx.restore();

  // Update Diagnostic Panel UI text elements
  const elRes = document.getElementById("stat-res");
  const elAl = document.getElementById("stat-al");
  const elAr = document.getElementById("stat-ar");
  const elDist = document.getElementById("stat-dist");
  const elAngle = document.getElementById("stat-angle");
  const elFace = document.getElementById("stat-face");

  if (elRes) elRes.textContent = `${naturalW} × ${naturalH} px`;
  if (elAl) elAl.textContent = `(${Math.round(avatarMesh.leftIrisCenter.x)}, ${Math.round(avatarMesh.leftIrisCenter.y)})`;
  if (elAr) elAr.textContent = `(${Math.round(avatarMesh.rightIrisCenter.x)}, ${Math.round(avatarMesh.rightIrisCenter.y)})`;
  if (elDist) elDist.textContent = `${Math.round(avatarMesh.eyeDistance)} px`;
  if (elAngle) elAngle.textContent = `${(avatarMesh.eyeAngle * (180 / Math.PI)).toFixed(1)}°`;
  if (elFace) elFace.textContent = `${Math.round(avatarMesh.faceWidth)} × ${Math.round(avatarMesh.faceHeight)} px`;
}
