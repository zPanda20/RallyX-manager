/**
 * The Hong Kong Observation Wheel (track 9). Render only. Called from
 * landmarks.ts, in the same frame: the wheel's face runs along the front.
 * Everything is thin flat strips in the shared landmark mesh, about 2,000 triangles.
 */
import type { LandmarkContext, Site } from './landmarks';

type V3 = [number, number, number];
const WHITE = '#f3f4f4';
const SHADE = '#dde1e3';

/** A white wheel `d` m across, with 42 cabins, on two pairs of splayed legs. */
export function ferrisWheel(s: Site, d: number, ctx: LandmarkContext) {
  const R = d / 2;
  const g = ctx.groundAt(...s.at(R, 0));
  const hub = g + R + 4.5;
  const N = 42;
  /** A point on the wheel: angle, radius, and distance from its middle plane. */
  const w = (k: number, r: number, v: number): V3 => s.p(R + Math.cos((k / N) * 2 * Math.PI) * r, v, hub + Math.sin((k / N) * 2 * Math.PI) * r);
  const strip = (a: V3, b: V3, c: V3, e: V3, colour: string) => s.fb.quad(a, b, c, e, colour);
  for (let k = 0; k < N; k++) {
    for (const v of [-1.3, 1.3]) {
      // The rim: a flat band and its edge, on each side, and a thinner inner ring.
      strip(w(k, R - 0.9, v), w(k + 1, R - 0.9, v), w(k + 1, R, v), w(k, R, v), WHITE);
      strip(w(k, R - 3.2, v), w(k + 1, R - 3.2, v), w(k + 1, R - 2.8, v), w(k, R - 2.8, v), SHADE);
      // Bracing between the two rings.
      strip(w(k, R - 3, v), w(k + 0.08, R - 3, v), w(k + 1, R - 0.6, v), w(k + 0.92, R - 0.6, v), SHADE);
      // Spokes, from the hub out to alternate sides.
      if (k % 2 === (v > 0 ? 0 : 1)) strip(w(k - 0.6, 1.6, v * 1.6), w(k + 0.6, 1.6, v * 1.6), w(k + 0.045, R - 3, v), w(k - 0.045, R - 3, v), WHITE);
    }
    strip(w(k, R, -1.3), w(k + 1, R, -1.3), w(k + 1, R, 1.3), w(k, R, 1.3), SHADE);
    // A cabin hanging outside the rim, always upright.
    const [x, , z] = w(k + 0.5, R + 1.5, 0);
    const y = w(k + 0.5, R + 1.5, 0)[1];
    s.fb.box(x, y - 1.3, z, s.yaw, 2.2, 2.4, 2.1, '#5c7280', WHITE);
  }
  // Hub, legs and the boarding deck.
  s.box(R, 0, hub - 1.7, 3.4, 7, 3.4, WHITE);
  for (const v of [-1, 1])
    for (const u of [-1, 1]) {
      const [foot, head] = [[R + u * R * 0.42, v * 8.5] as const, [R + u * 0.7, v * 2.9] as const];
      const wide = 0.85;
      strip(s.p(foot[0] - wide, foot[1], g - 0.4), s.p(foot[0] + wide, foot[1], g - 0.4), s.p(head[0] + wide * 0.7, head[1], hub), s.p(head[0] - wide * 0.7, head[1], hub), WHITE);
      strip(s.p(foot[0], foot[1] - wide, g - 0.4), s.p(foot[0], foot[1] + wide, g - 0.4), s.p(head[0], head[1] + wide * 0.7, hub), s.p(head[0], head[1] - wide * 0.7, hub), SHADE);
    }
  s.box(R, 0, g - 0.3, R * 1.1, 20, 1.5, '#c9ccce', '#dfe1e2');
  for (const u of [R * 0.62, R * 1.38]) {
    s.box(u, 7, g + 1.2, 7, 5, 3, '#f5f5f2');
    s.hipRoof(u - 4, u + 4, 4, 10, g + 4.2, 2.2, 0, '#fafaf7');
  }
}
