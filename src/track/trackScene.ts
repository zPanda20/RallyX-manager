/**
 * Builds the 3D track from a Track: terrain, road ribbons, kerbs, walls,
 * tyre stacks, start gantry, grandstands with crowd, paddock, trees and
 * distant hills. Grandstands, paddock and colours come from the track's
 * scenery tags (see scenery.ts). Low-poly and flat-shaded to match the car.
 *
 * Plan x/z map straight to three.js x/z (y up), so a top-down view matches
 * the drawing the track was traced from.
 */
import * as THREE from 'three';
import { createRng, hash2 } from '../sim/rng';
import { buildBackdrop } from './backdrop';
import { buildFalls, readFalls } from './brazil';
import { buildBridge } from './bridge';
import { buildSkyline } from './city';
import { buildCoast, readCoast } from './coast';
import { FlatBuilder } from './flatBuilder';
import { buildHarbour, readHarbour } from './harbour';
import { buildGroundPaint } from './groundPaint';
import { buildLandmarks } from './landmarks';
import { buildNightSky, FloodField, Glows } from './night';
import { buildGlacierFront, buildIceCut, buildSteam, buildWaters, readGlacier, readWaters } from './iceland';
import { readShelf } from './usa';
import { buildMonoliths, readCreek, readMonolith } from './outback';
import { circuitHalfWidth, readScenery, type Rect, type ReliefTag, type Theme } from './scenery';
import { TrackPath } from './trackPath';
import { bridgeHeight, ROAD_LIFT, type Track } from './track';
import type { PathId } from './trackTypes';
import { asphaltIn, buildOvercast, hazeBackdrop, SHINE, themeIn, wetRoad } from './weatherLook';
import type { Weather } from '../sim/types';
import { cityLights, floodlights, palms, streetLamps, type NightKit } from './yas';


// Fixed colours; the ground, dirt and plants come from the track's theme.
const COL = {
  asphalt: '#4b4c4f',
  asphaltDark: '#424346',
  ice: '#dcebf3',
  iceLine: '#c2dcea',
  concrete: '#b3b1aa',
  concreteTop: '#e9e7e1',
  kerbRed: '#c8262c',
  kerbWhite: '#f1f1ee',
  line: '#f4f4f0',
};

export interface TrackScene {
  group: THREE.Group;
  /** Ground height including the scenery hills (what things outside the track stand on). */
  groundAt(x: number, z: number): number;
  /** Height of the drivable surface (road) at a plan position. */
  roadHeightAt(x: number, z: number): number;
}

const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Heights between the points of a `relief` grid. */
function readRelief({ x: x0, z: z0, step, rows }: ReliefTag): (x: number, z: number) => number {
  return (x, z) => {
    const u = Math.max(0, Math.min(rows[0].length - 1.001, (x - x0) / step));
    const v = Math.max(0, Math.min(rows.length - 1.001, (z - z0) / step));
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const along = (row: number[]) => row[i] + (row[i + 1] - row[i]) * (u - i);
    return along(rows[j]) + (along(rows[j + 1]) - along(rows[j])) * (v - j);
  };
}

export function buildTrackScene(track: Track, opts: { teamColours?: [string, string][]; weather?: Weather } = {}): TrackScene {
  const weather = opts.weather ?? 'dry';
  const group = new THREE.Group();
  group.name = 'Track';
  const rng = createRng(1301);

  const [bx0, bz0, bx1, bz1] = track.bounds();
  const main = track.paths.main;
  const scenery = readScenery(track.def);
  const theme = themeIn(scenery.theme, weather);

  // Paddock: a flat service area (none if the track doesn't tag one).
  const paddock: Rect = scenery.paddock ?? { x0: 1e9, z0: 1e9, x1: 1e9, z1: 1e9 };
  const inRect = (r: Rect, x: number, z: number, pad = 0) => x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad;
  const paved = (x: number, z: number, pad = 0) => inRect(paddock, x, z, pad) || scenery.aprons.some((r) => inRect(r, x, z, pad));

  // Decorative circuits (scenery only: no car ever drives them).
  const circuits = scenery.circuits.map((c) => ({ c, path: new TrackPath({ closed: false, width: c.width, points: c.points }), half: circuitHalfWidth(c) }));
  const pathById = (id: string) => (track.paths as Record<string, TrackPath>)[id] ?? circuits.find((d) => d.c.id === id)?.path;

  // Stretches with a barrier or a painted kerb of their own leave the default one out.
  const within = (runs: { path: string; side: string; from: number; to: number }[], id: string, side: number, s: number) =>
    runs.some((r) => r.path === id && (r.side === 'right') === side > 0 && s >= r.from && s <= r.to);
  const pavedAreas = scenery.landmarks.filter((l) => l.style === 'paved-area').map((l) => l.points ?? []);
  const onPavedArea = (x: number, z: number) => pavedAreas.some((ring) => inPolygon(ring, x, z) || ring.some((a, i) => distToSegment(x, z, a, ring[(i + 1) % ring.length]) < 8));
  const patchAt = (x: number, z: number) => scenery.patches.find((p) => inPolygon(p.points, x, z));

  // The dressed area: the track plus any decorative circuits around it.
  let [ex0, ez0, ex1, ez1] = [bx0, bz0, bx1, bz1];
  for (const { path, half } of circuits) {
    for (let i = 0; i < path.count; i++) {
      ex0 = Math.min(ex0, path.xs[i] - half);
      ex1 = Math.max(ex1, path.xs[i] + half);
      ez0 = Math.min(ez0, path.zs[i] - half);
      ez1 = Math.max(ez1, path.zs[i] + half);
    }
  }

  // Road distance on a coarse lookup grid (brute force once, then bilinear).
  // A decorative circuit counts as road out to the edge of its run-off.
  const roads = [
    ...Object.values(track.paths).map((p) => ({ p, half: p.width / 2 })),
    ...circuits.map((d) => ({ p: d.path, half: d.half })),
  ];
  const nearDist = makeRoadDistanceField(roads, ex0 - 300, ez0 - 300, ex1 + 300, ez1 + 300, 4);
  // Distance to the drivable roads alone (where a decorative circuit meets them, its walls open up).
  const rxField = circuits.length ? makeRoadDistanceField(roads.slice(0, Object.keys(track.paths).length), bx0 - 60, bz0 - 60, bx1 + 60, bz1 + 60, 4) : null;
  const rxDist = (x: number, z: number) => {
    if (!rxField) return roadDist(x, z);
    const cx = Math.max(bx0 - 60, Math.min(bx1 + 60, x));
    const cz = Math.max(bz0 - 60, Math.min(bz1 + 60, z));
    return rxField(cx, cz) + Math.hypot(x - cx, z - cz);
  };
  const roadDist = (x: number, z: number) => {
    // Outside the lookup grid: distance to the grid edge plus what the edge holds.
    const cx = Math.max(ex0 - 300, Math.min(ex1 + 300, x));
    const cz = Math.max(ez0 - 300, Math.min(ez1 + 300, z));
    return nearDist(cx, cz) + Math.hypot(x - cx, z - cz);
  };

  const hills = (x: number, z: number) =>
    theme.hills *
    (10 * Math.sin(x / 75 + 1.3) * Math.cos(z / 60 - 0.4) + 6 * Math.sin((x + 1.7 * z) / 41) + 30 * Math.sin(x / 260 + 0.7) * Math.cos(z / 210 + 1.1));
  // Far from the track the hillside's tilt levels off (so it doesn't climb for kilometres).
  const PLANE_REACH = 220;
  const coast = scenery.coast && readCoast(scenery.coast);
  const relief = scenery.relief && readRelief(scenery.relief);
  const creek = scenery.creek && readCreek(scenery.creek);
  const glacier = scenery.glacier && readGlacier(scenery.glacier);
  const falls = scenery.falls && readFalls(scenery.falls);
  const waters = scenery.pools.length || scenery.rivers.length ? readWaters(scenery.pools, scenery.rivers) : null;
  const gapAt = (x: number, z: number) => {
    const gap = track.def.gap?.main;
    if (!gap) return false;
    const p = main.project(x, z);
    return p.dist < main.width / 2 && p.s > gap[0] && p.s < gap[1];
  };
  const shelves = scenery.shelves.map((t) => readShelf(t, track.paths));
  /** The ground without the giant rocks that stand on it. */
  const landAt = (x: number, z: number) => {
    const rd = roadDist(x, z);
    const pad = paved(x, z, 12) ? 0 : 1;
    const cx = Math.max(bx0 - PLANE_REACH, Math.min(bx1 + PLANE_REACH, x));
    const cz = Math.max(bz0 - PLANE_REACH, Math.min(bz1 + PLANE_REACH, z));
    const base = cx === x && cz === z ? track.heightAt(x, z) : track.heightAt(cx, cz);
    const level = creek ? smooth(20, 90, creek.dist(x, z)) : 1; // the plain stays level along a creek
    const plain = base + hills(x, z) * smooth(30, 150, rd) * (1 + 1.5 * smooth(250, 1200, rd)) * pad * level;
    const real = relief ? plain + (relief(x, z) - plain) * smooth(20, 90, rd) * pad : plain;
    const land = shelves.reduce((h, shelf) => shelf(x, z, h), real);
    if (creek) return creek.terrain(x, z, land, rd);
    if (glacier || falls || waters) {
      const raised = glacier ? glacier.terrain(x, z, land, rd) : falls ? falls.terrain(x, z, land, rd) : land;
      return waters ? waters.terrain(x, z, raised, rd) : raised;
    }
    return coast ? coast.terrain(x, z, land) : land;
  };
  const rocks = scenery.monoliths.map(readMonolith);
  const rockFoot = rocks.map((r) => landAt(...r.centre));
  const groundAt = (x: number, z: number) => {
    const land = landAt(x, z);
    return rocks.reduce((top, r, i) => {
      const h = r.tag.far ? 0 : r.height(x, z);
      return h > 0 ? Math.max(top, rockFoot[i] + h) : top;
    }, land);
  };
  const centre: [number, number] = [(bx0 + bx1) / 2, (bz0 + bz1) / 2];
  const harbour = scenery.harbour && readHarbour(scenery.harbour, centre);
  // Where the lap crosses over itself, the bridge is the road you can see.
  const bridge = track.def.elevation.bridge;
  const roadHeightAt = (x: number, z: number) => {
    const onDeck = bridge && Math.abs((x - bridge.x) * -bridge.dirZ + (z - bridge.z) * bridge.dirX) <= main.width / 2;
    return ((onDeck && bridgeHeight(bridge, x, z)) || track.heightAt(x, z)) + ROAD_LIFT.main;
  };

  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });

  // Lamps, their glow and the surfaces they light (all empty on a day track).
  const kit: NightKit = { unlit: new FlatBuilder(), cloth: new FlatBuilder(), glows: new Glows(), flood: new FloodField() };

  // --- Terrain ---------------------------------------------------------------
  {
    const fb = new FlatBuilder();
    // Fine cells around the track, growing coarser out to the horizon.
    const axis = (lo: number, hi: number, cell: number, far: number) => {
      const out: number[] = [];
      const a = Math.floor(lo / cell) * cell;
      const b = Math.ceil(hi / cell) * cell;
      for (let v = a; v <= b; v += cell) out.push(v);
      for (let c = cell * 1.3, v = a - c; v > a - far; c *= 1.3, v -= c) out.unshift(v);
      for (let c = cell * 1.3, v = b + c; v < b + far; c *= 1.3, v += c) out.push(v);
      return out;
    };
    // Cells grow a little where the dressed area is big, to keep the triangle count in check.
    const cell = (ex1 - ex0) * (ez1 - ez0) > 4 * (bx1 - bx0 + 520) * (bz1 - bz0 + 480) ? 6 : 5;
    const X = axis(Math.min(bx0 - 260, ex0 - 80), Math.max(bx1 + 260, ex1 + 80), cell, 2900);
    const Z = axis(Math.min(bz0 - 240, ez0 - 80), Math.max(bz1 + 240, ez1 + 80), cell, 2900);
    const nx = X.length - 1;
    const nz = Z.length - 1;
    const H = new Float32Array((nx + 1) * (nz + 1));
    const RD = new Float32Array((nx + 1) * (nz + 1));
    for (let j = 0; j <= nz; j++) {
      for (let i = 0; i <= nx; i++) {
        const x = X[i];
        const z = Z[j];
        const rd = roadDist(x, z);
        let h = landAt(x, z);
        if (rd < 0.5) h -= gapAt(x, z) ? 1.2 : 0.45; // tuck the ground under the road (further where a gap's sides are steep)
        else if (rd > 7 && !theme.bare && !paved(x, z, 4) && !onPavedArea(x, z)) h += (hash2(i, j) - 0.5) * Math.min(theme.city ? 0.1 : 0.9, (rd - 7) * 0.06);
        if (harbour) h = harbour.terrain(x, z, h);
        if (scenery.pit && inRect(scenery.pit, x, z, -1)) h = scenery.pit.level;
        if (scenery.paint && inRect(scenery.paint, x, z, -4)) h -= 0.25; // clear of the paint laid over it
        H[j * (nx + 1) + i] = h;
        RD[j * (nx + 1) + i] = rd;
      }
    }
    const v = (i: number, j: number): [number, number, number] => [X[i], H[j * (nx + 1) + i], Z[j]];
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const rd = (RD[j * (nx + 1) + i] + RD[j * (nx + 1) + i + 1] + RD[(j + 1) * (nx + 1) + i] + RD[(j + 1) * (nx + 1) + i + 1]) / 4;
        const cx = (X[i] + X[i + 1]) / 2;
        const cz = (Z[j] + Z[j + 1]) / 2;
        const flip = hash2(i + 7, j + 3) > 0.5;
        for (let t = 0; t < 2; t++) {
          const patch = patchAt(cx, cz);
          const colour = patch
            ? new THREE.Color(patch.colour).offsetHSL(0, 0, (hash2(i * 2 + t, j) - 0.5) * 0.04)
            : terrainColour(theme, rd, paved(cx, cz), hash2(i * 2 + t, j), cx, cz);
          if (scenery.creek && creek && creek.dist(cx, cz) < scenery.creek.width / 2 + 1) colour.set(scenery.creek.colour ?? '#e2b98a').offsetHSL(0, 0, (hash2(i * 2 + t, j) - 0.5) * 0.05);
          if (theme.snow && !patch && rd > 9) {
            // Old snow lies in patches first, joining up higher on. Far off, where the cells are long and thin, one even snow line.
            const lie = rd > 450 ? 0.5 : 0.5 + 0.3 * Math.sin(cx / 17 + 2 * Math.sin(cz / 23)) + 0.2 * (hash2(i * 2 + t, j + 11) - 0.5);
            const cover = (H[j * (nx + 1) + i] - theme.snow.from) / (theme.snow.full - theme.snow.from);
            if (cover > lie) colour.set('#eef3f8').offsetHSL(0, 0, (hash2(i * 2 + t, j) - 0.5) * 0.04);
          }
          if (theme.rock && rd > 3 && !paved(cx, cz, 26)) {
            // Steep faces are bare rock, in level layers.
            const k = j * (nx + 1) + i;
            const rise = Math.hypot((H[k + 1] - H[k] + H[k + nx + 2] - H[k + nx + 1]) / (X[i + 1] - X[i]), (H[k + nx + 1] - H[k] + H[k + nx + 2] - H[k + 1]) / (Z[j + 1] - Z[j])) / 2;
            if (rise > 0.45) {
              const mid = (H[k + 1] + H[k + nx + 1] + (t ? H[k + nx + 2] : H[k])) / 3;
              const layer = Math.floor(mid / 2.2 + 0.5 * Math.sin(cx / 40) + 0.4 * Math.sin(cz / 31));
              colour.set(theme.rock[((layer % theme.rock.length) + theme.rock.length) % theme.rock.length]).offsetHSL(0, 0, (hash2(i * 2 + t, j) - 0.5) * 0.05);
            }
          }
          const onIce = glacier && glacier.depth(cx, cz) > -6;
          if (onIce || waters) {
            const k = j * (nx + 1) + i;
            const rise = Math.hypot((H[k + 1] - H[k]) / (X[i + 1] - X[i]), (H[k + nx + 1] - H[k]) / (Z[j + 1] - Z[j]));
            const shore = waters?.shore(cx, cz);
            if (onIce) colour.copy(glacier.colour(cx, cz, rise, hash2(i * 2 + t, j)));
            else if (shore && rd > 0) colour.set(shore).offsetHSL(0, 0, (hash2(i * 2 + t, j) - 0.5) * 0.05);
          }
          if (!flip) {
            if (t === 0) fb.tri(v(i, j), v(i, j + 1), v(i + 1, j), colour);
            else fb.tri(v(i + 1, j), v(i, j + 1), v(i + 1, j + 1), colour);
          } else {
            if (t === 0) fb.tri(v(i, j), v(i, j + 1), v(i + 1, j + 1), colour);
            else fb.tri(v(i, j), v(i + 1, j + 1), v(i + 1, j), colour);
          }
        }
      }
    }
    const terrain = new THREE.Mesh(fb.build(), mat);
    terrain.name = 'Terrain';
    terrain.receiveShadow = true;
    group.add(terrain);
  }

  // --- Roads -------------------------------------------------------------------
  const asphalt = { line: asphaltIn(theme.road?.[1] ?? COL.asphaltDark, weather), road: asphaltIn(theme.road?.[0] ?? COL.asphalt, weather) };
  for (const id of ['main', 'joker', 'start'] as PathId[]) {
    const path = track.paths[id];
    const fb = new FlatBuilder();
    /** What wetRoad() needs to know about each vertex, in the order quad() makes them. */
    const soak: number[] = [];
    const hw = path.width / 2;
    const lats = [-hw, -hw * 0.45, 0, hw * 0.45, hw];
    const step = 2;
    const n = Math.ceil(path.length / step);
    const lift = ROAD_LIFT[id];
    /** Down in a gap the lap jumps over: bare rock, just below the joker's road. */
    const inGap = (s: number) => id === 'main' && track.def.gap !== undefined && s > track.def.gap.main[0] + 1 && s < track.def.gap.main[1] - 1;
    const row = (s: number) =>
      lats.map((l) => {
        const [x, z] = path.pointAt(s, l);
        return [x, track.heightOn(id, s, x, z) + (inGap(s) ? 0.02 : lift), z] as [number, number, number];
      });
    let prev = row(0);
    for (let k = 1; k <= n; k++) {
      const s = path.closed ? (k * path.length) / n : Math.min(path.length, k * step);
      const cur = row(s);
      const sMid = s - step / 2;
      const surf = track.surfaceAt(id, sMid);
      for (let c = 0; c < lats.length - 1; c++) {
        const centre = c === 1 || c === 2;
        const jitter = (hash2(k, c) - 0.5) * (surf === 'dirt' ? (theme.dirtGrain ?? 0.05) : theme.road ? 0.05 : 0.022);
        const base = surf === 'ice' ? (centre ? COL.iceLine : COL.ice) : surf === 'dirt' ? (centre ? theme.dirtLine : theme.dirt) : centre ? asphalt.line : asphalt.road;
        const colour = new THREE.Color(inGap(sMid) && theme.rock ? theme.rock[Math.abs(Math.floor(cur[c][1] / 1.6)) % theme.rock.length] : base).offsetHSL(0, 0, jitter);
        fb.quad(prev[c], cur[c], cur[c + 1], prev[c + 1], colour);
        if (weather !== 'dry') for (const l of [lats[c], lats[c], lats[c + 1], lats[c], lats[c + 1], lats[c + 1]]) soak.push(SHINE[surf], Math.abs(l) / hw);
      }
      prev = cur;
      if (!path.closed && s >= path.length) break;
    }
    // A joker that runs along the start straight lies at the same height: draw it on top.
    const own = id === 'joker' || weather !== 'dry' ? mat.clone() : mat;
    if (id === 'joker') {
      own.polygonOffset = true;
      own.polygonOffsetUnits = -2;
    }
    const geo = fb.build();
    if (weather !== 'dry') {
      geo.setAttribute('soak', new THREE.Float32BufferAttribute(soak, 2));
      wetRoad(own, theme, weather);
    }
    const road = new THREE.Mesh(geo, own);
    road.name = `Road_${id}`;
    road.receiveShadow = true;
    group.add(road);
  }

  // --- Markings: start line and grid boxes --------------------------------------
  {
    const fb = new FlatBuilder();
    const lift = ROAD_LIFT.main + 0.03;
    const stripe = (path: typeof main, s0: number, s1: number, l0: number, l1: number) => {
      const a = path.pointAt(s0, l0);
      const b = path.pointAt(s1, l0);
      const c = path.pointAt(s1, l1);
      const d = path.pointAt(s0, l1);
      const y = (p: [number, number]) => track.heightAt(p[0], p[1]) + lift;
      fb.quad([a[0], y(a), a[1]], [b[0], y(b), b[1]], [c[0], y(c), c[1]], [d[0], y(d), d[1]], COL.line);
    };
    // Start/finish line: chequered band across the main lap at s = 0.
    const hw = main.width / 2;
    const sq = 0.8;
    for (let r = 0; r < 2; r++) {
      for (let l = -hw, c = 0; l < hw - 0.01; l += sq, c++) {
        if ((c + r) % 2 === 0) stripe(main, -sq * (r + 1) + 0.0001 + main.length, -sq * r + main.length, l, Math.min(hw, l + sq));
      }
    }
    // Grid boxes on the start spur.
    const spur = track.paths.start;
    for (const slot of track.gridSlots()) {
      const p = spur.project(slot.x, slot.z);
      const L = 5.2;
      const W = 2.6;
      const sFront = p.s + 1.6;
      stripe(spur, sFront - 0.15, sFront, p.lateral - W / 2, p.lateral + W / 2);
      stripe(spur, sFront - L, sFront, p.lateral - W / 2, p.lateral - W / 2 + 0.12);
      stripe(spur, sFront - L, sFront, p.lateral + W / 2 - 0.12, p.lateral + W / 2);
    }
    const m = new THREE.Mesh(fb.build(), mat);
    m.name = 'Markings';
    m.receiveShadow = true;
    group.add(m);
  }

  // --- Kerbs on tight asphalt corners (inside edge) ------------------------------
  {
    const fb = new FlatBuilder();
    for (const id of ['main', 'joker'] as PathId[]) {
      const path = track.paths[id];
      const hw = path.width / 2;
      const step = 1.5;
      let block = 0;
      for (let s = 0; s < path.length; s += step) {
        const p = path.sample(s);
        if (Math.abs(p.k) < 1 / 50 || track.surfaceAt(id, s) !== 'asphalt') continue;
        const side = Math.sign(p.k);
        if (within(scenery.kerbs, id, side, s)) continue;
        const l0 = side * (hw - 0.4);
        const l1 = side * (hw + 0.8);
        const pts = [path.pointAt(s, l0), path.pointAt(s + step, l0), path.pointAt(s + step, l1), path.pointAt(s, l1)];
        const y = (q: [number, number], up: number) => track.heightAt(q[0], q[1]) + ROAD_LIFT[id] + up;
        const colour = block++ % 2 ? COL.kerbRed : scenery.kerbs.length && !scenery.kerbs[0].colours ? '#f3bd12' : COL.kerbWhite;
        fb.quad([pts[0][0], y(pts[0], 0.06), pts[0][1]], [pts[1][0], y(pts[1], 0.06), pts[1][1]], [pts[2][0], y(pts[2], 0.0), pts[2][1]], [pts[3][0], y(pts[3], 0.0), pts[3][1]], colour);
      }
    }
    if (!fb.empty) {
      const m = new THREE.Mesh(fb.build(), mat);
      m.name = 'Kerbs';
      m.receiveShadow = true;
      group.add(m);
    }
  }

  // --- Walls along every route, skipped where another road is near ----------------
  {
    const fb = new FlatBuilder();
    const gap = 3.2;
    for (const id of ['main', 'joker', 'start'] as PathId[]) {
      const path = track.paths[id];
      const hw = path.width / 2;
      const step = 3;
      const n = Math.floor(path.length / step);
      for (const side of [-1, 1]) {
        let prev: [number, number] | null = null;
        for (let k = 0; k <= n; k++) {
          const s = path.closed ? (k * path.length) / n : Math.min(path.length, k * step);
          const q = path.pointAt(s, side * (hw + gap));
          const ok = roadDist(q[0], q[1]) > gap - 0.8 && !inRect(paddock, q[0], q[1], -2) && !within(scenery.barriers, id, side, s) && !track.onBridge(id, s);
          if (ok && prev) {
            const panel = k % 6 === 0 ? COL.kerbRed : COL.concreteTop;
            fb.wall(prev[0], prev[1], groundAt(prev[0], prev[1]), q[0], q[1], groundAt(q[0], q[1]), 0.95, 0.5, COL.concrete, panel);
          }
          prev = ok ? q : null;
        }
      }
    }
    const m = new THREE.Mesh(fb.build(), mat);
    m.name = 'Walls';
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }

  if (bridge && !bridge.plain) buildBridge(group, track, bridge, mat, groundAt);

  // --- Tyre stacks on the outside of tight corners --------------------------------
  {
    const spots: { x: number; z: number; red: boolean }[] = [];
    for (const id of ['main', 'joker'] as PathId[]) {
      const path = track.paths[id];
      const hw = path.width / 2;
      let n = 0;
      for (let s = 0; s < path.length; s += 1.4) {
        const p = path.sample(s);
        if (Math.abs(p.k) < 1 / 32 || within(scenery.barriers, id, -Math.sign(p.k), s)) continue;
        const q = path.pointAt(s, -Math.sign(p.k) * (hw + 2.0));
        if (roadDist(q[0], q[1]) < 1.2) continue;
        spots.push({ x: q[0], z: q[1], red: Math.floor(n++ / 2) % 2 === 0 });
      }
    }
    const geo = new THREE.CylinderGeometry(0.34, 0.34, 0.95, 8);
    geo.translate(0, 0.47, 0);
    const tyreMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.9 });
    const inst = new THREE.InstancedMesh(geo, tyreMat, spots.length);
    const m4 = new THREE.Matrix4();
    spots.forEach((p, i) => {
      m4.makeTranslation(p.x, groundAt(p.x, p.z) - 0.05, p.z);
      inst.setMatrixAt(i, m4);
      inst.setColorAt(i, new THREE.Color(p.red ? '#d0453c' : '#f0efe9'));
    });
    inst.name = 'TyreStacks';
    inst.castShadow = true;
    group.add(inst);
  }

  // --- Start gantry over the line ------------------------------------------------
  {
    const fb = new FlatBuilder();
    const hw = main.width / 2 + 1.2;
    const p = main.sample(main.length - 1.5);
    const yaw = Math.atan2(p.tx, p.tz);
    const L = main.pointAt(main.length - 1.5, -hw);
    const R = main.pointAt(main.length - 1.5, hw);
    const yL = groundAt(L[0], L[1]);
    const yR = groundAt(R[0], R[1]);
    fb.box(L[0], yL - 0.3, L[1], yaw, 0.5, 6.6, 0.5, '#2c2f33');
    fb.box(R[0], yR - 0.3, R[1], yaw, 0.5, 6.6, 0.5, '#2c2f33');
    const top = Math.max(yL, yR) + 5.6;
    const C = main.pointAt(main.length - 1.5, 0);
    fb.box(C[0], top, C[1], yaw, hw * 2 + 0.6, 0.9, 0.6, '#1d2024', '#2a2e33');
    for (let i = -2; i <= 2; i++) {
      const q = main.pointAt(main.length - 1.85, i * 1.1);
      fb.box(q[0], top + 0.15, q[1], yaw, 0.6, 0.6, 0.12, '#c8262c');
    }
    const m = new THREE.Mesh(fb.build(), mat);
    m.name = 'StartGantry';
    m.castShadow = true;
    group.add(m);
  }

  // --- Grandstands + crowd, from the scenery tags -----------------------------------
  // Points along each stand's back, so trees keep clear of it.
  const standBacks: [number, number][] = [];
  let keepClear: { x: number; z: number; r: number }[] = [];
  {
    const fb = new FlatBuilder();
    const crowd: { x: number; y: number; z: number; yaw: number }[] = [];
    for (const g of scenery.grandstands) {
      const path = pathById(g.path);
      if (!path) continue;
      // On a decorative circuit the stand starts beyond its run-off.
      const deco = circuits.find((d) => d.path === path);
      const hw = deco ? deco.half - 2.5 : path.width / 2;
      const sign = g.side === 'right' ? 1 : -1;
      const depth = g.tiers * 1.3;
      const lat = (d: number) => sign * (hw + 6.5 + d);
      for (let s = g.from; s < g.to; s += 4) {
        // Leave out a bay that would sit on another road.
        const probe = [0, depth / 2, depth].map((d) => path.pointAt(s, lat(d)));
        if (probe.some((q) => roadDist(q[0], q[1]) < 2.5)) continue;
        const p = path.sample(s);
        const yaw = Math.atan2(p.tx, p.tz);
        for (let t = 0; t < g.tiers; t++) {
          const l = lat(t * 1.3);
          const a = path.pointAt(s, l);
          const base = track.heightAt(a[0], a[1]);
          const h = 0.7 + t * 0.75;
          // Treat each tier as a box 4 m long, 1.3 m deep, rising with the stand.
          const seat = g.seats?.length ? g.seats[(Math.floor(s / 4) + t) % g.seats.length] : t % 2 ? '#9fa3a8' : '#a9adb2';
          fb.box(a[0], base - 0.5, a[1], yaw, 1.3, h + 0.5, 4.05, seat, g.seats?.length ? seat : '#bfc3c7');
          for (let c = 0; c < 5; c++) {
            if (rng() < (g.seats?.length ? 0.55 : 0.22)) continue;
            const q = path.pointAt(s - 1.6 + c * 0.8, l + sign * -0.15);
            crowd.push({ x: q[0], y: base + h, z: q[1], yaw });
          }
        }
        // Back wall and roof.
        const back = path.pointAt(s, lat(depth));
        standBacks.push(back);
        const bb = track.heightAt(back[0], back[1]);
        fb.box(back[0], bb - 0.5, back[1], yaw, 0.4, g.tiers * 0.75 + 4.2, 4.05, '#30343a');
        const roof = path.pointAt(s, lat(depth / 2));
        fb.box(roof[0], bb + g.tiers * 0.75 + 3.6, roof[1], yaw, depth + 2.5, 0.3, 4.05, '#e6e8ea', '#d9dde1');
      }
    }
    // Spectators standing on the banks (no stand), packed close to the fence and thinning out behind.
    for (const cb of scenery.crowds) {
      const path = pathById(cb.path);
      if (!path) continue;
      const sign = cb.side === 'right' ? 1 : -1;
      const hw = path.width / 2;
      const yawOf = (s: number) => {
        const p = path.sample(s);
        return Math.atan2(p.tx, p.tz);
      };
      for (let s = cb.from; s < cb.to; s += 0.9) {
        const yaw = yawOf(s);
        for (let d = 0; d < cb.depth; d += 0.9) {
          if (rng() < 0.25 + 0.55 * (d / cb.depth)) continue;
          const q = path.pointAt(s + (rng() - 0.5) * 0.6, sign * (hw + 6 + d + (rng() - 0.5) * 0.5));
          if (roadDist(q[0], q[1]) < 5 || paved(q[0], q[1])) continue;
          crowd.push({ x: q[0], y: groundAt(q[0], q[1]), z: q[1], yaw });
        }
        if (Math.round(s / 0.9) % 9 === 0) standBacks.push(path.pointAt(s, sign * (hw + 6 + cb.depth)));
      }
    }
    // Landmarks, barriers and painted kerbs (their spectators join the same crowd).
    keepClear = buildLandmarks(group, scenery, { groundAt, pathById, drivableDist: rxDist, mat, night: kit }, crowd);
    if (!fb.empty) {
      const m = new THREE.Mesh(fb.build(), mat);
      m.name = 'Grandstands';
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
    }

    if (crowd.length) {
      const person = new THREE.BoxGeometry(0.5, 0.95, 0.4);
      person.translate(0, 0.47, 0);
      const pm = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.9 });
      const people = new THREE.InstancedMesh(person, pm, crowd.length);
      const shirts = ['#d33b32', '#2e5aa8', '#f2c230', '#f4f4f0', '#2d2f33', '#3c8d4a', '#e2772b', '#7a3fa0', '#1f7fb8'];
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      crowd.forEach((c, i) => {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), c.yaw + Math.PI / 2);
        const sc = 0.9 + rng() * 0.25;
        m4.compose(new THREE.Vector3(c.x, c.y, c.z), q, new THREE.Vector3(1, sc, 1));
        people.setMatrixAt(i, m4);
        people.setColorAt(i, new THREE.Color(shirts[Math.floor(rng() * shirts.length)]));
      });
      people.name = 'Crowd';
      group.add(people);
    }
  }

  // --- Paddock: team trucks and awnings -----------------------------------------------
  if (scenery.paddock) {
    const fb = new FlatBuilder();
    const colours = opts.teamColours?.length ? opts.teamColours : [['#dddddd', '#333333'] as [string, string]];
    let i = 0;
    for (let x = paddock.x0 + 8; x < paddock.x1 - 6; x += 13) {
      for (const z of [paddock.z0 + 13]) {
        const [c1, c2] = colours[i++ % colours.length];
        const y = groundAt(x, z);
        fb.box(x, y - 0.4, z, 0, 2.6, 4.4, 13, c1, c2);
        fb.box(x, y - 0.4, z - 8, 0, 2.5, 3.6, 2.8, c2, c2);
        // Awning beside the trailer.
        fb.box(x + 3.5, y + 3.1, z, 0, 4.2, 0.15, 11, '#eceeef');
      }
    }
    const m = new THREE.Mesh(fb.build(), mat);
    m.name = 'Paddock';
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }

  // --- Decorative circuits: asphalt, green bands, run-off, kerbs and walls -----------
  for (const { c, path, half } of circuits) {
    const fb = new FlatBuilder();
    const hw = c.width / 2;
    const band = c.green ? 2 : 0;
    // Strips across the road: [inner, outer, colour, lift], mirrored to both sides.
    const strips: [number, number, string, number][] = [
      [0, hw * 0.5, '#454649', 0.05],
      [hw * 0.5, hw - 0.45, '#4b4c4f', 0.05],
      [hw - 0.45, hw - 0.2, COL.line, 0.055],
      [hw - 0.2, hw, '#4b4c4f', 0.05],
    ];
    if (band) strips.push([hw, hw + band, '#3f9b4c', 0.04]);
    if (c.runoff) strips.push([hw + band, half, '#8f8f8c', 0.03]);
    const y = (q: [number, number], lift: number) => groundAt(q[0], q[1]) + lift;
    const step = 2;
    const n = Math.ceil(path.length / step);
    for (let k = 0; k < n; k++) {
      const s0 = k * step;
      const s1 = Math.min(path.length, s0 + step);
      for (const side of [-1, 1]) {
        for (const [l0, l1, colour, lift] of strips) {
          const a = path.pointAt(s0, side * l0);
          const b = path.pointAt(s1, side * l0);
          const d = path.pointAt(s1, side * l1);
          const e = path.pointAt(s0, side * l1);
          const col = new THREE.Color(colour).offsetHSL(0, 0, (hash2(k, l0 * 10 + side) - 0.5) * 0.015);
          fb.quad([a[0], y(a, lift), a[1]], [b[0], y(b, lift), b[1]], [d[0], y(d, lift), d[1]], [e[0], y(e, lift), e[1]], col);
        }
      }
      if (c.dashes && k % 6 < 2 && rxDist(...path.pointAt(s0)) > 1) {
        const [a, b, d, e] = [path.pointAt(s0, -0.09), path.pointAt(s1, -0.09), path.pointAt(s1, 0.09), path.pointAt(s0, 0.09)];
        fb.quad([a[0], y(a, 0.06), a[1]], [b[0], y(b, 0.06), b[1]], [d[0], y(d, 0.06), d[1]], [e[0], y(e, 0.06), e[1]], COL.line);
      }
      // Kerbs on both edges through the corners.
      const p = path.sample(s0);
      if (c.kerbs && Math.abs(p.k) > 1 / 130) {
        for (const side of [-1, 1]) {
          const a = path.pointAt(s0, side * (hw - 0.6));
          const b = path.pointAt(s1, side * (hw - 0.6));
          const d = path.pointAt(s1, side * (hw + 1.0));
          const e = path.pointAt(s0, side * (hw + 1.0));
          if (rxDist(a[0], a[1]) < 1 || rxDist(d[0], d[1]) < 1) continue;
          fb.quad([a[0], y(a, 0.1), a[1]], [b[0], y(b, 0.1), b[1]], [d[0], y(d, 0.06), d[1]], [e[0], y(e, 0.06), e[1]], k % 2 ? COL.kerbRed : COL.kerbWhite);
        }
      }
    }
    // Walls at the back of the run-off, with sponsor-coloured panels now and then.
    if (c.walls) {
      const banners = ['#c8262c', '#1f5fae', '#f2c230', '#f1f1ee', '#2d2f33'];
      for (const side of [-1, 1]) {
        let prev: [number, number] | null = null;
        for (let k = 0; k <= Math.floor(path.length / 3); k++) {
          const q = path.pointAt(Math.min(path.length, k * 3), side * (half + 0.8));
          const clear = !paved(q[0], q[1], -1) && rxDist(q[0], q[1]) > 4 && !within(scenery.barriers, c.id, side, Math.min(path.length, k * 3));
          if (clear && prev) {
            const panel = k % 7 < 3 ? banners[Math.floor(k / 7) % banners.length] : COL.concreteTop;
            fb.wall(prev[0], prev[1], groundAt(prev[0], prev[1]), q[0], q[1], groundAt(q[0], q[1]), 1.1, 0.5, COL.concrete, panel);
          }
          prev = clear ? q : null;
        }
      }
    }
    const m = new THREE.Mesh(fb.build(), mat);
    m.name = `Circuit_${c.id}`;
    m.receiveShadow = true;
    group.add(m);
  }

  // --- Buildings: pits, control tower, motorhomes -----------------------------------------
  if (scenery.buildings.length) {
    const fb = new FlatBuilder();
    for (const b of scenery.buildings) {
      const cx = (b.x0 + b.x1) / 2;
      const cz = (b.z0 + b.z1) / 2;
      const w = b.x1 - b.x0;
      const d = b.z1 - b.z0;
      const y0 = Math.min(groundAt(b.x0, b.z0), groundAt(b.x1, b.z0), groundAt(b.x0, b.z1), groundAt(b.x1, b.z1)) - 0.5;
      const front = b.face === 'north' ? b.z0 : b.z1;
      const out = b.face === 'north' ? -1 : 1;
      if (b.style === 'pits') {
        // Two storeys: garages below, a glazed hospitality floor above, a flat white roof.
        fb.box(cx, y0, cz, 0, w, 11.5, d, '#d9dad6', '#cfd0cc');
        for (let x = b.x0 + 5; x < b.x1 - 4; x += 8) fb.box(x, y0 + 0.5, front + out * 0.1, 0, 6, 4.6, 0.3, '#2b2e33');
        fb.box(cx, y0 + 6.2, front + out * 0.25, 0, w - 2, 3.2, 0.6, '#3b5266');
        fb.box(cx, y0 + 11.5, cz + out * 1.5, 0, w + 2, 0.5, d + 3, '#f1f1ee', '#ecebe7');
        // Team colour stripe along the fascia.
        fb.box(cx, y0 + 10.2, front + out * 0.3, 0, w, 0.8, 0.5, '#c8262c');
      } else if (b.style === 'tower') {
        // The red race-control tower: a column with a cantilevered box on top, white bands.
        const colW = Math.min(w, 12);
        fb.box(cx, y0, cz, 0, colW, 17, Math.min(d, 9), '#c8262c', '#b31f25');
        for (let k = 0; k < 4; k++) fb.box(cx, y0 + 3 + k * 3.6, cz, 0, colW + 0.2, 0.6, Math.min(d, 9) + 0.2, '#f1f1ee');
        const topZ = cz + out * 3;
        fb.box(cx, y0 + 17, topZ, 0, w, 6, d, '#d22c31', '#f1f1ee');
        fb.box(cx, y0 + 18.6, topZ + (out * d) / 2, 0, w - 1, 2.6, 0.4, '#2c3a47');
        fb.box(cx, y0 + 17, topZ, 0, w + 0.3, 0.7, d + 0.3, '#f1f1ee');
        fb.box(cx, y0 + 22.3, topZ, 0, w + 0.3, 0.7, d + 0.3, '#f1f1ee');
      } else if (b.style === 'bridge') {
        // A red bridge across the track (the track runs along x through the rect),
        // two storeys glazed on both faces, on red legs, with a stair tower on the 'face' side.
        const deck = 7.5;
        for (const z of [b.z0 + 1.5, b.z1 - 1.5]) for (const x of [b.x0 + 1.5, b.x1 - 1.5]) fb.box(x, y0, z, 0, 1.6, deck + 0.5, 1.6, '#c8262c');
        fb.box(cx, y0 + deck, cz, 0, w, 6.5, d, '#d22c31', '#f1f1ee');
        fb.box(cx, y0 + deck, cz, 0, w + 0.3, 0.8, d + 0.3, '#f1f1ee');
        fb.box(cx, y0 + deck + 6.5, cz, 0, w + 0.6, 0.6, d + 0.6, '#f1f1ee', '#e9e9e6');
        for (const x of [b.x0 - 0.05, b.x1 + 0.05]) fb.box(x, y0 + deck + 1.8, cz, 0, 0.3, 2.8, d - 3, '#2c3a47');
        // Name band facing each way down the track.
        for (const x of [b.x0 - 0.1, b.x1 + 0.1]) fb.box(x, y0 + deck + 5.0, cz, 0, 0.3, 0.9, d * 0.6, '#f1f1ee');
        const tz = front + out * 6.5;
        fb.box(cx, y0, tz, 0, w, deck + 9, 12, '#c8262c', '#b31f25');
        for (let k = 0; k < 4; k++) fb.box(cx, y0 + 3 + k * 3.6, tz, 0, w + 0.2, 0.6, 12.2, '#f1f1ee');
        fb.box(cx, y0 + deck + 9, tz, 0, w + 0.4, 0.6, 12.4, '#f1f1ee');
      } else if (b.style === 'barn' || b.style === 'house') {
        // A red Norwegian farm building: plank walls, white corner boards and trim, a dark gable roof.
        const barn = b.style === 'barn';
        const wall = barn ? '#a3302a' : '#b5372e';
        const eaves = barn ? 6 : 5;
        const ridgeH = barn ? 4.5 : 3.2;
        const alongX = w >= d;
        fb.box(cx, y0, cz, 0, w, eaves + 0.5, d, wall, wall);
        for (const x of [b.x0, b.x1]) for (const z of [b.z0, b.z1]) fb.box(x, y0, z, 0, 0.5, eaves + 0.5, 0.5, '#f1f1ee');
        // Door and windows on the front, in white frames.
        if (barn) fb.box(cx, y0 + 0.5, front + out * 0.05, 0, Math.min(w, d) * 0.3, 4, 0.2, '#f1f1ee');
        else for (const f of [-0.3, 0, 0.3]) fb.box(cx + f * w, y0 + 2.2, front + out * 0.05, 0, 1.3, 1.5, 0.2, '#f1f1ee');
        // Gable roof over the long side, overhanging a little.
        const top = y0 + eaves + 0.5;
        const o = 0.6;
        const [ax0, ax1, az0, az1] = [b.x0 - o, b.x1 + o, b.z0 - o, b.z1 + o];
        const roof = '#38383a';
        if (alongX) {
          const rz = cz;
          fb.quad([ax0, top, az0], [ax1, top, az0], [ax1, top + ridgeH, rz], [ax0, top + ridgeH, rz], roof);
          fb.quad([ax1, top, az1], [ax0, top, az1], [ax0, top + ridgeH, rz], [ax1, top + ridgeH, rz], roof);
          for (const x of [b.x0, b.x1]) fb.tri([x, top, b.z0], [x, top + ridgeH - 0.4, rz], [x, top, b.z1], wall);
        } else {
          const rx = cx;
          fb.quad([ax1, top, az0], [ax1, top, az1], [rx, top + ridgeH, az1], [rx, top + ridgeH, az0], roof);
          fb.quad([ax0, top, az1], [ax0, top, az0], [rx, top + ridgeH, az0], [rx, top + ridgeH, az1], roof);
          for (const z of [b.z0, b.z1]) fb.tri([b.x0, top, z], [rx, top + ridgeH - 0.4, z], [b.x1, top, z], wall);
        }
      } else if (b.style === 'cabin') {
        // Race control: a two-storey grey cabin with a glazed upper floor facing the track and a flat roof.
        fb.box(cx, y0, cz, 0, w, 7.5, d, '#8a8d90', '#6f7276');
        fb.box(cx, y0 + 4.2, front + out * 0.1, 0, w - 1.5, 2.4, 0.3, '#2c3a47');
        fb.box(cx, y0 + 7.5, cz, 0, w + 1.2, 0.4, d + 1.2, '#f1f1ee');
        fb.box(cx, y0 + 6.3, front + out * 0.2, 0, w * 0.6, 0.8, 0.3, '#f1f1ee');
      } else {
        // Rows of motorhomes and trucks in a paved paddock.
        const liveries = ['#f1f1ee', '#dfe1e3', '#2d2f33', '#c8262c', '#1f5fae', '#f2c230', '#3c8d4a', '#7a3fa0'];
        let i = 0;
        for (let z = b.z0 + 8; z < b.z1 - 6; z += 24) {
          for (let x = b.x0 + 6; x < b.x1 - 6; x += 7.5) {
            if (hash2(i, 31) < 0.3 || Math.floor(x / 60) % 3 === 2) {
              i++;
              continue;
            }
            const col = liveries[Math.floor(hash2(i, 5) * liveries.length)];
            fb.box(x, groundAt(x, z) - 0.4, z, 0, 3.0, 3.9, 13, col, '#e9e9e6');
            i++;
          }
        }
      }
    }
    const m = new THREE.Mesh(fb.build(), mat);
    m.name = 'Buildings';
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }

  // --- Trees and scrub --------------------------------------------------------------
  if (!theme.bare) {
    const trees: THREE.Vector3[] = [];
    const bushes: THREE.Vector3[] = [];
    const tx0 = Math.min(bx0 - 380, ex0 - 150);
    const tx1 = Math.max(bx1 + 380, ex1 + 150);
    const tz0 = Math.min(bz0 - 300, ez0 - 150);
    const tz1 = Math.max(bz1 + 300, ez1 + 150);
    // Same density as around a bare track, however big the dressed area is.
    const tries = Math.round((9000 * (theme.forest?.trees ?? 1) * (tx1 - tx0) * (tz1 - tz0)) / ((bx1 - bx0 + 760) * (bz1 - bz0 + 600)));
    const blocked = scenery.buildings.map((b) => ({ x0: b.x0, z0: b.z0, x1: b.x1, z1: b.z1 }));
    for (let k = 0; k < tries; k++) {
      const x = tx0 + rng() * (tx1 - tx0);
      const z = tz0 + rng() * (tz1 - tz0);
      const rd = roadDist(x, z);
      const patch = patchAt(x, z);
      if (theme.city ? !patch?.planted : patch) continue;
      if (coast && coast.inland(x, z) < 6) continue;
      if (creek && creek.dist(x, z) < scenery.creek!.width / 2 + 3) continue;
      if (rocks.some((r) => r.height(x, z) > 0)) continue;
      if (glacier && glacier.depth(x, z) > -8) continue;
      if (waters && waters.dist(x, z) < 4) continue;
      if (rd < 16 || paved(x, z, 10) || blocked.some((r) => inRect(r, x, z, 8))) continue;
      if (standBacks.some(([sx, sz]) => (x - sx) ** 2 + (z - sz) ** 2 < 22 * 22)) continue; // keep behind the stands clear
      if (keepClear.some((c) => (x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r)) continue;
      if (theme.snow && groundAt(x, z) > theme.snow.treeline) continue;
      const clump = 0.5 + 0.5 * Math.sin(x / 37 + 2) * Math.cos(z / 29 - 1);
      // Thick forest has no bare patches between the clumps.
      const r = rng();
      if (rd > 26 && r < 0.22 * (theme.forest ? 0.4 + 0.6 * clump : clump) * theme.treeDensity) trees.push(new THREE.Vector3(x, groundAt(x, z), z));
      else if (r > (theme.forest ? 0.95 : 0.86)) bushes.push(new THREE.Vector3(x, groundAt(x, z), z));
    }
    // Cones for conifers; a flattened round crown on a short trunk for pines and oaks.
    const round = trees.filter((_, i) => hash2(i, 77) < theme.roundTrees);
    const cones = trees.filter((_, i) => hash2(i, 77) >= theme.roundTrees);
    trees.length = 0;
    trees.push(...cones);
    const treeGeo = new THREE.ConeGeometry(2.1, 7, 6, 1, !!theme.forest); // no undersides where there are this many
    treeGeo.translate(0, 4.2, 0);
    treeGeo.scale(1, theme.treeHeight ?? 1, 1);
    const trunkless = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.95 });
    const treeMesh = new THREE.InstancedMesh(treeGeo, trunkless, trees.length);
    const crownGeo = new THREE.IcosahedronGeometry(2.6, theme.fullCrowns ? 1 : 0);
    if (theme.fullCrowns) crownGeo.scale(1.35, 1.15, 1.35).translate(0, 4.9, 0);
    else crownGeo.scale(1.25, 0.62, 1.25).translate(0, 4.6, 0);
    const crownMesh = new THREE.InstancedMesh(crownGeo, trunkless, round.length);
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.3, 4.2, 5);
    trunkGeo.translate(0, 2.1, 0);
    const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkless, round.length);
    const bushGeo = new THREE.IcosahedronGeometry(1, 0);
    const bushMesh = new THREE.InstancedMesh(bushGeo, trunkless, bushes.length);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const greens = theme.trees;
    round.forEach((p, i) => {
      const s = 0.75 + rng() * 0.6;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * Math.PI);
      m4.compose(p, q, new THREE.Vector3(s, s * (0.85 + rng() * 0.3), s));
      crownMesh.setMatrixAt(i, m4);
      crownMesh.setColorAt(i, new THREE.Color(greens[Math.floor(rng() * greens.length)]));
      trunkMesh.setMatrixAt(i, m4);
      trunkMesh.setColorAt(i, new THREE.Color('#6b5a45'));
    });
    trees.forEach((p, i) => {
      const s = 0.7 + rng() * 0.8;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * Math.PI);
      m4.compose(p, q, new THREE.Vector3(s, s * (0.9 + rng() * 0.4), s));
      treeMesh.setMatrixAt(i, m4);
      treeMesh.setColorAt(i, new THREE.Color(greens[Math.floor(rng() * greens.length)]));
    });
    const scrub = theme.scrub;
    bushes.forEach((p, i) => {
      const s = 0.7 + rng() * 1.1;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * Math.PI);
      m4.compose(p, q, new THREE.Vector3(s * 1.3, s * 0.7, s * 1.2));
      bushMesh.setMatrixAt(i, m4);
      bushMesh.setColorAt(i, new THREE.Color(scrub[Math.floor(rng() * scrub.length)]));
    });
    treeMesh.castShadow = true;
    crownMesh.castShadow = true;
    treeMesh.name = 'Trees';
    crownMesh.name = 'TreeCrowns';
    trunkMesh.name = 'TreeTrunks';
    bushMesh.name = 'Scrub';
    group.add(treeMesh, crownMesh, trunkMesh, bushMesh);
  }

  // --- Forest on the hills beyond the trees above: big plain cones, no shadows ------------
  if (theme.forest) {
    const { far, reach } = theme.forest;
    const frng = createRng(2207);
    const geo = new THREE.ConeGeometry(4.4, 17, 5, 1, true);
    geo.translate(0, 7.5, 0);
    const inst = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.95 }), far);
    const m4 = new THREE.Matrix4();
    const [cx, cz] = [(ex0 + ex1) / 2, (ez0 + ez1) / 2];
    const [hx, hz] = [(ex1 - ex0) / 2 + 200, (ez1 - ez0) / 2 + 160];
    let n = 0;
    for (let k = 0; k < far * 2 && n < far; k++) {
      // Thinner further out.
      const a = frng() * Math.PI * 2;
      const edge = Math.min(hx / Math.max(1e-6, Math.abs(Math.cos(a))), hz / Math.max(1e-6, Math.abs(Math.sin(a))));
      const d = edge + frng() * (reach - edge);
      const [x, z] = [cx + Math.cos(a) * d, cz + Math.sin(a) * d];
      if (paved(x, z, 10)) continue;
      const s = 0.7 + frng() * 0.7;
      m4.makeScale(s, s * (0.85 + frng() * 0.4), s).setPosition(x, groundAt(x, z), z);
      inst.setMatrixAt(n, m4);
      inst.setColorAt(n++, new THREE.Color(theme.trees[Math.floor(frng() * theme.trees.length)]));
    }
    inst.count = n;
    inst.name = 'FarForest';
    group.add(inst);
  }

  // --- Distant hills ----------------------------------------------------------------------
  {
    const fb = new FlatBuilder();
    const cx = (bx0 + bx1) / 2;
    const cz = (bz0 + bz1) / 2;
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + rng() * 0.2;
      const d = 1900 + rng() * 800;
      const h = (160 + rng() * 300) * (theme.farHillHeight ?? 1);
      const r = 420 + rng() * 380;
      const px = cx + Math.cos(a) * d;
      const pz = cz + Math.sin(a) * d;
      const segs = coast && coast.inland(px, pz) < r ? 0 : 6; // none out at sea
      const base = track.heightAt(cx, cz) - 10;
      const peak: [number, number, number] = [px + (rng() - 0.5) * 80, base + h, pz + (rng() - 0.5) * 80];
      for (let k = 0; k < segs; k++) {
        const a0 = (k / segs) * Math.PI * 2;
        const a1 = ((k + 1) / segs) * Math.PI * 2;
        const r0 = r * (0.75 + hash2(i, k) * 0.5);
        const r1 = r * (0.75 + hash2(i, k + 1 === segs ? 0 : k + 1) * 0.5);
        const shade = new THREE.Color(theme.farHills[i % 3]).offsetHSL(0, 0, (hash2(i, k + 9) - 0.5) * 0.06);
        fb.tri([px + Math.cos(a0) * r0, base, pz + Math.sin(a0) * r0], peak, [px + Math.cos(a1) * r1, base, pz + Math.sin(a1) * r1], shade);
      }
    }
    const m = new THREE.Mesh(fb.build(), mat);
    m.name = 'DistantHills';
    group.add(m);
  }

  if (scenery.harbour && harbour) buildHarbour(group, scenery.harbour, harbour, track.heightAt(...centre), centre);
  if (scenery.coast && coast) buildCoast(group, scenery.coast, coast, centre);
  if (rocks.length) buildMonoliths(group, rocks, landAt);
  if (scenery.glacier) {
    buildGlacierFront(group, scenery.glacier, groundAt, roadDist);
    const cut = scenery.glacier.cut;
    const road = cut && pathById(cut.path);
    if (cut && road) buildIceCut(group, cut, road, groundAt);
  }
  if (waters) buildWaters(group, scenery.pools, scenery.rivers);
  if (scenery.falls) buildFalls(group, scenery.falls, kit);
  for (const s of scenery.steam) buildSteam(group, s.vents ?? [], s.geysers ?? [], groundAt);
  if (scenery.skyline) buildSkyline(group, scenery.skyline, track.heightAt(...centre));
  // --- Paint on the ground, palms, and everything that shines at night ---------------------
  if (scenery.paint) buildGroundPaint(group, scenery.paint, groundAt, roadDist);
  const lampContext = { groundAt, pathById, drivableDist: rxDist, mat, night: kit };
  if (scenery.palms.length) palms(group, scenery.palms, lampContext, (x, z) => roadDist(x, z) > 8 && !paved(x, z, 2));
  if (theme.night) {
    const fb = new FlatBuilder();
    // A mast looks at the nearest point of the lap or the start straight.
    const aim = (x: number, z: number) =>
      Object.values(track.paths)
        .map((p) => ({ p, at: p.project(x, z) }))
        .reduce((a, b) => (b.at.dist < a.at.dist ? b : a));
    for (const f of scenery.floodlights)
      floodlights(fb, kit, (f.masts ?? []).filter(([x, z]) => roadDist(x, z) > 2), f.height, lampContext, (x, z) => {
        const n = aim(x, z);
        return n.p.pointAt(n.at.s);
      });
    for (const l of scenery.lamps) streetLamps(fb, kit, (l.points ?? []).filter(([x, z]) => roadDist(x, z) > 4), l.height, lampContext);
    const centre: [number, number, number] = [(bx0 + bx1) / 2, 0, (bz0 + bz1) / 2];
    cityLights(kit, centre);
    if (!fb.empty) {
      const m = new THREE.Mesh(fb.build(), mat);
      m.name = 'LampPosts';
      group.add(m);
    }
    const unlit = new THREE.Mesh(kit.unlit.build(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    unlit.name = 'LitSurfaces';
    group.add(unlit, kit.glows.build());
    if (!kit.cloth.empty) {
      const cloth = new THREE.Mesh(kit.cloth.build(), new THREE.MeshBasicMaterial({ vertexColors: true }));
      cloth.name = 'TentCloth';
      group.add(cloth);
    }
    kit.flood.bake({ x0: bx0 - 330, z0: bz0 - 260, x1: bx1 + 180, z1: bz1 + 200 }, roadDist, theme.night);
    buildNightSky(group, theme.night, centre);
  }

  buildBackdrop(group, scenery.mountain, scenery.peaks, scenery.clouds, theme.sky, [(bx0 + bx1) / 2, track.heightAt((bx0 + bx1) / 2, (bz0 + bz1) / 2), (bz0 + bz1) / 2]);

  hazeBackdrop(group, theme.sky, weather);
  buildOvercast(group, theme, weather, [(bx0 + bx1) / 2, 0, (bz0 + bz1) / 2]);

  // Cameras over the sea stay above the water.
  const surfaceAt = scenery.coast ? (x: number, z: number) => Math.max(scenery.coast!.level, groundAt(x, z)) : groundAt;
  return { group, groundAt: surfaceAt, roadHeightAt };
}

function terrainColour(COL: Theme, rd: number, paddock: boolean, n: number, x: number, z: number): THREE.Color {
  if (paddock) return new THREE.Color(COL.paddock).offsetHSL(0, 0, (n - 0.5) * 0.03);
  if (rd < 3) return new THREE.Color(COL.verge).offsetHSL(0, 0, (n - 0.5) * 0.04);
  if (rd < 12) {
    const c = new THREE.Color(COL.runoff).lerp(new THREE.Color(COL.grassA), smooth(4, 12, rd + (n - 0.5) * 4));
    return c.offsetHSL(0, 0, (n - 0.5) * 0.04);
  }
  const patch = 0.5 + 0.5 * Math.sin(x / 53 + Math.cos(z / 41) * 2);
  const pick = n * 0.6 + patch * 0.4;
  const base = pick < 0.3 ? COL.heatherDark : pick < 0.55 ? COL.heather : pick < 0.8 ? COL.grassB : COL.grassA;
  return new THREE.Color(base).offsetHSL(0, 0, (n - 0.5) * (COL.city ? 0.018 : 0.05));
}

/** Is (x, z) inside the polygon? (Even-odd rule.) */
function inPolygon(pts: [number, number][], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i];
    const [xj, zj] = pts[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/** Distance to the nearest road edge, precomputed on a grid and sampled bilinearly. */
function makeRoadDistanceField(roads: { p: TrackPath; half: number }[], x0: number, z0: number, x1: number, z1: number, cell: number) {
  const nx = Math.ceil((x1 - x0) / cell) + 1;
  const nz = Math.ceil((z1 - z0) / cell) + 1;
  const f = new Float32Array(nx * nz).fill(1e6);
  // Splat each road sample's distance into nearby cells, then grow outwards.
  const reach = 40;
  for (const { p, half: hw } of roads) {
    for (let k = 0; k < p.count; k += 2) {
      const px = p.xs[k];
      const pz = p.zs[k];
      const i0 = Math.max(0, Math.floor((px - reach - x0) / cell));
      const i1 = Math.min(nx - 1, Math.ceil((px + reach - x0) / cell));
      const j0 = Math.max(0, Math.floor((pz - reach - z0) / cell));
      const j1 = Math.min(nz - 1, Math.ceil((pz + reach - z0) / cell));
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const d = Math.hypot(x0 + i * cell - px, z0 + j * cell - pz) - hw;
          const idx = j * nx + i;
          if (d < f[idx]) f[idx] = d;
        }
      }
    }
  }
  // Beyond the splat reach: a cheap chamfer pass so far cells get a sensible distance.
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const idx = j * nx + i;
        if (i > 0) f[idx] = Math.min(f[idx], f[idx - 1] + cell);
        if (j > 0) f[idx] = Math.min(f[idx], f[idx - nx] + cell);
      }
    for (let j = nz - 1; j >= 0; j--)
      for (let i = nx - 1; i >= 0; i--) {
        const idx = j * nx + i;
        if (i < nx - 1) f[idx] = Math.min(f[idx], f[idx + 1] + cell);
        if (j < nz - 1) f[idx] = Math.min(f[idx], f[idx + nx] + cell);
      }
  }
  return (x: number, z: number) => {
    const fx = Math.max(0, Math.min(nx - 1.001, (x - x0) / cell));
    const fz = Math.max(0, Math.min(nz - 1.001, (z - z0) / cell));
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    const tx = fx - i;
    const tz = fz - j;
    const a = f[j * nx + i];
    const b = f[j * nx + i + 1];
    const c = f[(j + 1) * nx + i];
    const d = f[(j + 1) * nx + i + 1];
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  };
}

/** Distance from (x, z) to the line between a and b. */
function distToSegment(x: number, z: number, a: [number, number], b: [number, number]): number {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}
