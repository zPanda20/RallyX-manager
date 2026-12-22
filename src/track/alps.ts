/**
 * The Switzerland track's own pieces (track 11): timber chalets, the village
 * church, Swiss flags, the cable car up to the summit and cows on the meadows.
 * Render only. Called from landmarks.ts, in the same frame: `u` runs along the
 * front, `v` back from it.
 */
import { hash2 } from '../sim/rng';
import type { FlatBuilder } from './flatBuilder';
import type { LandmarkContext, Site } from './landmarks';

type Ground = (u0: number, u1: number, v0?: number, v1?: number) => { lo: number; hi: number };

const RED = '#d52b1e';
const WHITE = '#f6f6f2';
const GLASS = '#41525f';

/** A chalet: a whitewashed ground floor, dark timber above under a wide gable facing the front, a balcony with geraniums. */
export function swissChalet(s: Site, length: number, depth: number, ground: Ground) {
  const g = ground(0, length);
  const seed = Math.round(s.f.x * 7 + s.f.z * 13);
  const timber = ['#6b452b', '#7a5132', '#5c3b26'][Math.floor(hash2(seed, 3) * 3)];
  const mid = length / 2;
  // The ground floor stands in the slope; the front door is at the lower side.
  const floor = g.hi + 2.4;
  s.box(mid, depth / 2, g.lo - 0.5, length, depth, floor - g.lo + 0.5, '#ece7dc');
  const eaves = floor + 3.1;
  s.box(mid, depth / 2, floor, length + 0.5, depth + 0.4, eaves - floor, timber);
  // The gable: timber up to the ridge, front and back.
  const ridge = eaves + length * 0.27;
  for (const v of [-0.2, depth + 0.2]) s.fb.tri(s.p(-0.25, v, eaves), s.p(length + 0.25, v, eaves), s.p(mid, v, ridge), timber);
  // A wide roof with deep overhangs, thick at the edges.
  const over = 1.7;
  const drop = (over + 0.25) * ((ridge - eaves) / (length / 2 + 0.25));
  for (const side of [0, 1]) {
    const edge = side ? length + over : -over;
    const [v0, v1] = [-2.1, depth + 1.2];
    const top = (u: number, v: number, y: number) => s.p(u, v, y + 0.45);
    const slate = side ? '#544c46' : '#5e554e';
    s.fb.quad(top(edge, v0, eaves - drop), top(mid, v0, ridge), top(mid, v1, ridge), top(edge, v1, eaves - drop), slate);
    s.fb.quad(s.p(edge, v0, eaves - drop), s.p(mid, v0, ridge), s.p(mid, v1, ridge), s.p(edge, v1, eaves - drop), '#4a3a2e');
    for (const v of [v0, v1]) s.fb.quad(s.p(edge, v, eaves - drop), s.p(mid, v, ridge), top(mid, v, ridge), top(edge, v, eaves - drop), '#8a6240');
  }
  s.box(length * 0.7, depth * 0.6, ridge - 1.6, 0.9, 0.9, 2.6, '#cfc8bb', '#5e554e');
  // The balcony, with a window box of red geraniums along its rail.
  s.box(mid, -0.75, floor - 0.1, length - 0.6, 1.5, 0.18, '#7d5636');
  s.box(mid, -1.45, floor, length - 0.6, 0.12, 0.95, '#8a6240');
  s.box(mid, -1.6, floor + 0.8, length - 1.2, 0.3, 0.32, '#cf2f35');
  // Windows with white frames and green shutters.
  const n = Math.max(2, Math.round(length / 4.5));
  for (let k = 0; k < n; k++) {
    const u = ((k + 0.5) * length) / n;
    s.box(u, -0.26, floor + 1, 1.3, 0.12, 1.4, WHITE);
    s.box(u, -0.32, floor + 1.15, 1, 0.12, 1.1, GLASS);
    for (const o of [-0.95, 0.95]) s.box(u + o, -0.28, floor + 1, 0.5, 0.1, 1.4, '#3f6b45');
    s.box(u, -0.06, g.hi + 0.7, 1.1, 0.12, 1.1, GLASS);
  }
  s.box(mid, -0.26, eaves + 0.5, 1.1, 0.12, 1.1, GLASS);
}

/** The village church: a white nave under a steep roof, and a square tower with a tall pointed spire. */
export function church(s: Site, length: number, depth: number, ground: Ground) {
  const g = ground(-6, length);
  const y = g.hi;
  s.box(length / 2, depth / 2, g.lo - 0.5, length, depth, y - g.lo + 7.5, '#f1efe8');
  const [e, r] = [y + 7, y + 13];
  const roof = '#6d5a4c';
  s.fb.quad(s.p(-0.4, -0.8, e), s.p(length + 0.6, -0.8, e), s.p(length + 0.6, depth / 2, r), s.p(-0.4, depth / 2, r), roof);
  s.fb.quad(s.p(length + 0.6, depth + 0.8, e), s.p(-0.4, depth + 0.8, e), s.p(-0.4, depth / 2, r), s.p(length + 0.6, depth / 2, r), '#7a6656');
  for (const u of [0, length]) s.fb.tri(s.p(u, 0, e), s.p(u, depth, e), s.p(u, depth / 2, r), '#f1efe8');
  for (let u = 4; u < length - 1; u += 4.2) for (const v of [-0.05, depth + 0.05]) s.box(u, v, y + 2.2, 1.1, 0.14, 3.2, GLASS);
  const [T, H] = [5.4, 19];
  s.box(-T / 2, depth / 2, g.lo - 0.5, T, T, y - g.lo + H + 0.5, '#f5f3ec');
  // Clock faces and belfry openings.
  for (const v of [depth / 2 - T / 2 - 0.05, depth / 2 + T / 2 + 0.05]) {
    s.box(-T / 2, v, y + H - 7.5, 2.4, 0.14, 2.4, '#23384f');
    for (const o of [-0.9, 0.9]) s.box(-T / 2 + o, v, y + H - 3.6, 0.9, 0.14, 2.2, '#3a3430');
  }
  s.hipRoof(-T - 0.5, 0.5, depth / 2 - T / 2 - 0.5, depth / 2 + T / 2 + 0.5, y + H, 15, 0, '#7f3b2f');
  s.box(-T / 2, depth / 2, y + H + 15, 0.18, 0.18, 1.8, '#d9b24a');
  s.box(-T / 2, depth / 2, y + H + 15.9, 1, 0.18, 0.18, '#d9b24a');
}

/** Square Swiss flags on tall poles, about 13 m apart. */
export function swissFlags(s: Site, length: number, ctx: LandmarkContext) {
  const n = Math.max(1, Math.round(length / 13));
  for (let k = 0; k <= n; k++) {
    const u = (length * k) / n;
    const y = ctx.groundAt(...s.at(u, 0));
    s.box(u, 0, y - 0.5, 0.18, 0.18, 11.5, '#e8eaeb');
    // The cloth swings out a little, each flag at its own angle.
    const sway = 0.3 + hash2(k, 11) * 0.5;
    const W = 3;
    const at = (a: number, h: number, off = 0) => s.p(u + 0.1 + a * W, a * sway + off, y + 7.7 + h * W);
    s.fb.quad(at(0, 0), at(1, 0), at(1, 1), at(0, 1), RED);
    for (const off of [-0.05, 0.05]) {
      s.fb.quad(at(0.2, 0.4, off), at(0.8, 0.4, off), at(0.8, 0.6, off), at(0.2, 0.6, off), WHITE);
      s.fb.quad(at(0.4, 0.2, off), at(0.6, 0.2, off), at(0.6, 0.8, off), at(0.4, 0.8, off), WHITE);
    }
  }
}

/** The cable car: a station at each end, pylons between them clear of the roads, two cables and red cabins. */
export function cableCar(s: Site, length: number, ctx: LandmarkContext) {
  const ground = (u: number) => ctx.groundAt(...s.at(u, 0));
  const GAUGE = 2.4;
  const TOP = 17;
  const stops: { u: number; y: number }[] = [];
  for (const end of [0, length]) {
    const y = ground(end);
    s.box(end, 0, y - 1.5, 12, 11, 7.5, '#e3ddd0', '#6d655c');
    s.box(end, 0, y + 6, 13.4, 12.4, 0.6, '#7a5132', '#5e554e');
    s.box(end, 0, y + 6.6, 7, 8, 3.6, '#7a5132', '#5e554e');
    stops.push({ u: end, y: y + 9.4 });
  }
  const spans = Math.max(2, Math.round(length / 75));
  for (let k = 1; k < spans; k++) {
    // Move a pylon along until it stands well off any road.
    const want = (length * k) / spans;
    const u = [0, 6, -6, 12, -12, 18, -18, 24, -24].map((o) => want + o).find((q) => ctx.drivableDist(...s.at(q, 0)) > 9);
    if (u === undefined) continue;
    const y = ground(u);
    for (const v of [-1.5, 1.5]) s.beam(u, v, y - 1, u, v * 0.3, y + TOP, 0.45, '#8e959b');
    for (let h = 3; h < TOP - 1; h += 3.5) s.box(u, 0, y + h, 0.2, 3 - (h / TOP) * 2.1, 0.2, '#8e959b');
    s.box(u, 0, y + TOP, 0.8, GAUGE * 2 + 1.4, 0.5, '#6f757a');
    stops.splice(stops.length - 1, 0, { u, y: y + TOP + 0.5 });
  }
  stops.sort((a, b) => a.u - b.u);
  for (let k = 0; k + 1 < stops.length; k++) {
    const [a, b] = [stops[k], stops[k + 1]];
    const sag = (b.u - a.u) * 0.035;
    const h = (t: number) => a.y + (b.y - a.y) * t - 4 * sag * t * (1 - t);
    const N = 6;
    for (const v of [-GAUGE, GAUGE]) {
      for (let i = 0; i < N; i++) {
        const [t0, t1] = [i / N, (i + 1) / N];
        s.beam(a.u + (b.u - a.u) * t0, v, h(t0), a.u + (b.u - a.u) * t1, v, h(t1), 0.09, '#2c2f33');
      }
      // One cabin a span, on the up side and the down side in turn.
      if ((k % 2 === 0) !== v > 0) continue;
      const t = 0.35 + hash2(k, 5) * 0.3;
      const [u, y] = [a.u + (b.u - a.u) * t, h(t)];
      s.box(u, v, y - 2, 0.16, 0.16, 2, '#5a6066');
      s.box(u, v, y - 4.6, 3.6, 2.4, 2.6, RED, '#f1f1ee');
      s.box(u, v, y - 3.6, 3.7, 2.5, 1.1, '#33424d');
    }
  }
}

/** Cows grazing, brown and white, at the given spots. */
export function cows(fb: FlatBuilder, points: [number, number][], ctx: LandmarkContext) {
  points.forEach(([x, z], k) => {
    const y = ctx.groundAt(x, z);
    const yaw = hash2(k, 17) * Math.PI * 2;
    const coat = ['#8a5a38', '#d9d2c4', '#6e4a33'][k % 3];
    const at = (along: number, across: number): [number, number] => [x + Math.sin(yaw) * along + Math.cos(yaw) * across, z + Math.cos(yaw) * along - Math.sin(yaw) * across];
    const box = (along: number, across: number, h: number, w: number, tall: number, d: number, c: string) => {
      const [bx, bz] = at(along, across);
      fb.box(bx, y + h, bz, yaw, w, tall, d, c);
    };
    box(0, 0, 0.7, 0.75, 0.85, 2, coat);
    box(0.1, 0, 0.72, 0.78, 0.5, 0.7, '#efebe2');
    for (const a of [-0.8, 0.8]) for (const c of [-0.26, 0.26]) box(a, c, -0.2, 0.18, 0.95, 0.18, coat);
    box(1.3, 0, hash2(k, 23) > 0.5 ? 0.15 : 0.95, 0.42, 0.5, 0.75, coat);
  });
}
