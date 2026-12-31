/**
 * Hand-described landmarks for tracks based on a real place (the old pits,
 * grandstands on scaffolding, timbered houses, tyre barriers, painted kerbs).
 * Render only: the race sim never sees any of this. The tags are read in
 * scenery.ts; a track without them is built exactly as before.
 *
 * Buildings stand in a frame: `x, z` is one end of the front, `dirX, dirZ` the
 * way the front runs. In the code `u` is metres along the front and `v` metres
 * back from it, to the right of that direction.
 */
import * as THREE from 'three';
import { createRng, hash2 } from '../sim/rng';
import { brazilLandmarks } from './brazil';
import { cableCar, church, cows, swissChalet, swissFlags } from './alps';
import { argentinaFlags, markerPosts } from './argentina';
import { colombiaLandmarks } from './colombia';
import { FlatBuilder } from './flatBuilder';
import { angolaFlags, baobabs, beachBoats, jango, parasols } from './luanda';
import { buildCurbs, cucaBar, pitHouse } from './luandaStreet';
import { flagpoles, helipad, istanbulPits, istanbulStand, rxGantry, turkiyeHill } from './istanbul';
import { ferrisWheel } from './hongkong';
import { puertoricoLandmarks } from './puertorico';
import { camels, dunes, elephants, festivalFlags, fortGate, fortPalace, fortWall, shamianas, stepSeats, stepwell } from './rajasthan';
import { icelandLandmark } from './iceland';
import { loheacLandmarks } from './loheac';
import { mexicoLandmarks } from './mexico';
import { jakartaLandmarks } from './jakarta';
import { japanLandmarks } from './japan';
import { montSaintMichelLandmarks } from './montSaintMichel';
import { namibiaLandmarks } from './namibia';
import { smokyLandmarks } from './smoky';
import { pikesLandmarks } from './pikes';
import { outbackLandmarks } from './outback';
import type { Barrier, CurbRun, Frame, KerbRun, Landmark } from './scenery';
import { silverstoneLandmarks } from './silverstone';
import type { TrackPath } from './trackPath';
import { usaLandmarks } from './usa';
import { apexBlocks, yasBridge, yasHotel, yasStand, type NightKit } from './yas';

type V3 = [number, number, number];

export interface CrowdSpot {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface LandmarkContext {
  groundAt(x: number, z: number): number;
  pathById(id: string): TrackPath | undefined;
  /** Distance to the nearest drivable road's edge. */
  drivableDist(x: number, z: number): number;
  mat: THREE.Material;
  /** Lamps, glows and lit surfaces (used on night tracks). */
  night: NightKit;
}

const RED = '#c4262b';
const YELLOW = '#f3bd12';
const STEEL = '#dc3036';
const GLASS = '#4a6070';
const DARK = '#25272b';
const WHITE = '#efefeb';
const CONCRETE = '#bdbab2';
const CONCRETE_TOP = '#d8d5cd';

/** Landmarks that TV cameras must keep clear of and can't see through (see broadcast/sightlines.ts). */
const SOLID = new Set(['stand', 'estadio', 'samba-stand', 'painted-houses', 'white-arches', 'carnival-floats', 'float-workshop', 'stone-bridge', 'the-wing', 'street-house', 'white-church', 'sombrero', 'roadhouse', 'machiya', 'castle', 'pagoda', 'mont-abbey', 'kings-gate']);

/** A place to build in: plan position, direction along the front, and which way is back. */
export class Site {
  readonly yaw: number;
  constructor(
    readonly f: Frame,
    readonly fb: FlatBuilder,
  ) {
    this.yaw = Math.atan2(f.dirX, f.dirZ);
  }
  at(u: number, v: number): [number, number] {
    const { x, z, dirX, dirZ } = this.f;
    return [x + dirX * u - dirZ * v, z + dirZ * u + dirX * v];
  }
  /** The same builder in another frame (another face of the same building). */
  withFrame(f: Frame): Site {
    return new Site(f, this.fb);
  }
  /** A box centred on (u, v), `du` long and `dv` deep, its bottom at height y. */
  box(u: number, v: number, y: number, du: number, dv: number, h: number, colour: THREE.ColorRepresentation, top?: THREE.ColorRepresentation) {
    const [x, z] = this.at(u, v);
    this.fb.box(x, y, z, this.yaw, dv, h, du, colour, top);
  }
  p(u: number, v: number, y: number): V3 {
    const [x, z] = this.at(u, v);
    return [x, y, z];
  }
  /** A straight steel member between two points. */
  beam(u0: number, v0: number, y0: number, u1: number, v1: number, y1: number, t: number, colour: string) {
    const [ax, az] = this.at(u0, v0);
    const [bx, bz] = this.at(u1, v1);
    this.fb.wall(ax, az, y0, bx, bz, y1, t, t, colour, colour, 0);
  }
  /** Four-sided roof over a rectangle: `ridge` is the ridge's length (0 = a pyramid). */
  hipRoof(u0: number, u1: number, v0: number, v1: number, y: number, h: number, ridge: number, colour: string) {
    const um = (u0 + u1) / 2;
    const vm = (v0 + v1) / 2;
    const a = this.p(um - ridge / 2, vm, y + h);
    const b = this.p(um + ridge / 2, vm, y + h);
    const [c00, c10, c11, c01] = [this.p(u0, v0, y), this.p(u1, v0, y), this.p(u1, v1, y), this.p(u0, v1, y)];
    this.fb.quad(c00, c10, b, a, colour);
    this.fb.tri(c10, c11, b, colour);
    this.fb.quad(c11, c01, a, b, colour);
    this.fb.tri(c01, c00, a, colour);
  }
}

/** Build every landmark, barrier and kerb. Spectators are added to `crowd`; returns circles to keep trees out of. */
export function buildLandmarks(
  group: THREE.Group,
  tags: { landmarks: Landmark[]; barriers: Barrier[]; kerbs: KerbRun[]; curbs: CurbRun[] },
  ctx: LandmarkContext,
  crowd: CrowdSpot[],
): { x: number; z: number; r: number }[] {
  const clear: { x: number; z: number; r: number }[] = [];
  const add = (fb: FlatBuilder, name: string) => {
    if (fb.empty) return;
    const m = new THREE.Mesh(fb.build(), ctx.mat);
    m.name = name;
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  };

  const fb = new FlatBuilder();
  const stands = new FlatBuilder();
  const istanbul = (rng: () => number) => ({ group, ctx, crowd, rng });
  const outback = outbackLandmarks(group, ctx, crowd);
  const mexico = mexicoLandmarks(group, ctx, crowd);
  const usa = usaLandmarks(group, ctx, crowd);
  const brazil = brazilLandmarks(group, ctx, crowd);
  const silverstone = silverstoneLandmarks(group, ctx);
  const loheac = loheacLandmarks(group, ctx, crowd);
  const jakarta = jakartaLandmarks(ctx, crowd);
  const puertorico = puertoricoLandmarks(group, ctx, crowd);
  const colombia = colombiaLandmarks(group, ctx, crowd);
  const japan = japanLandmarks(group, ctx, crowd);
  const namibia = namibiaLandmarks(group, ctx, crowd);
  const mont = montSaintMichelLandmarks(ctx);
  const smoky = smokyLandmarks(group, ctx);
  const pikes = pikesLandmarks(group, ctx);
  tags.landmarks.forEach((l, i) => {
    const rng = createRng(4100 + i);
    const site = new Site(l, SOLID.has(l.style) ? stands : fb);
    const depth = l.depth ?? 10;
    // The lowest and highest ground under a stretch of the footprint.
    const ground = (u0: number, u1: number, v0 = 0, v1 = depth) => {
      const hs = [u0, (u0 + u1) / 2, u1].flatMap((u) => [v0, v1].map((v) => ctx.groundAt(...site.at(u, v))));
      return { lo: Math.min(...hs), hi: Math.max(...hs) };
    };
    for (let u = 0; u <= l.length && l.style !== 'volcano'; u += 8) {
      const [x, z] = site.at(u, depth / 2);
      clear.push({ x, z, r: depth / 2 + 7 });
    }
    if (l.style === 'kampung' || l.style === 'painted-houses' || l.style === 'painted-steps' || l.style === 'carnival-floats' || l.style === 'jungle' || l.style === 'earth-bank') for (const [x, z] of l.points ?? []) clear.push({ x, z, r: 9 });
    if (l.style === 'clearing') for (const [x, z] of l.points ?? []) clear.push({ x, z, r: l.length });
    if (l.style === 'oaks') for (const [x, z] of l.points ?? []) clear.push({ x, z, r: 5 });
    if (l.style === 'grass-bank') {
      const pts = l.points ?? [];
      for (let k = 0; k + 1 < pts.length; k++) for (let t = 0; t < 1; t += 0.1) clear.push({ x: pts[k][0] + (pts[k + 1][0] - pts[k][0]) * t, z: pts[k][1] + (pts[k + 1][1] - pts[k][1]) * t, r: 13 });
    }
    if (l.style === 'mont-village' || l.style === 'mont-woods') for (const [x, z] of l.points ?? []) clear.push({ x, z, r: 5 });
    if (l.style === 'motorbikes') for (const [x, z] of l.points ?? []) clear.push({ x, z, r: 5 });
    if (l.style === 'quiver-trees' || l.style === 'safari-trucks' || l.style === 'oryx' || l.style === 'bighorns') for (const [x, z] of l.points ?? []) clear.push({ x, z, r: 4 });
    if (l.style === 'wax-palms' || l.style === 'jeeps') for (const [x, z] of l.points ?? []) clear.push({ x, z, r: 4 });
    if (l.style === 'sakura' || l.style === 'momiji' || l.style === 'bamboo' || l.style === 'torii-path') for (const [x, z] of l.points ?? []) clear.push({ x, z, r: l.style === 'torii-path' ? 8 : 4.5 });
    if (l.style === 'shinkansen') for (const [x, z] of l.points ?? []) clear.push({ x, z, r: 15 });
    if (l.style === 'turkiye-hill') for (let u = 0; u <= l.length; u += 10) clear.push({ x: site.at(u, -12)[0], z: site.at(u, -12)[1], r: 20 });
    if (outback(l, site, depth, ground, rng)) return;
    if (icelandLandmark(l, site, depth, ground, ctx)) return;
    if (mexico(l, site, depth, ground, rng)) return;
    if (usa(l, site, depth, ground, rng)) return;
    if (brazil(l, site, depth, ground, rng)) return;
    if (silverstone(l, site, depth, ground)) return;
    if (loheac(l, site, depth, ground, rng)) return;
    if (jakarta(l, site, depth, ground, rng)) return;
    if (puertorico(l, site, depth, ground, rng)) return;
    if (colombia.build(l, site, depth, ground)) return;
    if (japan.build(l, site, depth, ground, rng)) return;
    if (namibia(l, site, depth, ground, rng)) return;
    if (mont(l, site, depth)) return;
    if (smoky(l, site, depth, ground)) return;
    if (pikes(l, site, depth, ground)) return;
    if (l.style === 'old-pits') oldPits(site, l.length, depth, ground, crowd, rng);
    else if (l.style === 'stand') scaffoldStand(site, l.length, l.tiers ?? 14, ground, crowd, rng);
    else if (l.style === 'modern-pits') modernPits(site, l.length, depth, ground);
    else if (l.style === 'chalet') chalet(site, l.length, depth, ground);
    else if (l.style === 'istanbul-pits') istanbulPits(istanbul(rng), site, depth, ground);
    else if (l.style === 'istanbul-stand') istanbulStand(istanbul(rng), site, l.length, l.tiers ?? 16, ground, l.roof ?? false);
    else if (l.style === 'turkiye-hill') turkiyeHill(istanbul(rng), site, l.length);
    else if (l.style === 'rx-gantry') rxGantry(istanbul(rng), site, l.length, depth, ground, l.label);
    else if (l.style === 'flagpoles') flagpoles(istanbul(rng), site, l.length);
    else if (l.style === 'helipad') helipad(istanbul(rng), site);
    else if (l.style === 'argentina-flags') argentinaFlags(site, l.length, ctx);
    else if (l.style === 'marker-posts') markerPosts(site, l.points ?? [], ctx);
    else if (l.style === 'ferris-wheel') ferrisWheel(site, l.length, ctx);
    else if (l.style === 'yas-stand') yasStand(stands, ctx.night, l.points ?? [], depth, l.tiers ?? 16, l.colours ?? ['#ffffff'], ctx, crowd, rng);
    else if (l.style === 'yas-bridge') yasBridge(group, site, ctx.night, l.length, depth, ctx);
    else if (l.style === 'yas-hotel') yasHotel(site, ctx.night, l.length, depth, ctx);
    else if (l.style === 'apex-blocks') apexBlocks(fb, l.points ?? [], ctx);
    else if (l.style === 'swiss-chalet') swissChalet(site, l.length, depth, ground);
    else if (l.style === 'church') church(site, l.length, depth, ground);
    else if (l.style === 'swiss-flags') swissFlags(site, l.length, ctx);
    else if (l.style === 'cable-car') cableCar(site, l.length, ctx);
    else if (l.style === 'cows') cows(fb, l.points ?? [], ctx);
    else if (l.style === 'jango') jango(group, site, l.length, depth, ctx, crowd, rng);
    else if (l.style === 'baobabs') {
      baobabs(group, l.points ?? [], l.length, ctx);
      for (const [x, z] of l.points ?? []) clear.push({ x, z, r: l.length * 0.5 });
    } else if (l.style === 'angola-flags') angolaFlags(site, l.length, ctx);
    else if (l.style === 'pit-house') pitHouse(group, site, l.length, depth, ground, crowd, rng);
    else if (l.style === 'cuca-bar') cucaBar(group, site, l.length, depth, ground, ctx, crowd, rng);
    else if (l.style === 'beach-boats') beachBoats(fb, l.points ?? [], ctx);
    else if (l.style === 'parasols') parasols(fb, l.points ?? [], ctx);
    else if (l.style === 'stepwell') stepwell(site, l.length, depth, ctx);
    else if (l.style === 'step-seats') stepSeats(site, l.length, l.tiers ?? 6, ctx, crowd, rng);
    else if (l.style === 'fort-gate') fortGate(site, l.length, depth, ctx);
    else if (l.style === 'fort-wall') fortWall(fb, l.points ?? [], l.length, ctx);
    else if (l.style === 'fort-palace') fortPalace(site, l.length, depth, ground);
    else if (l.style === 'dunes') {
      dunes(fb, l.points ?? [], l.length, ctx);
      for (const [x, z] of l.points ?? []) clear.push({ x, z, r: l.length * 0.55 });
    } else if (l.style === 'camels') camels(fb, l.points ?? [], ctx);
    else if (l.style === 'elephants') elephants(fb, l.points ?? [], ctx);
    else if (l.style === 'shamianas') shamianas(site, l.length, depth, ctx);
    else if (l.style === 'festival-flags') festivalFlags(site, l.length, ctx);
    else if (l.style === 'farmhouse') {
      const g = ground(0, l.length);
      site.box(l.length / 2, depth / 2, g.lo - 0.5, l.length, depth, g.hi - g.lo + 4.5, '#a08468');
      for (let u = 3; u < l.length - 2; u += 4) site.box(u, -0.05, g.hi + 1.2, 1.4, 0.2, 1.6, '#3a3430');
      site.hipRoof(-0.8, l.length + 0.8, -0.8, depth + 0.8, g.hi + 4, 3.6, l.length * 0.55, '#7a4a35');
    } else if (l.style === 'restaurant') {
      // Low, dark and glazed, with a flat roof on two levels.
      const g = ground(0, l.length);
      site.box(l.length / 2, depth / 2, g.lo - 0.5, l.length, depth, g.hi - g.lo + 4, GLASS, '#3b3d40');
      site.box(l.length / 2, depth / 2, g.hi + 3.5, l.length + 2, depth + 2, 0.5, '#2c2e31', '#4a4c4f');
      site.box(l.length * 0.35, depth * 0.6, g.hi + 4, l.length * 0.45, depth * 0.5, 2.4, '#35383c', '#4a4c4f');
      for (let u = 1; u < l.length; u += 3) site.box(u, -0.1, g.lo, 0.25, 0.25, g.hi - g.lo + 3.5, WHITE);
    } else if (l.style === 'tents') {
      // White pagoda tents, two rows.
      for (let u = 3; u < l.length; u += 6.5)
        for (let v = 3; v < depth; v += 6.5) {
          const y = ctx.groundAt(...site.at(u, v));
          site.box(u, v, y - 0.3, 5.4, 5.4, 2.8, '#e9eaea');
          site.hipRoof(u - 3, u + 3, v - 3, v + 3, y + 2.5, 2.4, 0, '#fafaf7');
        }
    } else if (l.style === 'trucks') {
      const paint = ['#f1f1ee', '#e3e5e7', '#c8262c', '#1f5fae', '#2d2f33', '#f2c230', '#f1f1ee'];
      for (let u = 2; u < l.length; u += 4.6) {
        if (rng() < 0.18) continue;
        const y = ctx.groundAt(...site.at(u, depth / 2));
        const c = paint[Math.floor(rng() * paint.length)];
        site.box(u, depth / 2 + 1.5, y + 0.2, 2.6, 10.5, 3.6, c, '#f1f1ee');
        site.box(u, depth / 2 - 5.2, y + 0.2, 2.5, 2.2, 2.9, c);
      }
    } else if (l.style === 'bridge') {
      // The dark footbridge over the straight: the front runs across the track.
      const g = ground(0, l.length, 0, depth);
      for (const u of [0, ...(l.legs ?? []), l.length]) site.box(u, depth / 2, ctx.groundAt(...site.at(u, depth / 2)) - 0.5, 0.8, depth, g.hi + 7 - ctx.groundAt(...site.at(u, depth / 2)), DARK);
      site.box(l.length / 2, depth / 2, g.hi + 6, l.length + 1, depth, 2.4, '#1d1f22', '#34373b');
    } else if (l.style === 'digger') {
      // The yellow loader parked on the building plot.
      const y = ctx.groundAt(l.x, l.z);
      site.box(2, 1.2, y + 0.6, 3.6, 2.2, 1.3, YELLOW);
      site.box(1.4, 1.2, y + 1.9, 1.5, 1.8, 1.3, DARK, YELLOW);
      for (const u of [0.8, 3.3]) for (const v of [0, 2.4]) site.box(u, v, y, 1.2, 0.5, 1.2, '#1d1d1d');
      site.beam(3.6, 1.2, y + 1.6, 6, 1.2, y + 0.8, 0.35, YELLOW);
      site.box(6.3, 1.2, y + 0.2, 0.8, 2.8, 0.9, '#d9a510');
    } else if (l.style === 'bleachers') {
      bleachers(site, l.length, l.tiers ?? 9, ground, crowd, rng);
    } else if (l.style === 'flags') {
      // Tall feather flags in a row, leaning a little in the wind.
      const cloth = ['#12606b', '#12606b', '#17808a', '#1b3f73'];
      for (let u = 0, k = 0; u <= l.length; u += 9, k++) {
        const y = ctx.groundAt(...site.at(u, 0));
        const lean = 0.35 + hash2(k, 7) * 0.5;
        site.beam(u, 0, y - 0.3, u + lean, 0, y + 6.2, 0.09, '#d5d7d8');
        const c = cloth[k % cloth.length];
        const q = (o: number, h: number): V3 => site.p(u + lean * (h / 6.2) + o, 0, y + h);
        fb.quad(q(0.05, 1.7), q(1.05, 1.9), q(1.15, 5.4), q(0.05, 6.1), c);
        fb.quad(q(0.3, 3), q(0.85, 3), q(0.85, 3.6), q(0.3, 3.6), '#e9d9a0');
      }
    } else if (l.style === 'screen') {
      // The big black screen on the bank, on a scaffold, facing the track.
      const g = ground(0, l.length);
      const top = g.hi + 2.2;
      for (const u of [0.4, l.length / 2, l.length - 0.4]) for (const v of [0.3, depth - 0.3]) site.box(u, v, g.lo - 0.5, 0.25, 0.25, top - g.lo + 0.5, '#6d7277');
      site.box(l.length / 2, depth / 2, top, l.length, depth, l.length * 0.6, '#1c1e21', '#2a2d31');
      site.box(l.length / 2, -0.08, top + 0.5, l.length - 1, 0.12, l.length * 0.6 - 1, '#2f5f86');
      // At night the picture shines: a lit road under a dark sky, with a timing strip.
      const h = l.length * 0.6 - 1;
      for (const [y0, y1, c] of [[0, 0.42, '#5b6b7c'], [0.42, 0.55, '#d08a3a'], [0.55, 0.88, '#1c4f86'], [0.88, 1, '#e8edf2']] as [number, number, string][])
        ctx.night.unlit.quad(site.p(0.5, -0.16, top + 0.5 + y0 * h), site.p(l.length - 0.5, -0.16, top + 0.5 + y0 * h), site.p(l.length - 0.5, -0.16, top + 0.5 + y1 * h), site.p(0.5, -0.16, top + 0.5 + y1 * h), c);
    } else if (l.style === 'round-tower') roundTower(site, l.length, depth, ground);
    else if (l.style === 'white-hall') whiteHall(site, l.length, depth, ground);
    else if (l.style === 'mast') mast(site, l.length, ground);
    else if (l.style === 'water') {
      // The stream itself: a strip of water between low stone walls. `points` is its course.
      const pts = l.points ?? [];
      for (let k = 0; k + 1 < pts.length; k++) {
        const [a, b] = [pts[k], pts[k + 1]];
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const n = Math.max(1, Math.round(d / 4));
        const [rx, rz] = [(-(b[1] - a[1]) / d) * 2, ((b[0] - a[0]) / d) * 2];
        for (let j = 0; j < n; j++) {
          const q = (t: number): [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
          const [p0, p1] = [q(j / n), q((j + 1) / n)];
          const [y0, y1] = [ctx.groundAt(...p0) + 0.3, ctx.groundAt(...p1) + 0.3];
          clear.push({ x: p0[0], z: p0[1], r: 6 });
          fb.quad([p0[0] - rx, y0, p0[1] - rz], [p1[0] - rx, y1, p1[1] - rz], [p1[0] + rx, y1, p1[1] + rz], [p0[0] + rx, y0, p0[1] + rz], j % 2 ? '#5f7f86' : '#688990');
          for (const s of [-1, 1]) fb.wall(p0[0] + rx * s, p0[1] + rz * s, y0, p1[0] + rx * s, p1[1] + rz * s, y1, 0.5, 0.5, '#8a857b', '#a39e92', 1);
        }
      }
    }
  });
  colombia.finish();
  japan.finish();
  add(fb, 'Buildings_Landmarks');
  add(stands, 'Grandstands_Landmarks');

  buildBarriers(group, tags.barriers, ctx, add);
  buildKerbs(tags.kerbs, ctx, add);
  const curbs = new FlatBuilder();
  buildCurbs(curbs, tags.curbs, ctx);
  add(curbs, 'Curbs');
  return clear;
}

type Ground = (u0: number, u1: number, v0?: number, v1?: number) => { lo: number; hi: number };

/**
 * The old endurance pits at Spa: a long, uneven terrace stepping down the hill
 * beside the start straight. Open garages at the bottom, balconies on red steel
 * frames above, a taller lattice tower with a brown roof part-way along, and a
 * dark-roofed block at the downhill end.
 */
function oldPits(s: Site, length: number, depth: number, ground: Ground, crowd: CrowdSpot[], rng: () => number) {
  const bay = 9;
  const n = Math.floor(length / bay);
  const tower = Math.floor(n * 0.42);
  const lean = 1.6; // how far the balconies stand out over the pit lane
  // Spectators look out over the pit lane, along -v.
  const people = (u0: number, u1: number, v: number, y: number, fill: number) => {
    for (let u = u0 + 0.6; u < u1 - 0.4; u += 0.8) {
      if (rng() > fill) continue;
      const [x, z] = s.at(u, v);
      crowd.push({ x, y, z, yaw: s.yaw });
    }
  };
  for (let k = 0; k < n; k++) {
    const u0 = k * bay;
    const u1 = u0 + bay;
    const um = (u0 + u1) / 2;
    const g = ground(u0, u1, -lean, depth);
    const y = g.hi;
    const last = k >= n - 2;
    const isTower = k === tower || k === tower + 1;
    const floors = isTower ? 5 : last ? 3 : 2 + (hash2(k >> 1, 17) > 0.45 ? 1 : 0);
    const F = 3.5;

    // Garage level: white piers, a dark opening with a shutter half down, a concrete lintel.
    s.box(um, depth / 2 + 1, g.lo - 0.5, bay, depth - 2, y - g.lo + 0.5 + F, '#bab7b0');
    s.box(um, 1.9, y, bay - 1.2, 0.3, F - 0.7, '#1e2023');
    s.box(um, 1.7, y + 1.9 + hash2(k, 3) * 0.6, bay - 1.2, 0.2, 0.9, hash2(k, 5) > 0.5 ? '#c9ccce' : '#9aa0a5');
    for (const u of [u0 + 0.3, u1 - 0.3]) s.box(u, 1.4, g.lo - 0.5, 0.6, 1.2, y - g.lo + 0.5 + F, WHITE);
    s.box(um, 1.2, y + F - 0.7, bay, 0.5, 0.7, WHITE);
    // A coloured garage number board.
    s.box(um, 0.9, y + F - 0.62, 1.4, 0.15, 0.5, k % 2 ? RED : '#1d3f73');

    for (let f = 1; f < floors; f++) {
      const yf = y + f * F;
      const top = f === floors - 1;
      const v0 = isTower ? -lean - 0.6 : -lean + (f - 1) * 0.7;
      // Balcony slab, white fascia, red railings.
      s.box(um, (v0 + depth) / 2, yf, bay, depth - v0, 0.3, '#c9c6bf', '#a5a29b');
      s.box(um, v0, yf - 0.1, bay, 0.2, 0.5, f % 2 ? WHITE : STEEL);
      for (const h of [0.55, 1.05]) s.box(um, v0 + 0.05, yf + 0.3 + h, bay, 0.09, 0.09, STEEL);
      for (let u = u0 + 1.5; u < u1; u += 1.5) s.box(u, v0 + 0.05, yf + 0.3, 0.07, 0.07, 1.1, STEEL);
      // Rooms behind the balcony: glazed front, some bays left open.
      const roomV = v0 + 3;
      const open = !isTower && !last && top && hash2(k, 29) > 0.55;
      if (!open) {
        s.box(um, (roomV + depth) / 2, yf + 0.3, bay, depth - roomV, F - 0.3, isTower ? '#b04a43' : '#c3c5c4');
        s.box(um, roomV - 0.08, yf + 0.9, bay - 0.8, 0.15, F - 1.5, GLASS);
        for (let u = u0 + 2.6; u < u1 - 1; u += 2.4) s.box(u, roomV - 0.18, yf + 0.9, 0.14, 0.1, F - 1.5, WHITE);
      } else if (hash2(k, 31) > 0.4) {
        // An open terrace with a white awning.
        const c = yf + 0.3;
        for (const u of [u0 + 1.2, u1 - 1.2]) for (const v of [v0 + 1, depth - 2]) s.box(u, v, c, 0.12, 0.12, 2.5, '#d5d7d8');
        s.hipRoof(u0 + 0.7, u1 - 0.7, v0 + 0.5, depth - 1.5, c + 2.5, 1.2, 3, '#f7f7f4');
      }
      people(u0, u1, v0 + 0.8, yf + 0.3, isTower ? 0.35 : 0.6);
      if (open) people(u0, u1, v0 + 2.2, yf + 0.3, 0.4);
    }
    // The red steel frame that carries the balconies: columns, beams and cross-bracing.
    const H = floors * F;
    const vf = -lean - (isTower ? 0.7 : 0.1);
    for (const u of [u0, u1]) s.box(u, vf, g.lo - 0.5, 0.32, 0.32, y - g.lo + 0.5 + H, STEEL);
    for (let f = 1; f <= floors; f++) s.box(um, vf, y + f * F - 0.45, bay, 0.24, 0.24, STEEL);
    if (k % 3 === 0 || isTower)
      for (let f = isTower ? 1 : floors - 1; f < floors; f++) {
        s.beam(u0, vf, y + f * F, u1, vf, y + (f + 1) * F - 0.4, 0.16, STEEL);
        s.beam(u1, vf, y + f * F, u0, vf, y + (f + 1) * F - 0.4, 0.16, STEEL);
      }
    // Roofs.
    if (isTower) {
      if (k === tower) {
        s.box(u1, (vf + depth) / 2, y + H, bay * 2 + 2, depth - vf + 2, 0.5, WHITE, '#8d6a4e');
        s.hipRoof(u0 - 1.6, u1 + bay + 1.6, vf - 1.6, depth + 1.2, y + H + 0.5, 2.2, bay, '#8d6a4e');
        s.box(u1, depth / 2, y + H + 2, 0.25, 0.25, 7, '#d5d7d8');
      }
    } else if (last) {
      s.box(um, depth / 2 - 0.5, y + H, bay + 0.4, depth + 3, 0.4, '#3a3c40', '#2f3134');
      if (k === n - 1) s.hipRoof(u0 - bay - 0.5, u1 + 0.5, -lean, depth + 0.5, y + H + 0.4, 2, bay * 1.2, '#2f3134');
    } else if (hash2(k, 29) <= 0.55) {
      s.box(um, depth / 2 - 0.4, y + H, bay + 0.1, depth + 2.4, 0.35, hash2(k >> 1, 8) > 0.5 ? '#55585c' : '#dfe1e2', hash2(k >> 1, 8) > 0.5 ? '#43464a' : '#eceeef');
    }
  }
  // A white screen wall closes the uphill end.
  const g0 = ground(-1, 1, 0, depth);
  s.box(-0.3, depth / 2, g0.lo - 0.5, 0.6, depth, g0.hi - g0.lo + 7, WHITE);
}

/** A big temporary-looking stand: seats on open scaffolding, a glazed hospitality row and a long white roof. */
function scaffoldStand(s: Site, length: number, tiers: number, ground: Ground, crowd: CrowdSpot[], rng: () => number) {
  const pitch = 0.95;
  const rise = 0.55;
  const depth = tiers * pitch;
  const front = ground(0, length, 0, 1).hi + 2.2;
  const lo = ground(0, length, 0, depth + 5).lo - 0.5;
  // Seating: a stepped deck, with aisles every 14 m.
  for (let t = 0; t < tiers; t++) {
    const y = front + t * rise;
    s.box(length / 2, t * pitch + pitch / 2, y - 0.5, length, pitch, 0.5, '#8d9195', t % 2 ? '#a5a9ad' : '#b1b5b8');
    for (let u = 0.6; u < length - 0.3; u += 0.62) {
      if (u % 14 < 1.2 || rng() < 0.13) continue;
      const [x, z] = s.at(u, t * pitch + 0.5);
      crowd.push({ x, y, z, yaw: s.yaw });
    }
  }
  s.box(length / 2, -0.1, front - 1.1, length, 0.2, 1.3, '#e8eaeb'); // front parapet
  const backY = front + tiers * rise;
  // Hospitality row: glazed, with a terrace of its own.
  s.box(length / 2, depth + 2.6, backY - 0.4, length, 5.2, 0.4, '#d7dadc');
  s.box(length / 2, depth + 3.6, backY, length, 3.2, 3, '#e9ebec');
  s.box(length / 2, depth + 1.95, backY + 0.7, length - 1, 0.15, 1.9, GLASS);
  s.box(length / 2, depth + 0.1, backY + 0.9, length, 0.1, 0.1, '#e8eaeb');
  // Roof: white, sloping forward over the back rows, on slim posts.
  const roofY = backY + 3.3;
  const fv = depth * 0.42;
  const [A, B, C, D] = [s.p(-1, fv, roofY + 1.5), s.p(length + 1, fv, roofY + 1.5), s.p(length + 1, depth + 6, roofY), s.p(-1, depth + 6, roofY)];
  s.fb.quad(A, B, C, D, '#eef0f1');
  const up = (p: V3): V3 => [p[0], p[1] + 0.45, p[2]];
  s.fb.quad(up(A), up(B), up(C), up(D), '#f7f8f8');
  s.fb.quad(A, B, up(B), up(A), '#dfe2e4');
  s.fb.quad(C, D, up(D), up(C), '#dfe2e4');
  s.fb.quad(B, C, up(C), up(B), '#dfe2e4');
  s.fb.quad(D, A, up(A), up(D), '#dfe2e4');
  // Scaffolding: uprights, ledgers and braces under the deck, at the back and at both ends.
  for (let u = 0; u <= length + 0.01; u += length / Math.round(length / 7)) {
    s.box(u, fv + 1, front + (fv / pitch) * rise, 0.14, 0.14, roofY + 1.2 - (front + (fv / pitch) * rise), '#c9cdd0');
    for (const v of [0.2, depth * 0.5, depth + 5]) {
      const topY = v > depth ? roofY : front + (v / pitch) * rise - 0.5;
      s.box(u, v, lo, 0.16, 0.16, topY - lo, '#6d7277');
    }
    s.beam(u, 0.2, lo + 0.4, u, depth + 5, backY - 0.8, 0.12, '#7d8287');
    for (let y = lo + 2.5; y < backY - 1; y += 2.5) s.box(u, depth * 0.5 + ((y - front) / rise) * pitch * 0.25 + 2, y, 0.1, depth * 0.55, 0.1, '#7d8287');
  }
  for (let y = lo + 2.5; y < backY; y += 2.5) s.box(length / 2, depth + 5, y, length, 0.1, 0.1, '#7d8287');
  // Sponsor cloths along the foot.
  const cloth = ['#1b2b4a', '#12a0a8', '#1b2b4a', '#c8262c', '#1b2b4a', '#f3bd12'];
  for (let u = 0, k = 0; u < length - 5; u += 7, k++) s.box(u + 3.5, -0.25, front - 2.2, 6.6, 0.08, 1.05, cloth[k % cloth.length]);
}

/** An open concrete stand: rows of blue seats between white walls, stairs every 12 m, no roof. */
function bleachers(s: Site, length: number, tiers: number, ground: Ground, crowd: CrowdSpot[], rng: () => number) {
  const pitch = 0.95;
  const rise = 0.42;
  const depth = tiers * pitch;
  const g = ground(0, length, 0, depth);
  const lo = g.lo - 0.5;
  const front = ground(0, length, 0, 1).hi + 0.9;
  const bay = length / Math.max(1, Math.round(length / 12));
  for (let t = 0; t < tiers; t++) {
    const y = front + t * rise;
    const v = t * pitch + pitch / 2;
    s.box(length / 2, v, lo, length, pitch, y - lo, '#d9d6cd', '#c9c6bd');
    for (let u = 0; u < length - 0.1; u += bay) s.box(u + bay / 2, v + 0.15, y, bay - 1.5, 0.45, 0.34, t % 2 ? '#1f62b4' : '#2a70c4');
    for (let u = 1; u < length - 0.8; u += 0.62) {
      if (u % bay < 0.9 || u % bay > bay - 0.9 || rng() < 0.6) continue;
      const [x, z] = s.at(u, v);
      crowd.push({ x, y: y + 0.1, z, yaw: s.yaw });
    }
  }
  const top = front + tiers * rise;
  s.box(length / 2, -0.12, lo, length + 0.6, 0.25, front - lo + 0.7, WHITE);
  s.box(length / 2, depth + 0.15, lo, length + 0.6, 0.3, top - lo + 0.9, '#e6e3da', WHITE);
  // Stepped end walls.
  for (const u of [-0.15, length + 0.15]) for (let t = 0; t < tiers; t += 2) s.box(u, (t + 1) * pitch, lo, 0.3, pitch * 2, front + t * rise + 1 - lo, WHITE);
}

/** The round tower at Trois-Rivières: a wide cream drum under a dark skirt roof, a narrower glazed drum and a pointed roof on top. */
function roundTower(s: Site, length: number, depth: number, ground: Ground) {
  const g = ground(0, length);
  const N = 20;
  const R = Math.min(length, depth) / 2;
  const [uc, vc] = [length / 2, depth / 2];
  const at = (k: number, r: number, y: number): V3 => s.p(uc + Math.cos((k / N) * 2 * Math.PI) * r, vc + Math.sin((k / N) * 2 * Math.PI) * r, y);
  /** One ring of the tower, from radius r0 at y0 to r1 at y1. */
  const ring = (r0: number, y0: number, r1: number, y1: number, colour: (k: number) => string) => {
    for (let k = 0; k < N; k++) s.fb.quad(at(k, r0, y0), at(k + 1, r0, y0), at(k + 1, r1, y1), at(k, r1, y1), colour(k));
  };
  const cream = (k: number) => (k % 2 ? '#e3d9c3' : '#ddd2ba');
  const slate = (k: number) => (k % 2 ? '#3a3b3f' : '#424348');
  const trim = () => '#f3efe4';
  /** A band of windows: panes in red frames between cream piers. */
  const windows = (r: number, y: number, h: number, frame: string) => {
    for (let k = 0; k < N; k++) {
      if (k % 2) continue;
      s.fb.quad(at(k - 0.02, r + 0.06, y - 0.15), at(k + 1.02, r + 0.06, y - 0.15), at(k + 1.02, r + 0.06, y + h + 0.15), at(k - 0.02, r + 0.06, y + h + 0.15), frame);
      s.fb.quad(at(k + 0.12, r + 0.12, y), at(k + 0.88, r + 0.12, y), at(k + 0.88, r + 0.12, y + h), at(k + 0.12, r + 0.12, y + h), GLASS);
    }
  };
  const [r1, r2] = [R * 0.94, R * 0.7];
  const y = g.hi;
  ring(r1, g.lo - 0.5, r1, y + 11, cream);
  for (const h of [1.2, 4.8, 8.2]) windows(r1, y + h, 1.8, '#a8322c');
  ring(r1 + 0.15, y + 3.9, r1 + 0.15, y + 4.3, trim);
  // The skirt roof, the upper drum, the pointed roof.
  ring(R + 0.7, y + 10.7, R + 0.7, y + 11.2, trim);
  ring(R + 0.7, y + 11.2, r2, y + 13.6, slate);
  ring(r2, y + 13.4, r2, y + 17.2, cream);
  windows(r2, y + 14.5, 1.7, '#5a4a3c');
  ring(r2 + 0.9, y + 16.9, r2 + 0.9, y + 17.3, trim);
  ring(r2 + 0.9, y + 17.3, 0.2, y + 22, slate);
  s.box(uc, vc, y + 21.8, 0.2, 0.2, 2.6, '#d5d7d8');
}

/** The blocky white building on the back straight: long white boxes with groups of red windows, a taller entrance block with red panels, and flags on the roof. */
function whiteHall(s: Site, length: number, depth: number, ground: Ground) {
  const g = ground(0, length);
  const y = g.hi;
  // Its front never sees the sun, so its white is lifted to still read as white in the shade.
  const lit = (c: string) => new THREE.Color(c).multiplyScalar(1.6);
  const wall = lit('#eeeeea');
  const red = lit('#b3262b');
  /** A white block between u0 and u1, `set` m back from the front, with a parapet. */
  const block = (u0: number, u1: number, set: number, h: number) => {
    const [um, w] = [(u0 + u1) / 2, u1 - u0];
    s.box(um, (set + depth) / 2, g.lo - 0.5, w, depth - set, y - g.lo + 0.5 + h, wall, '#b9bbbb');
    s.box(um, set - 0.05, y + h - 0.7, w + 0.2, 0.3, 0.9, lit('#f8f8f5'));
    s.box(um, set - 0.08, y + 3.9, w, 0.16, 0.3, lit('#c9cac7'));
  };
  const windows = (u0: number, u1: number, set: number, h: number, step: number) => {
    for (let u = u0 + step / 2; u < u1 - 1; u += step) {
      s.box(u, set - 0.05, y + h, step * 0.62, 0.2, 1.7, red);
      for (const o of [-0.16, 0.16]) s.box(u + o * step, set - 0.12, y + h + 0.2, step * 0.24, 0.2, 1.3, GLASS);
    }
  };
  const [a, b, c, d] = [length * 0.4, length * 0.54, length * 0.7, length * 0.86];
  // Left wing, entrance block, middle, a lower wing and a square end block.
  block(0, a, 1.5, 8.6);
  windows(1, a - 1, 1.5, 5.2, 5.2);
  windows(1, a - 1, 1.5, 1.2, 5.2);
  s.box(a * 0.3, 1.35, y + 7.2, a * 0.3, 0.2, 1.1, DARK);
  block(a, b, 0, 12);
  for (const u of [a + 1.2, b - 1.2]) s.box(u, -0.06, y, 1.7, 0.2, 11, red);
  s.box((a + b) / 2, -0.1, y + 8, (b - a) * 0.6, 0.2, 2, DARK);
  s.box((a + b) / 2, -0.1, y + 0.2, (b - a) * 0.55, 0.2, 5.6, GLASS);
  block(b, c, 2.5, 9.6);
  windows(b + 0.5, c - 0.5, 2.5, 5.4, 4.6);
  block(c, d, 1, 6.4);
  windows(c + 0.5, d - 0.5, 1, 1.4, 5);
  block(d, length, 0, 9.6);
  windows(d + 0.5, length - 0.5, 0, 5.6, 4.4);
  // Air handling on the roofs.
  for (const [u, h] of [[a * 0.35, 8.6], [a * 0.7, 8.6], [(c + d) / 2, 6.4]]) s.box(u, depth * 0.6, y + h, 4, 3, 1.5, '#a4a8ab');
  // Flags on the entrance block: Canada's red, white and red, and Quebec's blue with a white cross.
  const flag = (u: number, canada: boolean) => {
    const top = y + 18;
    s.box(u, 1.2, y + 12, 0.14, 0.14, 6.2, '#d5d7d8');
    if (canada) {
      s.box(u + 1.5, 1.2, top - 1.6, 2.8, 0.06, 1.5, '#f4f4f1');
      for (const o of [0.45, 2.55]) s.box(u + o, 1.2, top - 1.6, 0.7, 0.1, 1.5, '#d8232a');
      s.box(u + 1.5, 1.2, top - 1.2, 0.6, 0.1, 0.7, '#d8232a');
    } else {
      s.box(u + 1.4, 1.2, top - 1.6, 2.6, 0.06, 1.5, '#1f4f9e');
      s.box(u + 1.4, 1.2, top - 1.0, 2.6, 0.1, 0.3, '#f4f4f1');
      s.box(u + 1.4, 1.2, top - 1.6, 0.3, 0.1, 1.5, '#f4f4f1');
    }
  };
  flag(a + 2, false);
  flag(b - 5, true);
}

/** A tall steel lattice mast with aerials. */
function mast(s: Site, w: number, ground: Ground) {
  const y = ground(0, w, 0, w).lo - 0.5;
  const H = 46;
  const steel = '#8b9094';
  const n = 12;
  // Half-width at a share of the height.
  const hw = (f: number) => (w / 2) * (1 - 0.72 * f);
  const c = w / 2;
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let k = 0; k < n; k++) {
    const [f0, f1] = [k / n, (k + 1) / n];
    for (let i = 0; i < 4; i++) {
      const [[a, b], [d, e]] = [corners[i], corners[(i + 1) % 4]];
      s.beam(c + a * hw(f0), c + b * hw(f0), y + f0 * H, c + a * hw(f1), c + b * hw(f1), y + f1 * H, 0.2, steel);
      s.beam(c + a * hw(f0), c + b * hw(f0), y + f0 * H, c + d * hw(f1), c + e * hw(f1), y + f1 * H, 0.1, steel);
      s.beam(c + a * hw(f1), c + b * hw(f1), y + f1 * H, c + d * hw(f1), c + e * hw(f1), y + f1 * H, 0.1, steel);
    }
  }
  for (const [h, o] of [[H - 3, 0.9], [H - 5, -0.9], [H - 13, 1.1]]) s.box(c + o, c, y + h, 0.5, 0.5, 2.6, '#e4e6e7');
}

/** The modern Formula 1 pits up on the hill behind: long, grey, with a white wave of roofs and red stair towers. */
function modernPits(s: Site, length: number, depth: number, ground: Ground) {
  const seg = 24;
  const g = ground(0, length);
  const y = g.hi;
  s.box(length / 2, depth / 2, g.lo - 1, length, depth, y - g.lo + 1 + 8.5, '#c6c9cb', '#9a9ea1');
  for (const h of [1.4, 5]) s.box(length / 2, -0.1, y + h, length - 3, 0.3, 1.9, '#3a4754');
  for (let u = 0; u < length - 1; u += seg) {
    const w = Math.min(seg, length - u);
    s.box(u + w / 2, depth / 2 - 1, y + 8.5, w - 1, depth - 3, 2.6, '#cfd3d6');
    s.box(u + w / 2, -0.4 + 1, y + 9, w - 1.4, 0.3, 1.6, '#3a4754');
    s.box(u + w / 2, depth / 2 - 1, y + 11.1, w - 0.3, depth + 4, 0.6, WHITE, '#f8f8f6');
    s.box(u + 0.5, -1, y - 1, 3.2, 3, 12, STEEL);
  }
}

/** The half-timbered house by Eau Rouge: white walls, dark beams, a big steep slate roof. */
function chalet(s: Site, length: number, depth: number, ground: Ground) {
  const g = ground(0, length);
  const base = g.hi + 1;
  s.box(length / 2, depth / 2, g.lo - 0.5, length + 3, depth + 3, base - g.lo + 0.5, '#6f6a63', '#8d877e');
  const H = 5.6;
  s.box(length / 2, depth / 2, base, length, depth, H, '#f3f1ea');
  const beam = '#2f2925';
  for (const v of [-0.06, depth + 0.06]) {
    for (let u = 0; u <= length + 0.01; u += length / 7) s.box(u, v, base, 0.3, 0.14, H, beam);
    for (const h of [0, 2.7, H - 0.3]) s.box(length / 2, v, base + h, length, 0.14, 0.3, beam);
    for (const u of [length * 0.22, length * 0.5, length * 0.78]) s.box(u, v, base + 0.7, 1.5, 0.16, 1.6, GLASS);
  }
  for (const u of [-0.06, length + 0.06]) {
    for (let v = 0; v <= depth + 0.01; v += depth / 5) s.box(u, v, base, 0.14, 0.3, H, beam);
    for (const h of [0, 2.7, H - 0.3]) s.box(u, depth / 2, base + h, 0.14, depth, 0.3, beam);
  }
  s.hipRoof(-1.2, length + 1.2, -1.2, depth + 1.2, base + H, 6.6, length * 0.42, '#4b4f55');
  s.box(length * 0.32, depth * 0.62, base + H + 3, 1, 1, 5, '#7b5a4a');
  // Dormers in the front slope.
  for (const u of [length * 0.35, length * 0.65]) {
    s.box(u, depth * 0.16, base + H + 0.6, 1.8, 2.2, 1.7, '#f3f1ea', '#4b4f55');
    s.box(u, depth * 0.16 - 1.15, base + H + 0.9, 1.1, 0.1, 1.1, GLASS);
  }
}

const PAINT: Record<string, string> = { red: RED, yellow: YELLOW, black: '#26272a', white: WHITE };

type Span = [[number, number], [number, number]];

/**
 * The part of a wall step a-b that no wall in `built` already stands on, or null if there is none.
 * The start spur runs along the end of the lap, so both can ask for the same wall; two in one place flicker.
 */
function openPart([a, b]: Span, built: Span[]): Span | null {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const l = Math.hypot(dx, dz);
  if (l < 1e-6) return null;
  let [from, to] = [0, l];
  for (const wall of built) {
    if (Math.abs(wall[0][0] - a[0]) > 6 || Math.abs(wall[0][1] - a[1]) > 6) continue;
    const across = wall.map((p) => Math.abs((p[0] - a[0]) * dz - (p[1] - a[1]) * dx) / l);
    if (Math.max(...across) > 0.3) continue;
    const [u0, u1] = wall.map((p) => ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l).sort((p, q) => p - q);
    if (u0 <= from + 0.01) from = Math.max(from, u1);
    if (u1 >= to - 0.01) to = Math.min(to, u0);
    if (to - from < 0.05) return null;
  }
  const at = (u: number): [number, number] => [a[0] + (dx * u) / l, a[1] + (dz * u) / l];
  return [from > 0 ? at(from) : a, to < l ? at(to) : b];
}

/**
 * Barriers beside a route: `tyres` are painted tyre stacks two deep in long
 * blocks of colour, `concrete` is a white block wall (with sponsor cloths if
 * `banners`), `blocks` are red and white plastic blocks end to end, `pitwall` is a wall with a green fence on top, `shared` is the one
 * wall between two roads side by side (`gap` is half the room between them), its
 * far end capped with a tyre stack, `armco` is three steel rails with the top one painted, and `none` just leaves the default wall out.
 */
function buildBarriers(group: THREE.Group, barriers: Barrier[], ctx: LandmarkContext, add: (fb: FlatBuilder, name: string) => void) {
  const fb = new FlatBuilder();
  const stacks: { x: number; y: number; z: number; colour: string; front: boolean }[] = [];
  /** Concrete, block and pit walls of the runs built so far. */
  const built: Span[] = [];
  const cloths = ['#f5f5f2', '#f5f5f2', '#1b2b4a', '#f5f5f2', '#12a0a8', '#1b2b4a'];
  for (const b of barriers) {
    const path = ctx.pathById(b.path);
    if (!path || b.style === 'none') continue;
    const sign = b.side === 'right' ? 1 : -1;
    const lat = sign * (path.width / 2 + (b.gap ?? 2.4));
    const colours = (b.colours ?? ['yellow', 'red']).map((c) => PAINT[c] ?? c);
    const block = b.block ?? 6;
    if (b.style === 'tyres') {
      const d = 0.8;
      for (const row of [0, 1]) {
        const l = lat + sign * row * 0.72;
        const from = b.from + row * d * 0.5;
        let prev: [number, number] | null = null;
        // Step by real distance, so stacks stay side by side on the outside of a bend.
        for (let s = from; s <= b.to; s += 0.1) {
          const q = path.pointAt(s, l);
          if (prev && Math.hypot(q[0] - prev[0], q[1] - prev[1]) < d) continue;
          prev = q;
          // Keep off any other road (a tight gap may come a little closer).
          if (ctx.drivableDist(q[0], q[1]) < Math.min(0.8, (b.gap ?? 2.4) - 1.5)) continue;
          const c = colours[Math.floor((s - b.from) / block) % colours.length];
          stacks.push({ x: q[0], y: ctx.groundAt(q[0], q[1]), z: q[1], colour: c, front: row === 0 });
        }
      }
      continue;
    }
    if (b.style === 'armco') {
      // Three steel rails on posts, the top one painted.
      const paint = b.colours?.[0] ?? '#a9afb4';
      let prev: [number, number] | null = null;
      for (let s = b.from; s < b.to + 1.99; s += 2) {
        const q = path.pointAt(Math.min(b.to, s), lat);
        const ok = ctx.drivableDist(q[0], q[1]) > Math.min(0.9, (b.gap ?? 2.4) - 1);
        if (ok && prev) {
          const [ya, yb] = [ctx.groundAt(prev[0], prev[1]), ctx.groundAt(q[0], q[1])];
          fb.box(q[0], yb - 0.4, q[1], 0, 0.14, 1.6, 0.14, '#6f757a');
          for (const [h, c] of [[0.18, '#9ba1a6'], [0.52, '#b0b5b9'], [0.86, paint]] as [number, string][]) fb.wall(prev[0], prev[1], ya + h, q[0], q[1], yb + h, 0.27, 0.12, c, c, 0);
        }
        prev = ok ? q : null;
      }
      continue;
    }
    if (b.style === 'shared') {
      const n = Math.max(1, Math.round((b.to - b.from) / 2));
      const at = (i: number) => path.pointAt(b.from + ((b.to - b.from) * i) / n, lat);
      for (let i = 0; i < n; i++) {
        const [p, q] = [at(i), at(i + 1)];
        const [yp, yq] = [ctx.groundAt(p[0], p[1]), ctx.groundAt(q[0], q[1])];
        // A kerbed footing fills the gap between the roads; red and yellow, like the kerbs.
        const paint = b.colours ? colours[i % colours.length] : i % 2 ? RED : YELLOW;
        fb.wall(p[0], p[1], yp, q[0], q[1], yq, 0.24, (b.gap ?? 1) * 2 + 0.2, paint, paint, 0.6);
        fb.wall(p[0], p[1], yp, q[0], q[1], yq, 1.1, 0.5, i % 2 ? CONCRETE : '#c6c3bb', CONCRETE_TOP);
      }
      const e = at(n);
      stacks.push({ x: e[0], y: ctx.groundAt(e[0], e[1]) + 0.2, z: e[1], colour: RED, front: true });
      continue;
    }
    let prev: [number, number] | null = null;
    let k = 0;
    const own: Span[] = [];
    for (let s = b.from; s <= b.to + 0.01; s += 2) {
      const q = path.pointAt(s, lat);
      const ok = ctx.drivableDist(q[0], q[1]) > 0.8;
      const open = ok && prev ? openPart([prev, q], built) : null;
      if (open) {
        const [p0, p1] = open;
        own.push(open);
        const [ya, yb] = [ctx.groundAt(p0[0], p0[1]), ctx.groundAt(p1[0], p1[1])];
        const shade = k % 2 ? CONCRETE : '#c6c3bb';
        if (b.style === 'blocks') {
          // One block per step: a wide foot, a narrower top, and a gap to the next.
          const c = (b.colours ?? ['red', 'white']).map((v) => PAINT[v] ?? v)[k % (b.colours?.length ?? 2)];
          const e: [number, number] = [p0[0] + (p1[0] - p0[0]) * 0.96, p0[1] + (p1[1] - p0[1]) * 0.96];
          fb.wall(p0[0], p0[1], ya, e[0], e[1], yb, 0.32, 0.62, c, c);
          fb.wall(p0[0], p0[1], ya + 0.32, e[0], e[1], yb + 0.32, 0.6, 0.36, c, c, 0);
        } else fb.wall(p0[0], p0[1], ya, p1[0], p1[1], yb, 1.05, 0.55, shade, CONCRETE_TOP);
        const d = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1;
        // Unit vector from the wall towards the road.
        const [nx, nz] = [((p1[1] - p0[1]) / d) * sign, (-(p1[0] - p0[0]) / d) * sign];
        if (b.banners) {
          const c = cloths[Math.floor(k / 3) % cloths.length];
          for (const f of [0.31, -0.31]) {
            const [ox, oz] = [nx * f, nz * f];
            fb.wall(p0[0] + ox, p0[1] + oz, ya + 0.14, p1[0] + ox, p1[1] + oz, yb + 0.14, 0.78, 0.05, c, c, 0);
          }
        }
        if (b.style === 'pitwall') {
          const green = '#2f6b45';
          fb.box(p1[0], yb + 1, p1[1], 0, 0.1, 1.9, 0.1, green);
          for (const h of [1.5, 2.1, 2.8]) fb.wall(p0[0], p0[1], ya + h, p1[0], p1[1], yb + h, 0.07, 0.05, green, green, 0);
        }
      }
      if (b.fence && ok && prev) {
        // A wire fence 2 m further back: posts, and three wires.
        const [f0, f1] = [path.pointAt(s - 2, lat + sign * 2), path.pointAt(s, lat + sign * 2)];
        if (ctx.drivableDist(f1[0], f1[1]) > 1.5 && ctx.drivableDist(f0[0], f0[1]) > 1.5) {
          const [g0, g1] = [ctx.groundAt(f0[0], f0[1]), ctx.groundAt(f1[0], f1[1])];
          if (k % 2 === 0) fb.box(f1[0], g1 - 0.3, f1[1], 0, 0.08, 2.9, 0.08, '#a9adb0');
          for (const h of [0.9, 1.7, 2.5]) fb.wall(f0[0], f0[1], g0 + h, f1[0], f1[1], g1 + h, 0.035, 0.03, '#b4b8bb', '#b4b8bb', 0);
        }
      }
      prev = ok ? q : null;
      k++;
    }
    built.push(...own);
  }
  add(fb, 'Walls_Barriers');
  if (!stacks.length) return;
  // A stack of tyres, bulging where each one does; the row behind is a plain drum.
  const profile = [[0.33, 0], [0.4, 0.27], [0.33, 0.54], [0.4, 0.81], [0.33, 1.08], [0.15, 1.02]].map(([r, y]) => new THREE.Vector2(r, y));
  const lathe = new THREE.LatheGeometry(profile, 7);
  const drum = new THREE.CylinderGeometry(0.38, 0.38, 1.08, 7, 1);
  drum.translate(0, 0.54, 0);
  const mat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.92, side: THREE.DoubleSide });
  const m4 = new THREE.Matrix4();
  for (const front of [true, false]) {
    const list = stacks.filter((t) => t.front === front);
    const inst = new THREE.InstancedMesh(front ? lathe : drum, mat, list.length);
    list.forEach((t, i) => {
      m4.makeTranslation(t.x, t.y - 0.06, t.z);
      inst.setMatrixAt(i, m4);
      inst.setColorAt(i, new THREE.Color(t.colour).offsetHSL(0, 0, (hash2(i, 41) - 0.5) * 0.05));
    });
    inst.name = front ? 'TyreWalls' : 'TyreWallsBack';
    inst.castShadow = front;
    inst.receiveShadow = true;
    group.add(inst);
  }
}

/** Painted kerbs along a stretch of road: `width` m of stripes from the road's edge outwards, on both asphalt and run-off. */
function buildKerbs(kerbs: KerbRun[], ctx: LandmarkContext, add: (fb: FlatBuilder, name: string) => void) {
  const fb = new FlatBuilder();
  for (const r of kerbs) {
    const path = ctx.pathById(r.path);
    if (!path) continue;
    const sign = r.side === 'right' ? 1 : -1;
    const hw = path.width / 2;
    const colours = (r.colours ?? ['red', 'yellow']).map((c) => PAINT[c] ?? c);
    const stripe = r.stripe ?? 1.6;
    const l0 = sign * (hw - 0.5);
    const l1 = sign * (hw - 0.5 + r.width);
    let k = 0;
    for (let s = r.from; s < r.to; s += stripe, k++) {
      const e = Math.min(r.to, s + stripe);
      // Ease the width in and out at the ends.
      const w = (q: number) => l0 + (l1 - l0) * Math.min(1, (q - r.from) / 5, (r.to - q) / 5);
      const pts = [path.pointAt(s, l0), path.pointAt(e, l0), path.pointAt(e, w(e)), path.pointAt(s, w(s))];
      if (r.width > 1 && ctx.drivableDist(...path.pointAt(s, sign * (hw + r.width - 0.5))) < 0.2) continue;
      const y = (q: [number, number], up: number) => ctx.groundAt(q[0], q[1]) + up;
      const [a, b, c, d] = pts;
      fb.quad([a[0], y(a, 0.22), a[1]], [b[0], y(b, 0.22), b[1]], [c[0], y(c, 0.17), c[1]], [d[0], y(d, 0.17), d[1]], colours[k % colours.length]);
      // The kerb's outer face, down to the ground.
      fb.quad([d[0], y(d, 0.17), d[1]], [c[0], y(c, 0.17), c[1]], [c[0], y(c, -0.3), c[1]], [d[0], y(d, -0.3), d[1]], colours[k % colours.length]);
    }
  }
  add(fb, 'KerbsPainted');
}
