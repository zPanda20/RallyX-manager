/**
 * Yas Marina's own pieces (track 10): the tent-roofed grandstands lit in colour,
 * the white bridge over the straight, the hotel under its glowing grid, the
 * floodlight masts, street lamps and palms. Render only.
 */
import * as THREE from 'three';
import { hash2 } from '../sim/rng';
import { FlatBuilder } from './flatBuilder';
import { panel } from './istanbul';
import type { CrowdSpot, LandmarkContext, Site } from './landmarks';
import type { FloodField, Glows } from './night';
import { catmullRom } from './spline';

type V3 = [number, number, number];
type P = [number, number];

const WHITE = '#eceae4';
const CONCRETE = '#b8b2a6';
const LAMP = '#fffdf4';
const COOL = '#e8f0ff';
const WARM = '#ffd9a0';

/** What the night pieces share: `unlit` collects surfaces that shine by themselves. */
export interface NightKit {
  unlit: FlatBuilder;
  /** Tent cloth: seen from below and from above it has a different colour, so each side is its own surface. */
  cloth: FlatBuilder;
  glows: Glows;
  flood: FloodField;
}

/** A colour from a list, blended along it (f from 0 to 1). */
function along(colours: string[], f: number): THREE.Color {
  const t = Math.min(0.9999, Math.max(0, f)) * (colours.length - 1);
  const i = Math.floor(t);
  return new THREE.Color(colours[i]).lerp(new THREE.Color(colours[Math.min(colours.length - 1, i + 1)]), t - i);
}

/**
 * A grandstand that follows a line: `points` is its front edge, with the stand to
 * the right of it. Rows of seats on concrete, and over each bay a white tent
 * pulled up to a peak, its underside lit in `colours` from one end to the other.
 */
export function yasStand(fb: FlatBuilder, kit: NightKit, points: P[], depth: number, tiers: number, colours: string[], ctx: LandmarkContext, crowd: CrowdSpot[], rng: () => number) {
  // Bays of about 13 m along a smooth curve through the points.
  const line = points.length > 2 ? catmullRom(points, false, 1) : points;
  const cum = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const total = cum[cum.length - 1];
  const bays = Math.round(total / 13);
  const spot = (s: number): P => {
    let i = 1;
    while (i < cum.length - 1 && cum[i] < s) i++;
    const f = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
    return [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * f, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * f];
  };
  const posts = Array.from({ length: bays + 1 }, (_, i) => spot((total * i) / bays));
  // The way back from the front edge at each post.
  const back = posts.map((_, i): P => {
    const [a, b] = [posts[Math.max(0, i - 1)], posts[Math.min(bays, i + 1)]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
  });

  const pitch = (depth - 6) / tiers;
  const rise = 0.52;
  const front = 2.6;
  const top = front + tiers * rise + 2.4;
  const eaves = top + 5.5;
  for (let b = 0; b < bays; b++) {
    const [A, B, na, nb] = [posts[b], posts[b + 1], back[b], back[b + 1]];
    const base = ctx.groundAt(...A);
    const at = (f: number, v: number): P => [A[0] + (B[0] - A[0]) * f + (na[0] + (nb[0] - na[0]) * f) * v, A[1] + (B[1] - A[1]) * f + (na[1] + (nb[1] - na[1]) * f) * v];
    const p = (f: number, v: number, y: number): V3 => {
      const [x, z] = at(f, v);
      return [x, base + y, z];
    };
    const yaw = Math.atan2(B[0] - A[0], B[1] - A[1]);
    const len = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const tint = along(colours, (b + 0.5) / bays);
    const face = (v: number, y0: number, y1: number, c: THREE.ColorRepresentation, k = fb) => k.quad(p(1, v, y0), p(0, v, y0), p(0, v, y1), p(1, v, y1), c);
    const flat = (v0: number, v1: number, y: number, c: THREE.ColorRepresentation) => fb.quad(p(0, v0, y), p(1, v0, y), p(1, v1, y), p(0, v1, y), c);

    // The front wall, with a dark band of sponsor boards.
    face(0, -0.4, front + 0.9, WHITE);
    face(-0.06, 0.9, 2.3, b % 3 === 1 ? '#0f6f86' : '#1b1d22');
    flat(0, 1.2, front, CONCRETE);
    // Two decks of seats with a dark concourse between them.
    const mid = Math.floor(tiers * 0.5);
    for (let t = 0; t < tiers; t++) {
      const up = t >= mid ? 2.4 : 0;
      const [v, y] = [1.2 + t * pitch, front + t * rise + up];
      if (t === mid) face(v - 0.01, y - 2.4 - rise, y, '#2a2826');
      else face(v, y - rise, y, '#8f887c');
      flat(v, v + pitch, y, '#a39b8d');
      const seat = hash2(b >> 1, Math.floor(t / 4)) > 0.35 ? '#c3bba9' : '#5c6470';
      fb.quad(p(0.07, v + pitch * 0.45, y + 0.42), p(0.93, v + pitch * 0.45, y + 0.42), p(0.93, v + pitch * 0.95, y + 0.42), p(0.07, v + pitch * 0.95, y + 0.42), seat);
      // The lit stair beside each bay.
      if (t % 2 === 0) kit.unlit.quad(p(0.035, v + 0.02, y + 0.03), p(0.0, v + 0.02, y + 0.03), p(0.0, v + pitch, y + 0.03), p(0.035, v + pitch, y + 0.03), '#c89a3c');
      for (let u = 1.2; u < len - 1; u += 0.66) {
        if (rng() > 0.27) continue;
        const [x, z] = at(u / len, v + pitch * 0.7);
        crowd.push({ x, y: base + y + 0.1, z, yaw });
      }
    }
    // The back wall and the ground floor behind it.
    const vb = 1.2 + tiers * pitch;
    face(vb, front + tiers * rise, eaves + 1, '#6d6860');
    fb.quad(p(0, depth, -0.4), p(1, depth, -0.4), p(1, depth, top), p(0, depth, top), '#c9c3b7');
    fb.quad(p(0.2, depth + 0.05, 0.2), p(0.8, depth + 0.05, 0.2), p(0.8, depth + 0.05, 3.2), p(0.2, depth + 0.05, 3.2), '#33363b');
    flat(vb, depth, top, CONCRETE);
    for (const [end, f] of [[b === 0, 0], [b === bays - 1, 1]] as [boolean, number][]) {
      if (!end) continue;
      // Closed ends, stepped with the seats.
      fb.quad(p(f, 0, -0.4), p(f, depth, -0.4), p(f, depth, top), p(f, vb, front + tiers * rise + 2.4), WHITE);
      fb.tri(p(f, 0, -0.4), p(f, vb, front + tiers * rise + 2.4), p(f, 0, front + 0.9), WHITE);
    }

    // The tent: valleys on the frames between bays, a peak in the middle, scalloped edges.
    const [NF, NV] = [6, 6];
    const vf = -3;
    const vr = depth + 3.5;
    const cloth = (i: number, j: number): V3 => {
      const f = i / NF;
      const bow = 1 - (2 * f - 1) ** 2; // 0 at the frames, 1 half-way
      const g = j / NV;
      const v = vf + bow * 2.2 + (vr - bow * 3.4 - vf - bow * 2.2) * g;
      const r = Math.hypot((f - 0.5) * 1.7, (g - 0.42) * 1.6);
      return p(f, v, eaves + 7.5 * Math.pow(Math.max(0, 1 - r), 1.7) + 1.1 * Math.sin(g * Math.PI) - 1.6 * g);
    };
    for (let i = 0; i < NF; i++)
      for (let j = 0; j < NV; j++) {
        const [q0, q1, q2, q3] = [cloth(i, j), cloth(i + 1, j), cloth(i + 1, j + 1), cloth(i, j + 1)];
        // Brightest over the lamps near the front edge, fading towards the back.
        const g = (j + 0.5) / NV;
        const lit = (0.95 - 0.72 * g) * (0.75 + 0.25 * Math.cos(((i + 0.5) / NF - 0.5) * 5)) * (0.94 + hash2(b * 7 + i, j) * 0.12);
        kit.cloth.quad(q0, q1, q2, q3, tint.clone().multiplyScalar(lit * 0.9));
        // From above the cloth glows softly with what is under it.
        const top = new THREE.Color('#cfd6e2').multiplyScalar(0.2 + hash2(b + i, j + 5) * 0.03).add(tint.clone().multiplyScalar(0.16 * (1.2 - g)));
        kit.cloth.quad(q3, q2, q1, q0, top);
      }
    // White steel: a raking boom over each frame, a post behind, and the lamps along the front.
    const beam = (a: V3, c: V3, t: number, col: string) => fb.wall(a[0], a[2], a[1], c[0], c[2], c[1], t, t, col, col, 0);
    beam(p(0, depth, top - 1), p(0, -2.5, eaves - 0.9), 0.45, WHITE);
    beam(p(0, depth * 0.62, top - 3), p(0, 4, eaves - 0.7), 0.3, WHITE);
    beam(p(0, depth, -0.4), p(0, depth + 3.4, eaves - 1.4), 0.5, WHITE);
    for (const f of [0.36, 0.64]) {
      const l = p(f, 1.2, eaves - 0.1);
      kit.unlit.quad(p(f + 0.05, 0.9, eaves - 0.5), p(f - 0.05, 0.9, eaves - 0.5), p(f - 0.05, 1.7, eaves + 0.1), p(f + 0.05, 1.7, eaves + 0.1), LAMP);
      kit.glows.add(l[0], l[1], l[2], 6, COOL, 0.9);
    }
    const c = `#${tint.getHexString()}`;
    const [mx, mz] = at(0.5, depth * 0.45);
    kit.flood.pool(mx, mz, 11, c, 0.36);
    const [fx, fz] = at(0.5, -5);
    kit.flood.pool(fx, fz, 13, COOL, 0.32);
    kit.flood.pool(fx, fz, 11, c, 0.12);
    const [bx, bz] = at(0.5, depth + 5);
    kit.flood.pool(bx, bz, 9, WARM, 0.22);
  }
}

/** The black band on the bridge: three green claw marks and the name, over and over. */
const clawBand = (g: CanvasRenderingContext2D, w: number, h: number) => {
  g.fillStyle = '#0a0b0c';
  g.fillRect(0, 0, w, h);
  const n = 6;
  const step = w / n;
  for (let i = 0; i < n; i++) {
    const x = (i + 0.1) * step;
    g.fillStyle = '#86d11f';
    for (let c = 0; c < 3; c++) {
      const cx = x + c * h * 0.17;
      const drop = [0.7, 0.62, 0.74][c];
      g.beginPath();
      g.moveTo(cx, h * 0.2);
      g.lineTo(cx + h * 0.12, h * 0.16);
      g.lineTo(cx + h * 0.1, h * 0.45);
      g.lineTo(cx + h * 0.12, h * (0.2 + drop * 0.75));
      g.lineTo(cx + h * 0.03, h * 0.5);
      g.closePath();
      g.fill();
    }
    g.fillStyle = '#f2f2ef';
    g.font = `800 ${h * 0.25}px "Arial Narrow", Arial, sans-serif`;
    g.fillText('MONSTER', x + h * 0.68, h * 0.5, step * 0.5);
    g.fillStyle = '#86d11f';
    g.font = `700 ${h * 0.14}px Arial, sans-serif`;
    g.fillText('ENERGY', x + h * 0.7, h * 0.7, step * 0.45);
  }
};

/** The white bridge: a thick rounded frame over the road, a black band along both faces. */
export function yasBridge(group: THREE.Group, s: Site, kit: NightKit, length: number, depth: number, ctx: LandmarkContext) {
  const y = ctx.groundAt(...s.at(length / 2, 0)) - 0.3;
  const [clear, h, R] = [7.2, 4.4, 4];
  const skin = (a: P, b: P, c: P, d: P, colour: THREE.ColorRepresentation) => {
    // One slice of the frame: both faces, and the outside and inside edges.
    const q = ([u, v]: P, w: number): V3 => s.p(u, w, y + v);
    s.fb.quad(q(a, 0), q(b, 0), q(c, 0), q(d, 0), colour);
    s.fb.quad(q(b, depth), q(a, depth), q(d, depth), q(c, depth), colour);
    s.fb.quad(q(d, 0), q(c, 0), q(c, depth), q(d, depth), '#ffffff');
    s.fb.quad(q(b, 0), q(a, 0), q(a, depth), q(b, depth), '#d5d6d6');
  };
  const T = 3; // thickness of the legs
  for (const [e, dir] of [[0, 1], [length, -1]]) {
    skin([e + dir * T, 0], [e, 0], [e, clear + h - R], [e + dir * T, clear - 1.5], WHITE);
    const n = 6;
    for (let k = 0; k < n; k++) {
      const [a0, a1] = [(k / n) * (Math.PI / 2), ((k + 1) / n) * (Math.PI / 2)];
      const o = (a: number): P => [e + dir * (R - Math.cos(a) * R), clear + h - R + Math.sin(a) * R];
      const i = (a: number): P => [e + dir * (T + 1.5 - Math.cos(a) * 1.5), clear - 1.5 + Math.sin(a) * 1.5];
      skin(i(a0), o(a0), o(a1), i(a1), WHITE);
    }
  }
  const [u0, u1] = [R, length - R];
  skin([T + 1.5, clear], [u0, clear + h], [u0, clear + h], [T + 1.5, clear], WHITE);
  skin([u0, clear], [u1, clear], [u1, clear + h], [u0, clear + h], WHITE);
  const w = u1 - u0 - 1;
  const band = (a: V3, b: V3) => panel(group, 'BridgeBand', a, [b[0] - a[0], 0, b[2] - a[2]], [0, 2.8, 0], [2048, Math.round((2048 * 2.8) / w)], clawBand);
  band(s.p(u1 - 0.5, -0.06, y + clear + 0.8), s.p(u0 + 0.5, -0.06, y + clear + 0.8));
  band(s.p(u0 + 0.5, depth + 0.06, y + clear + 0.8), s.p(u1 - 0.5, depth + 0.06, y + clear + 0.8));
  // A strip of light along the underside.
  kit.unlit.quad(s.p(u0, depth / 2 - 0.2, y + clear - 0.05), s.p(u1, depth / 2 - 0.2, y + clear - 0.05), s.p(u1, depth / 2 + 0.2, y + clear - 0.05), s.p(u0, depth / 2 + 0.2, y + clear - 0.05), LAMP);
  for (const f of [0.2, 0.5, 0.8]) kit.flood.pool(...s.at(length * f, depth / 2), 9, COOL, 0.35);
}

/** The hotel by the marina: dark floors of lit windows under a long shell of violet and blue lights. */
export function yasHotel(s: Site, kit: NightKit, length: number, depth: number, ctx: LandmarkContext) {
  const y = ctx.groundAt(...s.at(length / 2, depth / 2));
  for (const [u0, u1] of [[0.06, 0.46], [0.54, 0.94]]) {
    const [um, w] = [((u0 + u1) / 2) * length, (u1 - u0) * length];
    s.box(um, depth / 2, y - 1, w, depth * 0.5, 25, '#23262e');
    for (let k = 0; k < 7; k++)
      for (let c = 0; c < 26; c++) {
        if (hash2(c + Math.round(u0 * 90), k) > 0.45) continue;
        const u = um - w / 2 + ((c + 0.5) * w) / 26;
        for (const [v, o] of [[depth * 0.25 - 0.1, 1], [depth * 0.75 + 0.1, -1]])
          kit.unlit.quad(s.p(u + o, v, y + 2 + k * 3.2), s.p(u - o, v, y + 2 + k * 3.2), s.p(u - o, v, y + 3.8 + k * 3.2), s.p(u + o, v, y + 3.8 + k * 3.2), hash2(c, k + 3) > 0.5 ? '#c99a55' : '#8f7a52');
      }
  }
  // The shell: two swells joined by a saddle, a lamp at every crossing of its diamond grid.
  const [NU, NA] = [84, 15];
  const shades = ['#3f4bff', '#8a35ff', '#d63cff', '#7a3cff', '#3f7bff'];
  for (let i = 0; i <= NU; i++)
    for (let j = 1; j < NA; j++) {
      const f = (i + (j % 2) * 0.5) / NU;
      if (f > 1) continue;
      const a = (j / NA) * Math.PI;
      const swell = Math.pow(Math.sin(Math.min(1, f) * Math.PI), 0.45) * (0.78 + 0.22 * Math.cos(f * Math.PI * 4));
      const [v, h] = [depth / 2 - Math.cos(a) * depth * 0.62 * swell, 4 + Math.sin(a) * 34 * swell];
      const [x, z] = s.at(f * length, v);
      kit.glows.add(x, y + h, z, 4.2, along(shades, f + Math.sin(j * 0.9) * 0.12).lerp(new THREE.Color('#ffffff'), 0.12), 0.9 + hash2(i, j) * 0.8);
    }
  kit.flood.pool(...s.at(length / 2, depth / 2), 60, '#7a4cff', 0.6);
}

/** Tall floodlight masts, each with a rack of lamps turned towards the road. */
export function floodlights(fb: FlatBuilder, kit: NightKit, masts: P[], height: number, ctx: LandmarkContext, aim: (x: number, z: number) => P) {
  masts.forEach(([x, z], k) => {
    const y = ctx.groundAt(x, z);
    const h = height * (0.9 + hash2(k, 3) * 0.2);
    const [ax, az] = aim(x, z);
    const d = Math.hypot(ax - x, az - z) || 1;
    const yaw = Math.atan2(ax - x, az - z);
    const [nx, nz] = [(ax - x) / d, (az - z) / d];
    // Two lengths of pole, then the rack.
    fb.box(x, y - 0.5, z, 0.4, 0.62, h * 0.55, 0.62, '#9ba0a6');
    fb.box(x, y + h * 0.55 - 0.5, z, 0.4, 0.4, h * 0.45 + 0.5, 0.4, '#a7acb1');
    fb.box(x + nx * 0.2, y + h - 1.6, z + nz * 0.2, yaw, 4.4, 3.4, 0.25, '#2c2f34');
    const [rx, rz] = [nz, -nx];
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 4; c++) {
        const [o, up] = [(c - 1.5) * 1.05, r * 1.05 - 1.45];
        const at = (du: number, dv: number): V3 => [x + rx * (o + du) + nx * (0.42 - dv * 0.35), y + h + up + dv, z + rz * (o + du) + nz * (0.42 - dv * 0.35)];
        kit.unlit.quad(at(-0.42, 0), at(0.42, 0), at(0.42, 0.8), at(-0.42, 0.8), LAMP);
      }
    kit.glows.add(x + nx * 0.6, y + h, z + nz * 0.6, 15, COOL, 1);
    // Its pool lies between the mast and the road it looks at.
    const reach = Math.min(d, 26);
    kit.flood.pool(x + nx * reach, z + nz * reach, 27, '#f1f5ff', 0.42);
  });
}

/** Street lamps: a slim pole and one round lamp each. */
export function streetLamps(fb: FlatBuilder, kit: NightKit, points: P[], height: number, ctx: LandmarkContext) {
  for (const [x, z] of points) {
    const y = ctx.groundAt(x, z);
    fb.box(x, y - 0.3, z, 0, 0.16, height + 0.3, 0.16, '#8d9298');
    kit.unlit.quad([x - 0.35, y + height, z - 0.35], [x + 0.35, y + height, z - 0.35], [x + 0.35, y + height, z + 0.35], [x - 0.35, y + height, z + 0.35], LAMP);
    kit.glows.add(x, y + height, z, 4.6, '#fff0d2', 0.95);
    kit.flood.pool(x, z, 9, WARM, 0.4);
  }
}

/** Lights of the city along the horizon. */
export function cityLights(kit: NightKit, [cx, cy, cz]: V3) {
  for (let i = 0; i < 620; i++) {
    const a = hash2(i, 1) * Math.PI * 2;
    const d = 1100 + hash2(i, 2) * 900;
    // Clusters of towers here and there, low rows of lamps between them.
    const tower = Math.sin(a * 7 + 1) > 0.55 && hash2(i, 3) > 0.35;
    const y = tower ? 8 + hash2(i, 4) * (50 + 60 * hash2(Math.floor(a * 24), 9)) : 5 + hash2(i, 4) * 7;
    const c = hash2(i, 5);
    kit.glows.add(cx + Math.cos(a) * d, cy + y, cz + Math.sin(a) * d, 4 + hash2(i, 6) * 4, c > 0.9 ? '#ff5a4a' : c > 0.78 ? '#9fc4ff' : '#ffcf8f', 0.35 + hash2(i, 7) * 0.5);
  }
}

/** Date palms: a slim trunk and a crown of drooping fronds. */
export function palms(group: THREE.Group, points: P[], ctx: LandmarkContext, free: (x: number, z: number) => boolean) {
  const fb = new FlatBuilder();
  const ring = (k: number, r: number, y: number): V3 => [Math.cos((k / 5) * Math.PI * 2) * r, y, Math.sin((k / 5) * Math.PI * 2) * r];
  for (let k = 0; k < 5; k++) fb.quad(ring(k + 1, 0.3, -0.3), ring(k, 0.3, -0.3), ring(k, 0.19, 7), ring(k + 1, 0.19, 7), k % 2 ? '#7d6a50' : '#8a765a');
  const N = 11;
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2;
    const up = k % 2 ? 1.5 : 0.5;
    const at = (r: number, y: number, w: number): V3 => [Math.cos(a) * r - Math.sin(a) * w, 7 + y, Math.sin(a) * r + Math.cos(a) * w];
    const c = k % 3 ? '#56703a' : '#657f42';
    fb.quad(at(0, 0, 0.1), at(0, 0, -0.1), at(1.7, up, -0.42), at(1.7, up, 0.42), c);
    fb.tri(at(1.7, up, 0.42), at(1.7, up, -0.42), at(3.6, up - 2.1, 0), c);
  }
  const spots = points.filter(([x, z]) => free(x, z));
  const inst = new THREE.InstancedMesh(fb.build(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, side: THREE.DoubleSide }), spots.length);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  spots.forEach(([x, z], i) => {
    const s = 0.95 + hash2(i, 21) * 0.5;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), hash2(i, 22) * 6.3);
    m4.compose(new THREE.Vector3(x + (hash2(i, 23) - 0.5) * 3, ctx.groundAt(x, z), z + (hash2(i, 24) - 0.5) * 3), q, new THREE.Vector3(s, s * (0.95 + hash2(i, 25) * 0.35), s));
    inst.setMatrixAt(i, m4);
  });
  inst.name = 'Palms';
  inst.castShadow = true;
  group.add(inst);
}

/** The orange sponge block and teal post on the inside of a corner. */
export function apexBlocks(fb: FlatBuilder, points: P[], ctx: LandmarkContext) {
  points.forEach(([x, z], k) => {
    const y = ctx.groundAt(x, z);
    const yaw = hash2(k, 5) * 3;
    fb.box(x, y, z, yaw, 1.9, 0.55, 1.1, '#f0601c', '#ff7a34');
    const [px, pz] = [x + Math.cos(yaw) * 1.4, z - Math.sin(yaw) * 1.4];
    fb.box(px, y, pz, yaw, 0.26, 1.45, 0.26, '#1fb0c2');
    for (const h of [0.55, 1.0]) fb.box(px, y + h, pz, yaw, 0.29, 0.16, 0.29, '#f1f1ee');
  });
}
