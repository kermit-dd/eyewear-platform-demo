import { calculateFit } from '../../domain/fit.js?v=apple-1';

// MediaPipe 虹膜中心，对应瞳距（PD）；33 / 263 是外眼角，间距比 PD 大得多。
const LEFT_IRIS = 468;
const RIGHT_IRIS = 473;
const MIN_PD = 35;
const MAX_PD = 90;

function distance(first, second) {
  return Math.hypot(second.x - first.x, second.y - first.y);
}

export function sanitizePd(value) {
  const pd = Number(value);
  return Number.isFinite(pd) && pd >= MIN_PD && pd <= MAX_PD ? pd : null;
}

export function estimateMillimetersPerPixel(referenceWidthMm, referenceWidthPx) {
  const widthMm = Number(referenceWidthMm);
  const widthPx = Number(referenceWidthPx);
  if (!Number.isFinite(widthMm) || widthMm <= 0 || !Number.isFinite(widthPx) || widthPx <= 0) return null;
  return widthMm / widthPx;
}

export function pupilDistance(landmarks) {
  const left = landmarks?.[LEFT_IRIS];
  const right = landmarks?.[RIGHT_IRIS];
  return left && right ? distance(left, right) : null;
}

// 画面以 cover 方式裁切显示，参考框的屏幕宽度要换算回视频像素。
export function guideWidthInVideoPx({ videoWidth, videoHeight, stageWidth, stageHeight, percent }) {
  const ratio = Number(percent) / 100;
  if (!(videoWidth > 0) || !(videoHeight > 0) || !(ratio > 0)) return null;
  if (!(stageWidth > 0) || !(stageHeight > 0)) return videoWidth * ratio;
  const coverScale = Math.max(stageWidth / videoWidth, stageHeight / videoHeight);
  return (stageWidth * ratio) / coverScale;
}

export function estimateFaceMetrics(landmarks, millimetersPerPixel) {
  const scale = Number(millimetersPerPixel);
  const required = [LEFT_IRIS, RIGHT_IRIS, 234, 454, 10, 152];
  if (!Array.isArray(landmarks) || !Number.isFinite(scale) || scale <= 0 || required.some((index) => !landmarks[index])) return null;
  const eyeDistanceMm = pupilDistance(landmarks) * scale;
  const faceWidthMm = distance(landmarks[234], landmarks[454]) * scale;
  const faceHeightMm = distance(landmarks[10], landmarks[152]) * scale;
  if (!eyeDistanceMm || !faceWidthMm || !faceHeightMm) return null;
  const ratio = faceWidthMm / faceHeightMm;
  const faceShape = ratio >= 0.98 ? '偏圆脸' : ratio <= 0.78 ? '偏长脸' : '椭圆脸';
  return { eyeDistanceMm, faceWidthMm, faceHeightMm, faceShape };
}

// 超出常见脸宽多半是没对齐或填错，不能拿来给尺寸建议。
export function isPlausibleFaceWidth(faceWidthMm) {
  return Number.isFinite(faceWidthMm) && faceWidthMm >= 100 && faceWidthMm <= 180;
}

export function rankFramesByFit(frames, faceWidthMm) {
  return [...frames]
    .map((frame, index) => ({ frame, fit: calculateFit(frame, faceWidthMm), index }))
    .sort((left, right) => right.fit.score - left.fit.score || left.index - right.index);
}
