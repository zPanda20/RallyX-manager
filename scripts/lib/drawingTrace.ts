/**
 * Helpers for turning a track drawing (opaque road bands on a transparent
 * background) into centrelines: a distance transform of the road mask, and
 * snapping hand-placed waypoints to the middle of the band.
 */
import { createCanvas, loadImage } from '@napi-rs/canvas';

export interface Drawing {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  /** Distance (px) from each road pixel to the nearest non-road pixel; 0 off the road. */
  dist: Float32Array;
}

export async function loadDrawing(path: string): Promise<Drawing> {
  const img = await loadImage(path);
  const c = createCanvas(img.width, img.height);
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const rgba = ctx.getImageData(0, 0, img.width, img.height).data;
  return { width: img.width, height: img.height, rgba, dist: distanceTransform(rgba, img.width, img.height) };
}

/** Two-pass chamfer (3-4) distance transform, in pixels. */
function distanceTransform(rgba: Uint8ClampedArray, w: number, h: number): Float32Array {
  const INF = 1e9;
  const d = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) d[i] = rgba[i * 4 + 3] > 128 ? INF : 0;
  const a = 1;
  const b = Math.SQRT2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (d[i] === 0) continue;
      let v = d[i];
      if (x > 0) v = Math.min(v, d[i - 1] + a);
      if (y > 0) {
        v = Math.min(v, d[i - w] + a);
        if (x > 0) v = Math.min(v, d[i - w - 1] + b);
        if (x < w - 1) v = Math.min(v, d[i - w + 1] + b);
      }
      d[i] = v;
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (d[i] === 0) continue;
      let v = d[i];
      if (x < w - 1) v = Math.min(v, d[i + 1] + a);
      if (y < h - 1) {
        v = Math.min(v, d[i + w] + a);
        if (x < w - 1) v = Math.min(v, d[i + w + 1] + b);
        if (x > 0) v = Math.min(v, d[i + w - 1] + b);
      }
      d[i] = v;
    }
  }
  return d;
}

export function distAt(dr: Drawing, x: number, y: number): number {
  const xi = Math.round(x);
  const yi = Math.round(y);
  if (xi < 0 || yi < 0 || xi >= dr.width || yi >= dr.height) return 0;
  return dr.dist[yi * dr.width + xi];
}

export function colourAt(dr: Drawing, x: number, y: number): [number, number, number, number] {
  const xi = Math.min(dr.width - 1, Math.max(0, Math.round(x)));
  const yi = Math.min(dr.height - 1, Math.max(0, Math.round(y)));
  const i = (yi * dr.width + xi) * 4;
  return [dr.rgba[i], dr.rgba[i + 1], dr.rgba[i + 2], dr.rgba[i + 3]];
}

/**
 * Move a waypoint sideways (perpendicular to the path direction) onto the
 * middle of the road band. Moving only sideways keeps waypoints from sliding
 * along the road or jumping into a neighbouring branch at junctions.
 */
export function snapSideways(
  dr: Drawing,
  p: [number, number],
  dir: [number, number],
  maxShift: number,
): [number, number] {
  const len = Math.hypot(dir[0], dir[1]) || 1;
  const nx = -dir[1] / len;
  const ny = dir[0] / len;
  // Find the contiguous road run along the normal through p.
  if (distAt(dr, p[0], p[1]) <= 0) return p;
  let lo = 0;
  let hi = 0;
  while (lo > -maxShift * 2 && distAt(dr, p[0] + nx * (lo - 1), p[1] + ny * (lo - 1)) > 0) lo--;
  while (hi < maxShift * 2 && distAt(dr, p[0] + nx * (hi + 1), p[1] + ny * (hi + 1)) > 0) hi++;
  let mid = (lo + hi) / 2;
  mid = Math.max(-maxShift, Math.min(maxShift, mid));
  return [p[0] + nx * mid, p[1] + ny * mid];
}

export { catmullRom, polylineLength } from '../../src/track/spline';

/**
 * Like snapSideways, but for drawings where bands of different colours touch
 * (a grey joker beside a black lap): only pixels of the same colour class as
 * the nearest inked pixel count as road, so the run stops where one band meets
 * the other. `classOf` returns a class per pixel (0 = background); `prefer`
 * picks a class to look for first.
 */
export function snapSidewaysByColour(
  dr: Drawing,
  p: [number, number],
  dir: [number, number],
  maxShift: number,
  classOf: (rgba: [number, number, number, number]) => number,
  prefer = 0,
): [number, number] {
  const len = Math.hypot(dir[0], dir[1]) || 1;
  const nx = -dir[1] / len;
  const ny = dir[0] / len;
  const cls = (t: number) => classOf(colourAt(dr, p[0] + nx * t, p[1] + ny * t));
  // Nearest inked pixel along the normal (of the preferred class, if one is given and in reach).
  let start = NaN;
  if (prefer)
    for (let d = 0; d <= maxShift; d += 0.5) {
      if (cls(d) === prefer) {
        start = d;
        break;
      }
      if (cls(-d) === prefer) {
        start = -d;
        break;
      }
    }
  if (Number.isNaN(start)) for (let d = 0; d <= maxShift; d += 0.5) {
    if (cls(d) > 0) {
      start = d;
      break;
    }
    if (cls(-d) > 0) {
      start = -d;
      break;
    }
  }
  if (Number.isNaN(start)) return p;
  const c = cls(start);
  let lo = start;
  let hi = start;
  while (lo - start > -maxShift * 2 && cls(lo - 0.5) === c) lo -= 0.5;
  while (hi - start < maxShift * 2 && cls(hi + 0.5) === c) hi += 0.5;
  let mid = (lo + hi) / 2;
  mid = Math.max(-maxShift, Math.min(maxShift, mid));
  return [p[0] + nx * mid, p[1] + ny * mid];
}
