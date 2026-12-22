/**
 * The Argentina track's own pieces (track 8): the national flag on tall poles,
 * and the striped marker posts on the inside of the corners. Render only.
 * Called from landmarks.ts, in the same frame: `u` runs along the front, `v`
 * back from it.
 */
import { hash2 } from '../sim/rng';
import type { LandmarkContext, Site } from './landmarks';

const SKY_BLUE = '#6fb4e0';
const WHITE = '#f6f6f2';
const SUN = '#f0b323';

/** A row of Argentine flags about 11 m apart: sky blue, white with the sun, sky blue. */
export function argentinaFlags(s: Site, length: number, ctx: LandmarkContext) {
  const n = Math.max(1, Math.round(length / 11));
  for (let k = 0; k <= n; k++) {
    const u = (length * k) / n;
    const y = ctx.groundAt(...s.at(u, 0));
    s.box(u, 0, y - 0.5, 0.18, 0.18, 12.5, '#e8eaeb');
    // The cloth hangs in three folds, each at its own angle to the wind.
    const sway = 0.25 + hash2(k, 11) * 0.35;
    const [W, H] = [1.35, 0.85];
    const v = [0, sway, sway * 0.3, sway * 1.2];
    for (let f = 0; f < 3; f++)
      for (let b = 0; b < 3; b++) {
        const lo = y + 9.2 + b * H - f * 0.08;
        const [u0, u1] = [u + 0.1 + f * W, u + 0.1 + (f + 1) * W];
        s.fb.quad(s.p(u0, v[f], lo), s.p(u1, v[f + 1], lo - 0.08), s.p(u1, v[f + 1], lo + H - 0.08), s.p(u0, v[f], lo + H), b === 1 ? WHITE : SKY_BLUE);
      }
    const vm = (v[1] + v[2]) / 2;
    s.box(u + 0.1 + 1.5 * W, vm, y + 9.2 + H * 1.05, 0.52, 0.14, 0.52, SUN);
  }
}

/** Flexible marker posts, yellow and orange in turn with pale bands, at the given spots. */
export function markerPosts(s: Site, points: [number, number][], ctx: LandmarkContext) {
  points.forEach(([x, z], k) => {
    const y = ctx.groundAt(x, z);
    const c = k % 3 === 2 ? '#e8622a' : '#e9b224';
    s.fb.box(x, y - 0.2, z, 0, 0.26, 1.35, 0.26, c);
    for (const h of [0.45, 0.85]) s.fb.box(x, y + h, z, 0, 0.29, 0.14, 0.29, '#f3ead0');
  });
}
