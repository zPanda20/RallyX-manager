/**
 * Skeleton Coast, Namibia (track 25): the beached cargo ship the lap drives
 * through and over, the mega yacht with the VIP lounge, the braided river, and
 * what stands on that coast: whale bones, seals, flamingos, oryx, quiver trees,
 * welwitschias, an old wreck, and the park gate with its skulls. Render only.
 *
 * The ship is a `shipwreck` landmark laid over the lap's bridge: its frame
 * starts at the stern's port corner and runs towards the bow, `length` long and
 * `depth` wide, and `points[0]` is [the deck's height, the height of the kicker at the bow].
 */
import * as THREE from 'three';
import { hash2 } from '../sim/rng';
import { FlatBuilder } from './flatBuilder';
import type { CrowdSpot, LandmarkContext, Site } from './landmarks';

type V3 = [number, number, number];
type P = [number, number];
type Ground = (u0: number, u1: number, v0?: number, v1?: number) => { lo: number; hi: number };

const RUST = ['#2f3840', '#2f3840', '#343d45', '#6f4127', '#8a5230', '#3d2a22', '#2a3239', '#7a4a2c'];
const BOOT = ['#7e2f22', '#8a3526', '#6a2c22', '#5f3a2a'];
const HOUSE = ['#e6e2d6', '#dcd7c9', '#e9e6dc', '#c9b9a0'];
const BOXES = ['#b5452c', '#2c5f8a', '#c9a227', '#2f7a4d', '#d9d4c7', '#7a2d2d', '#e07b1f', '#3a5a6a', '#1f4f7a', '#a13a2a'];
const BONE = '#ece7d8';
const pick = <T>(list: T[], a: number, b: number): T => list[Math.floor(hash2(a, b) * list.length) % list.length];

/** A four-sided panel seen from both sides. */
function panel(fb: FlatBuilder, a: V3, b: V3, c: V3, d: V3, colour: THREE.ColorRepresentation) {
  fb.quad(a, b, c, d, colour);
  fb.quad(d, c, b, a, colour);
}
function leaf(fb: FlatBuilder, a: V3, b: V3, c: V3, colour: THREE.ColorRepresentation) {
  fb.tri(a, b, c, colour);
  fb.tri(c, b, a, colour);
}
/** A straight bar between two points in space, `t` thick. */
function bar(fb: FlatBuilder, a: V3, b: V3, t: number, colour: THREE.ColorRepresentation) {
  fb.wall(a[0], a[2], a[1], b[0], b[2], b[1], t, t, colour, colour, 0);
}

// --- The cargo ship ---------------------------------------------------------------------

function shipwreck(s: Site, length: number, beam: number, deck: number, kick: number, ctx: LandmarkContext) {
  const fb = s.fb;
  const half = length / 2;
  const hb = beam / 2;
  /** Ship coordinates: `a` metres from midships towards the bow, `c` metres to starboard. */
  const p = (a: number, c: number, y: number): V3 => s.p(a + half, c + hb, y);
  const box = (a: number, c: number, y: number, da: number, dc: number, h: number, colour: THREE.ColorRepresentation, top?: THREE.ColorRepresentation) => s.box(a + half, c + hb, y, da, dc, h, colour, top);
  const ground = (a: number, c: number) => ctx.groundAt(...s.at(a + half, c + hb));
  /** Half the ship's width at `a`: a rounded stern, straight sides, and a bow that narrows to the width of the road. */
  const width = (a: number) => {
    if (a < -half + 14) return hb - 5 * (1 - (a + half) / 14) ** 2;
    if (a > half - 38) return hb - (hb - 10) * ((a - (half - 38)) / 38) ** 1.6;
    return hb;
  };
  const RAIL = deck + 1.15;
  /** Half the hole in the side, along the ship. */
  const HOLE = 11;
  const LINTEL = deck - 1.9;

  // --- The sides: red below, dark and rusty above, with the hole torn out of them.
  const STEP = 4;
  for (const e of [-1, 1]) {
    for (let a = -half; a < half; a += STEP) {
      const [a0, a1] = [a, Math.min(half, a + STEP)];
      const [c0, c1] = [e * width(a0), e * width(a1)];
      const foot = Math.min(ground(a0, c0), ground(a1, c1), 0) - 1.6;
      const k = Math.round(a / STEP) * 2 + (e > 0 ? 1 : 0);
      const inHole = a0 >= -HOLE - 0.1 && a1 <= HOLE + 0.1;
      // The lower edge of the plating: torn and uneven round the hole.
      const low = (at: number, i: number) => (Math.abs(at) < HOLE + 0.1 ? LINTEL - (Math.abs(at) > HOLE - 0.2 ? 0 : 0.2 + hash2(i, 77) * 0.9) : foot);
      const bands: [number, number, string[]][] = [[foot, foot + 3.4, BOOT], [foot + 3.4, deck - 1.6, RUST], [deck - 1.6, RAIL, RUST]];
      for (const [b, [y0, y1, colours]] of bands.entries()) {
        const [l0, l1] = inHole ? [Math.max(y0, low(a0, k)), Math.max(y0, low(a1, k + 2))] : [y0, y0];
        if (inHole && y1 <= LINTEL - 1.1) continue;
        panel(fb, p(a0, c0, l0), p(a1, c1, l1), p(a1, c1, y1), p(a0, c0, y1), pick(colours, k, b + 3));
      }
      // The inside of the bulwark and its top.
      panel(fb, p(a0, c0 - e * 0.35, deck - 0.1), p(a1, c1 - e * 0.35, deck - 0.1), p(a1, c1 - e * 0.35, RAIL), p(a0, c0 - e * 0.35, RAIL), '#5b3a2a');
      panel(fb, p(a0, c0, RAIL), p(a1, c1, RAIL), p(a1, c1 - e * 0.35, RAIL), p(a0, c0 - e * 0.35, RAIL), '#3d2a22');
      // The deck's plating, from the side to the middle.
      panel(fb, p(a0, c0, deck - 0.07), p(a1, c1, deck - 0.07), p(a1, 0, deck - 0.07), p(a0, 0, deck - 0.07), pick(['#7d3b2a', '#74402c', '#84462f', '#6c3a2b'], k, 9));
      // Streaks of rust and a white draught mark here and there.
      if (!inHole && hash2(k, 5) > 0.6) panel(fb, p(a0 + 1, c0 + e * 0.04, deck - 3 - hash2(k, 6) * 3), p(a0 + 1.7, c0 + e * 0.04, deck - 3 - hash2(k, 6) * 3), p(a0 + 1.7, c0 + e * 0.04, deck - 1.4), p(a0 + 1, c0 + e * 0.04, deck - 1.4), '#9a5a30');
    }
    // The torn edge down each side of the hole.
    for (const end of [-1, 1]) {
      const c = e * hb;
      for (let i = 0; i < 6; i++) {
        const [y0, y1] = [-1.5 + (i * (LINTEL + 1.5)) / 6, -1.5 + ((i + 1) * (LINTEL + 1.5)) / 6];
        const tooth = 0.3 + hash2(i + (e + 1) * 7, end + 5) * 0.9;
        leaf(fb, p(end * HOLE, c, y0), p(end * HOLE, c, y1), p(end * (HOLE - tooth), c, (y0 + y1) / 2), '#3d2a22');
      }
    }
  }
  // The stern, square across.
  panel(fb, p(-half, -width(-half), -2), p(-half, width(-half), -2), p(-half, width(-half), RAIL), p(-half, -width(-half), RAIL), RUST[0]);
  // The bow below the deck: a stem that runs on to a point, with a small foredeck the cars fly over.
  const stem = half + 15;
  for (const e of [-1, 1]) {
    const foot = Math.min(ground(half, e * 10), ground(stem, 0), 0) - 1.6;
    panel(fb, p(half, e * 10, foot), p(stem, 0, foot), p(stem, 0, foot + 3.4), p(half, e * 10, foot + 3.4), BOOT[0]);
    panel(fb, p(half, e * 10, foot + 3.4), p(stem, 0, foot + 3.4), p(stem + 2.5, 0, deck - 0.5), p(half, e * 10, deck - 0.5), e > 0 ? RUST[0] : RUST[3]);
  }
  leaf(fb, p(half, -10, deck - 0.5), p(half, 10, deck - 0.5), p(stem + 2.5, 0, deck - 0.5), '#74402c');
  panel(fb, p(half, -10, deck - 0.5), p(half, 10, deck - 0.5), p(half, 10, deck - 0.07), p(half, -10, deck - 0.07), '#3d2a22');
  // Anchors hang from the bow.
  for (const e of [-1, 1]) {
    bar(fb, p(half - 6, e * (width(half - 6) + 0.3), deck - 1.2), p(half - 6, e * (width(half - 6) + 0.3), deck - 4.6), 0.3, '#26282b');
    box(half - 6, e * (width(half - 6) + 0.45), deck - 5.6, 0.5, 0.5, 1.2, '#26282b');
    box(half - 6, e * (width(half - 6) + 0.45), deck - 5.9, 2.2, 0.4, 0.4, '#26282b');
  }

  // --- Inside the hole: bulkheads either side of the road, frames, and the deck overhead.
  for (const end of [-1, 1]) {
    const a = end * HOLE;
    panel(fb, p(a, -hb, -1.6), p(a, hb, -1.6), p(a, hb, deck - 0.8), p(a, -hb, deck - 0.8), '#262b30');
    for (let c = -hb + 3; c < hb; c += 4.5) box(a - end * 0.25, c, -1.6, 0.5, 0.45, deck - 0.6, pick(['#5d3a28', '#6f4127', '#3d2a22'], Math.round(c), end + 2));
  }
  panel(fb, p(-HOLE, -hb, deck - 0.8), p(HOLE, -hb, deck - 0.8), p(HOLE, hb, deck - 0.8), p(-HOLE, hb, deck - 0.8), '#1f2327');
  for (let c = -hb + 2; c <= hb - 2; c += 4) box(0, c, deck - 1.35, HOLE * 2, 0.4, 0.55, '#5d3a28');

  // --- The kicker at the bow: a steel ramp under the road's last metres, with hazard stripes down its sides.
  const road = ctx.pathById('main')!;
  const edge = road.width / 2 + 0.3;
  for (let a = half - 28; a < half; a += 2) {
    // The road's own rise: a quarter of it by 12 m from the end, the rest in those last metres.
    const top = (at: number) => {
      const d = at - half;
      return deck + 0.12 + kick * (d < -26 ? 0 : d < -12 ? (0.25 * (d + 26)) / 14 : 0.25 + (0.75 * (d + 12)) / 12);
    };
    for (const e of [-1, 1]) panel(fb, p(a, e * edge, deck - 0.07), p(a + 2, e * edge, deck - 0.07), p(a + 2, e * edge, top(a + 2)), p(a, e * edge, top(a)), Math.round(a / 2) % 2 ? '#e0b21c' : '#1f2124');
  }
  panel(fb, p(half, -edge, deck - 0.07), p(half, edge, deck - 0.07), p(half, edge, deck + 0.12 + kick), p(half, -edge, deck + 0.12 + kick), '#e0b21c');

  // --- Containers down both sides of the road, stacked and spilled.
  const lane = road.width / 2 + 3.4;
  for (const e of [-1, 1]) {
    for (let a = -half + 36, i = 0; a < half - 34; a += 12.9, i++) {
      const k = i * 2 + (e + 1);
      if (Math.abs(a - 2) < 9) continue; // the crane's feet stand here
      if (hash2(k, 21) < 0.14) continue;
      const stack = 1 + Math.floor(hash2(k, 22) * 2.6);
      for (let n = 0; n < stack; n++) {
        const skew = n === stack - 1 && hash2(k, 23) > 0.7 ? 0.5 : 0;
        box(a + skew, e * (lane + skew * 0.6), deck - 0.05 + n * 2.6, 12.2, 2.45, 2.6, pick(BOXES, k, 30 + n), '#c9c2b2');
        // Doors and ribs: a darker end.
        box(a + skew + 6.08, e * (lane + skew * 0.6), deck + 0.05 + n * 2.6, 0.08, 2.3, 2.4, '#3a3f45');
      }
      // A second row outboard, lower.
      if (width(a) > hb - 1 && hash2(k, 24) > 0.45) box(a, e * (lane + 2.9), deck - 0.05, 12.2, 2.45, 2.6, pick(BOXES, k, 40), '#c9c2b2');
    }
  }
  // Some went over the side and lie on the sand.
  for (const [a, c, yaw, sunk] of [[-52, -31, 0.4, 0.5], [-24, 29, -0.7, 0.9], [-66, 27, 0.2, 0.2], [-38, -40, 1.2, 1.3], [-80, -29, -0.3, 0.7]] as [number, number, number, number][]) {
    const [x, z] = s.at(a + half, c + hb);
    fb.box(x, ctx.groundAt(x, z) - sunk, z, s.yaw + yaw, 2.45, 2.6, 12.2, pick(BOXES, Math.round(a), 50), '#c9c2b2');
  }

  // --- A gantry crane across the deck, and a mast forward.
  for (const a of [2, 58]) {
    const tall = a === 2 ? 15 : 11;
    for (const e of [-1, 1]) box(a, e * (lane + 3.6), deck - 0.05, 1.3, 1.3, tall, '#c9a227', '#8a6f1a');
    box(a, 0, deck + tall - 1.6, 1.5, (lane + 3.6) * 2 + 1.3, 1.5, '#c9a227', '#8a6f1a');
    if (a === 2) {
      // The jib leans out over the bow side, its hook hanging.
      bar(fb, p(a, lane + 3.6, deck + tall), p(a + 26, lane + 1, deck + tall + 7), 0.9, '#b8931f');
      bar(fb, p(a, lane + 3.6, deck + tall + 5), p(a + 26, lane + 1, deck + tall + 7), 0.18, '#26282b');
      bar(fb, p(a + 26, lane + 1, deck + tall + 7), p(a + 26, lane + 1, deck + tall - 2), 0.14, '#26282b');
      box(a, lane + 3.6, deck + tall, 2.6, 2.6, 2.4, '#e6e2d6', '#8a6f1a');
    }
  }

  // --- The bridge house at the stern, with the road through it.
  const [h0, h1] = [-half + 14, -half + 31];
  const arch = edge + 1.2;
  const HEAD = 6.4;
  const houseAt = (h0 + h1) / 2;
  for (const e of [-1, 1]) box(houseAt, e * (arch + (hb - 0.8 - arch) / 2), deck - 0.05, h1 - h0, hb - 0.8 - arch, HEAD + 0.05, HOUSE[e > 0 ? 0 : 1]);
  let y = deck + HEAD;
  const floors: [number, number, number][] = [[h1 - h0, hb * 2 - 1.6, 3], [h1 - h0 - 1.5, hb * 2 - 3, 2.9], [h1 - h0 - 3, hb * 2 - 6, 2.9], [h1 - h0 - 5, hb * 2 - 10, 2.8]];
  floors.forEach(([da, dc, h], n) => {
    box(houseAt - n * 0.6, 0, y, da, dc, h, HOUSE[n % 3], '#b9b4a6');
    // A band of windows fore and aft, and rust below them.
    for (const end of [-1, 1]) {
      box(houseAt - n * 0.6 + (end * da) / 2, 0, y + 1.1, 0.14, dc - 1.4, 1.1, '#27323a');
      for (let c = -dc / 2 + 1; c < dc / 2 - 1; c += 3.1) if (hash2(n * 9 + Math.round(c), end + 3) > 0.45) box(houseAt - n * 0.6 + (end * da) / 2, c, y + 0.1, 0.16, 0.5, 1 + hash2(n, Math.round(c)) * 1.2, '#9a5a30');
    }
    for (const e of [-1, 1]) box(houseAt - n * 0.6, (e * dc) / 2, y + 1.1, da - 1.6, 0.14, 1.1, '#27323a');
    y += h;
  });
  // The wheelhouse's wings, the funnel in the line's colours, and the mast.
  box(houseAt - 2, 0, y - 2.9, 3.2, hb * 2 - 1, 0.35, HOUSE[0]);
  box(houseAt - 5.5, 0, y, 4.6, 3.6, 5.2, '#16466f', '#101214');
  box(houseAt - 5.5, 0, y + 2.4, 4.7, 3.7, 1.1, '#e6e2d6');
  box(houseAt - 5.5, 0, y + 4.4, 4.7, 3.7, 0.85, '#101214');
  bar(fb, p(houseAt + 2, 0, y), p(houseAt + 2, 0, y + 8.5), 0.3, '#d9d4c7');
  bar(fb, p(houseAt + 2, -2.4, y + 6), p(houseAt + 2, 2.4, y + 6), 0.2, '#d9d4c7');
  // Inside the arch: dark walls and a low ceiling, so the road reads as a tunnel through the house.
  for (const e of [-1, 1]) panel(fb, p(h0, e * arch, deck - 0.05), p(h1, e * arch, deck - 0.05), p(h1, e * arch, deck + HEAD), p(h0, e * arch, deck + HEAD), '#3a3f45');
  panel(fb, p(h0, -arch, deck + HEAD), p(h1, -arch, deck + HEAD), p(h1, arch, deck + HEAD), p(h0, arch, deck + HEAD), '#2b3035');
  // Winches and bollards on the open stern deck, and hatch covers between the containers and the rail.
  for (const e of [-1, 1]) {
    box(-half + 7, e * 7, deck - 0.05, 2.4, 2, 1.5, '#4a4f55');
    box(-half + 4, e * 3.4, deck - 0.05, 0.7, 0.7, 0.9, '#26282b');
    for (let a = half - 30; a < half - 8; a += 7) box(a, e * (width(a) - 1.2), deck - 0.05, 0.6, 0.6, 0.8, '#26282b');
  }

  // A lifeboat still hangs from its davits on the port side of the house.
  box(houseAt, -hb + 0.4, deck + HEAD + 0.6, 7.5, 2.3, 1.6, '#e07b1f', '#c96a15');
  for (const da of [-3, 3]) bar(fb, p(houseAt + da, -hb + 1.5, deck + HEAD), p(houseAt + da, -hb + 0.2, deck + HEAD + 3.4), 0.25, '#d9d4c7');
}

// --- The mega yacht ----------------------------------------------------------------------

function megaYacht(s: Site, length: number, beam: number, level: number, crowd: CrowdSpot[], rng: () => number) {
  const fb = s.fb;
  const hb = beam / 2;
  const WHITE = '#f6f6f2';
  const NAVY = '#17273b';
  const GLASS = '#1d2a36';
  const TEAK = '#b98a5a';
  const p = (a: number, c: number, y: number): V3 => s.p(a, c + hb, level + y);
  const box = (a: number, c: number, y: number, da: number, dc: number, h: number, colour: THREE.ColorRepresentation, top?: THREE.ColorRepresentation) => s.box(a, c + hb, level + y, da, dc, h, colour, top);
  const body = length * 0.7;
  // Hull: a navy foot, white topsides, and a long pointed bow.
  box(body / 2, 0, -1.2, body, beam, 2, NAVY);
  box(body / 2, 0, 0.8, body, beam, 2.4, WHITE, TEAK);
  for (const e of [-1, 1]) {
    panel(fb, p(body, e * hb, -1.2), p(length, 0, -1.2), p(length, 0, 0.8), p(body, e * hb, 0.8), NAVY);
    panel(fb, p(body, e * hb, 0.8), p(length, 0, 0.8), p(length + 3, 0, 3.6), p(body, e * hb, 3.2), WHITE);
  }
  leaf(fb, p(body, -hb, 3.2), p(body, hb, 3.2), p(length + 3, 0, 3.6), WHITE);
  // Three decks of dark glass under white roofs, each shorter than the one below.
  const decks: [number, number, number][] = [[length * 0.16, length * 0.66, beam - 1.6], [length * 0.24, length * 0.6, beam - 3], [length * 0.32, length * 0.54, beam - 5]];
  let y = 3.2;
  decks.forEach(([a0, a1, w]) => {
    box((a0 + a1) / 2, 0, y, a1 - a0, w, 2.3, GLASS);
    box((a0 + a1) / 2 - 1.5, 0, y + 2.3, a1 - a0 + 5, w + 1.4, 0.3, WHITE);
    for (let a = a0 + 3; a < a1; a += 5) for (const e of [-1, 1]) box(a, (e * w) / 2, y, 0.35, 0.2, 2.3, WHITE);
    y += 2.6;
  });
  // The radar arch and a mast with pennants down to the bow and the stern.
  const top = y;
  for (const e of [-1, 1]) bar(fb, p(length * 0.42, e * 3, top), p(length * 0.4, e * 2, top + 3), 0.5, WHITE);
  box(length * 0.4, 0, top + 3, 2, 5.4, 0.4, WHITE);
  bar(fb, p(length * 0.4, 0, top + 3.4), p(length * 0.4, 0, top + 7), 0.2, WHITE);
  const flags = ['#003580', '#d21034', '#009543', '#ffce00', '#ffffff'];
  for (const [end, endY] of [[length + 2, 3.8], [1, 3.6]] as P[]) {
    const N = 16;
    for (let i = 1; i < N; i++) {
      const t = i / N;
      const at = (u: number, drop: number): V3 => p(length * 0.4 + (end - length * 0.4) * u, 0, top + 7 + (endY - top - 7) * u - Math.sin(u * Math.PI) * 1.6 - drop);
      leaf(fb, at(t - 0.018, 0), at(t + 0.018, 0), at(t, 1.1), flags[i % flags.length]);
    }
  }
  // The open aft decks: a helipad low down, the pool above it, and the VIP lounge under parasols on top.
  const pad = length * 0.08;
  for (let i = 0; i < 12; i++) {
    const [t0, t1] = [(i / 12) * Math.PI * 2, ((i + 1) / 12) * Math.PI * 2];
    const ring = (t: number, r: number): V3 => p(pad + Math.cos(t) * r, Math.sin(t) * r, 3.25);
    fb.quad(ring(t0, 3.4), ring(t0, 4), ring(t1, 4), ring(t1, 3.4), '#f2c230');
    fb.quad(ring(t1, 3.4), ring(t1, 4), ring(t0, 4), ring(t0, 3.4), '#f2c230');
  }
  for (const [a, c, da, dc] of [[-1.3, 0, 0.6, 3.6], [1.3, 0, 0.6, 3.6], [0, 0, 2.6, 0.6]]) box(pad + a, c, 3.2, da, dc, 0.06, '#f2c230');
  box(length * 0.2, 0, 5.8, 5, beam - 5, 0.12, '#35c4dc');
  const lounge: [number, number, number][] = [[length * 0.27, length * 0.31, 8.4], [length * 0.17, length * 0.235, 5.8], [length * 0.56, length * 0.6, 11]];
  const awning = ['#f6f6f2', '#d21034', '#003580', '#009543'];
  lounge.forEach(([a0, a1, deckY], n) => {
    for (let a = a0; a <= a1; a += 2.6) {
      for (const c of [-beam / 2 + 2.6, 0, beam / 2 - 2.6]) {
        if (n === 1 && c === 0) continue; // the pool
        if (rng() < 0.45) {
          bar(fb, p(a, c, deckY), p(a, c, deckY + 2.3), 0.08, '#d9d4c7');
          for (let i = 0; i < 6; i++) {
            const [t0, t1] = [(i / 6) * Math.PI * 2, ((i + 1) / 6) * Math.PI * 2];
            leaf(fb, p(a, c, deckY + 2.6), p(a + Math.cos(t0) * 1.3, c + Math.sin(t0) * 1.3, deckY + 2.15), p(a + Math.cos(t1) * 1.3, c + Math.sin(t1) * 1.3, deckY + 2.15), awning[(i + n) % 2 ? 0 : 1 + (Math.round(a) % 3)]);
          }
        }
        for (let k = 0; k < 3; k++) {
          const [x, z] = s.at(a + (rng() - 0.5) * 2, c + hb + (rng() - 0.5) * 2);
          crowd.push({ x, y: level + deckY + 0.05, z, yaw: rng() * Math.PI * 2 });
        }
      }
    }
  });
  // A tender lies alongside.
  box(length * 0.3, hb + 2.6, -0.4, 9, 2.6, 1.2, WHITE, TEAK);
  box(length * 0.31, hb + 2.6, 0.8, 3, 2, 1, GLASS);
}

// --- Water --------------------------------------------------------------------------------

/** One channel of the braided river: a thin sheet of water that follows the sand. */
function riverChannel(group: THREE.Group, points: P[], width: number, ctx: LandmarkContext) {
  const fb = new FlatBuilder();
  // An even, flowing line through the points.
  const line: P[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i], points[i + 1]];
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4));
    for (let k = 0; k < n; k++) line.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  line.push(points[points.length - 1]);
  const soft = line.map((_, i) => {
    let [x, z, w] = [0, 0, 0];
    for (let k = -4; k <= 4; k++) {
      const q = line[Math.max(0, Math.min(line.length - 1, i + k))];
      const g = Math.exp((-k * k) / 8);
      x += q[0] * g;
      z += q[1] * g;
      w += g;
    }
    return [x / w, z / w] as P;
  });
  const row = (i: number): V3[] => {
    const [a, b] = [soft[Math.max(0, i - 1)], soft[Math.min(soft.length - 1, i + 1)]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [nx, nz] = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    const taper = Math.min(1, i / 5 + 0.25, (soft.length - 1 - i) / 5 + 0.25);
    const w = (width / 2) * taper * (0.8 + 0.35 * Math.sin(i * 0.37 + points[0][0]));
    return [-1, -0.5, 0, 0.5, 1].map((t): V3 => {
      const [x, z] = [soft[i][0] + nx * w * t, soft[i][1] + nz * w * t];
      return [x, ctx.groundAt(x, z) + (ctx.drivableDist(x, z) < 0.4 ? 0.24 : 0.09), z];
    });
  };
  let prev = row(0);
  for (let i = 1; i < soft.length; i++) {
    const next = row(i);
    for (let k = 0; k < 4; k++) {
      const colour = new THREE.Color(k === 0 || k === 3 ? '#9fd6d3' : '#74bfc9').offsetHSL(0, 0, (hash2(i, k + Math.round(points[0][1])) - 0.5) * 0.05);
      fb.quad(prev[k], next[k], next[k + 1], prev[k + 1], colour);
      fb.quad(prev[k + 1], next[k + 1], next[k], prev[k], colour);
    }
    prev = next;
  }
  const water = new THREE.Mesh(fb.build(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.28, metalness: 0.1 }));
  water.name = 'River';
  water.receiveShadow = true;
  group.add(water);
}

// --- What lives and lies on that coast -------------------------------------------------------

/** Turn a spot into an animal's own frame: boxes placed `along` its back and `across` it. */
function creature(fb: FlatBuilder, x: number, y: number, z: number, yaw: number, scale: number) {
  const at = (along: number, across: number, h: number): V3 => [x + (Math.sin(yaw) * along + Math.cos(yaw) * across) * scale, y + h * scale, z + (Math.cos(yaw) * along - Math.sin(yaw) * across) * scale];
  const box = (along: number, across: number, h: number, w: number, tall: number, d: number, colour: string) => {
    const [px, py, pz] = at(along, across, h);
    fb.box(px, py, pz, yaw, w * scale, tall * scale, d * scale, colour);
  };
  return { at, box };
}

/** Cape fur seals, hauled out on the sand in their dozens. */
function seals(fb: FlatBuilder, points: P[], count: number, ctx: LandmarkContext) {
  points.forEach(([cx, cz], n) => {
    for (let i = 0; i < count; i++) {
      const r = Math.sqrt(hash2(i, n * 7 + 1)) * (4 + count * 0.35);
      const t = hash2(i, n * 7 + 2) * Math.PI * 2;
      const [x, z] = [cx + Math.cos(t) * r, cz + Math.sin(t) * r * 0.6];
      if (ctx.drivableDist(x, z) < 5) continue;
      const pup = hash2(i, n * 7 + 3) < 0.25;
      const { box } = creature(fb, x, ctx.groundAt(x, z), z, hash2(i, n * 7 + 4) * 6.28, pup ? 0.55 : 0.8 + hash2(i, n * 7 + 5) * 0.5);
      const coat = pup ? '#2a2422' : ['#6b5544', '#5a4638', '#7a634e', '#4a3a30'][i % 4];
      box(0, 0, -0.05, 0.75, 0.55, 1.7, coat);
      box(0.95, 0, 0.3, 0.5, 0.55, 0.6, coat);
      box(1.25, 0, 0.75, 0.32, 0.32, 0.42, coat);
      box(-1.05, 0, -0.05, 0.9, 0.16, 0.5, '#3a2e27');
    }
  });
}

/** Flamingos wading where the river meets the lagoon. */
function flamingos(fb: FlatBuilder, points: P[], count: number, level: number, ctx: LandmarkContext) {
  points.forEach(([cx, cz], n) => {
    for (let i = 0; i < count; i++) {
      const [x, z] = [cx + (hash2(i, n * 5 + 1) - 0.5) * 26, cz + (hash2(i, n * 5 + 2) - 0.5) * 16];
      const y = Math.max(ctx.groundAt(x, z), level - 0.5);
      const { at, box } = creature(fb, x, y, z, hash2(i, n * 5 + 3) * 6.28, 1);
      const pink = ['#f39ab0', '#f7b3c2', '#ef7f9a'][i % 3];
      for (const e of [-0.08, 0.08]) bar(fb, at(0, e, 0), at(0, e, 0.85), 0.04, '#e86f8c');
      box(0, 0, 0.82, 0.3, 0.3, 0.62, pink);
      const feeding = hash2(i, n * 5 + 4) < 0.4;
      bar(fb, at(0.28, 0, 1), at(feeding ? 0.62 : 0.4, 0, feeding ? 0.3 : 1.7), 0.07, pink);
      if (!feeding) box(0.5, 0, 1.66, 0.1, 0.1, 0.24, '#f7b3c2');
    }
  });
}

/** Oryx: fawn, with a black and white face and two long straight horns. */
function oryx(fb: FlatBuilder, points: P[], ctx: LandmarkContext) {
  points.forEach(([x, z], k) => {
    const { at, box } = creature(fb, x, ctx.groundAt(x, z), z, 0.4 + hash2(k, 61) * 5.5, 1.05);
    const coat = ['#b7a58c', '#ad9a80', '#c1b097'][k % 3];
    box(0, 0, 0.75, 0.55, 0.62, 1.5, coat);
    box(0, 0, 0.72, 0.57, 0.1, 1.52, '#2b2623');
    box(0, 0, 0.62, 0.5, 0.12, 1.3, '#efe9da');
    for (const a of [-0.6, 0.6]) for (const c of [-0.18, 0.18]) {
      box(a, c, 0.36, 0.13, 0.4, 0.13, '#2b2623');
      box(a, c, -0.05, 0.11, 0.42, 0.11, '#efe9da');
    }
    box(0.85, 0, 1.15, 0.3, 0.5, 0.36, coat);
    box(1.1, 0, 1.38, 0.24, 0.3, 0.5, '#efe9da');
    box(1.14, 0, 1.48, 0.26, 0.1, 0.4, '#2b2623');
    for (const c of [-0.09, 0.09]) bar(fb, at(0.98, c, 1.68), at(0.4, c * 2.4, 2.7), 0.05, '#2b2623');
    box(-0.8, 0, 0.7, 0.07, 0.62, 0.07, '#2b2623');
  });
}

/** Quiver trees: a fat pale trunk that forks and forks again, each tip a tuft of blue-green leaves. */
function quiverTrees(fb: FlatBuilder, points: P[], tall: number, ctx: LandmarkContext) {
  points.forEach(([x, z], k) => {
    const h = tall * (0.75 + hash2(k, 71) * 0.5);
    const y = ctx.groundAt(x, z);
    const branch = (a: V3, dir: number, lean: number, len: number, t: number, depth: number) => {
      const b: V3 = [a[0] + Math.cos(dir) * lean * len, a[1] + len, a[2] + Math.sin(dir) * lean * len];
      bar(fb, a, b, t, depth === 0 ? '#c9b98a' : '#d6c79a');
      if (depth >= 2) {
        fb.box(b[0], b[1] - 0.1, b[2], dir, t * 3.2, t * 2.2, t * 3.2, ['#6f8f6a', '#5f8468', '#7a9a72'][(k + depth) % 3], '#8aa67c');
        return;
      }
      const forks = depth === 0 ? 3 : 2;
      for (let i = 0; i < forks; i++) branch(b, dir + (i - (forks - 1) / 2) * 2.1 + hash2(k * 5 + i, depth + 72) * 0.9, 0.55, len * 0.55, t * 0.6, depth + 1);
    };
    branch([x, y - 0.3, z], hash2(k, 73) * 6.28, 0.06, h * 0.5, h * 0.11, 0);
  });
}

/** Welwitschias: two torn, strap-like leaves sprawled on the gravel. */
function welwitschias(fb: FlatBuilder, points: P[], ctx: LandmarkContext) {
  points.forEach(([x, z], k) => {
    const y = ctx.groundAt(x, z);
    fb.box(x, y - 0.1, z, 0, 0.7, 0.35, 0.7, '#5a4630');
    for (let i = 0; i < 6; i++) {
      const t = (i / 6) * Math.PI * 2 + hash2(k, i + 80) * 0.5;
      const len = 1.4 + hash2(k, i + 86) * 1.4;
      const at = (r: number, side: number, lift: number): V3 => {
        const [px, pz] = [x + Math.cos(t) * r - Math.sin(t) * side, z + Math.sin(t) * r + Math.cos(t) * side];
        return [px, ctx.groundAt(px, pz) + lift, pz];
      };
      panel(fb, at(0.3, -0.3, 0.3), at(0.3, 0.3, 0.3), at(len, 0.42, 0.08), at(len, -0.42, 0.08), i % 2 ? '#6f8a52' : '#7d945a');
      leaf(fb, at(len, 0.42, 0.08), at(len, -0.42, 0.08), at(len + 0.6, 0, 0.05), '#8a7a4a');
    }
  });
}

/** A whale's skeleton: a row of rib arches along the spine, bleached white, and the skull at one end. */
function whaleBones(s: Site, length: number, ctx: LandmarkContext) {
  const fb = s.fb;
  const n = Math.max(4, Math.round(length / 2.2));
  for (let i = 0; i <= n; i++) {
    const u = (length * i) / n;
    const size = 0.45 + 0.55 * Math.sin((i / n) * Math.PI * 0.9 + 0.25);
    const y = ctx.groundAt(...s.at(u, 0)) - 0.2;
    for (const e of [-1, 1]) {
      let prev = s.p(u, e * 2.3 * size, y);
      for (let k = 1; k <= 5; k++) {
        const t = (k / 5) * 1.35;
        const next = s.p(u + k * 0.06, e * 2.3 * size * Math.cos(t), y + 3.3 * size * Math.sin(t));
        bar(fb, prev, next, 0.2 * size + 0.05, BONE);
        prev = next;
      }
    }
    if (i < n) bar(fb, s.p(u, 0, y + 0.25), s.p(u + length / n, 0, y + 0.25), 0.32, '#ddd6c2');
  }
  const y = ctx.groundAt(...s.at(length + 2.4, 0));
  s.box(length + 2.4, 0, y - 0.2, 3.6, 1.9, 1.1, BONE, '#f4f0e4');
  s.box(length + 5, 0, y - 0.2, 2.2, 1, 0.7, BONE, '#f4f0e4');
}

/** A skull and crossed bones, flat on a board: `a` along and `h` up are the board's own, `r` the skull's size. */
function skull(fb: FlatBuilder, at: (a: number, h: number, out: number) => V3, r: number) {
  const disc = (ca: number, ch: number, ra: number, rh: number, colour: string, out: number) => {
    for (let i = 0; i < 10; i++) {
      const [t0, t1] = [(i / 10) * Math.PI * 2, ((i + 1) / 10) * Math.PI * 2];
      leaf(fb, at(ca, ch, out), at(ca + Math.cos(t0) * ra, ch + Math.sin(t0) * rh, out), at(ca + Math.cos(t1) * ra, ch + Math.sin(t1) * rh, out), colour);
    }
  };
  for (const e of [-1, 1]) {
    panel(fb, at(-1.5 * r, e * -1.25 * r - 0.14 * r, 0.03), at(1.5 * r, e * 1.25 * r - 0.14 * r, 0.03), at(1.5 * r, e * 1.25 * r + 0.14 * r, 0.03), at(-1.5 * r, e * -1.25 * r + 0.14 * r, 0.03), BONE);
    for (const end of [-1, 1]) disc(end * 1.5 * r, end * e * 1.25 * r, 0.22 * r, 0.22 * r, BONE, 0.03);
  }
  disc(0, 0.2 * r, 0.8 * r, 0.75 * r, '#f4f0e4', 0.05);
  panel(fb, at(-0.42 * r, -0.85 * r, 0.05), at(0.42 * r, -0.85 * r, 0.05), at(0.48 * r, -0.2 * r, 0.05), at(-0.48 * r, -0.2 * r, 0.05), '#f4f0e4');
  for (const e of [-1, 1]) disc(e * 0.33 * r, 0.18 * r, 0.21 * r, 0.24 * r, '#17181a', 0.07);
  leaf(fb, at(0, -0.02 * r, 0.07), at(-0.1 * r, -0.28 * r, 0.07), at(0.1 * r, -0.28 * r, 0.07), '#17181a');
  for (let i = -1; i <= 1; i++) panel(fb, at(i * 0.22 * r - 0.02 * r, -0.8 * r, 0.07), at(i * 0.22 * r + 0.02 * r, -0.8 * r, 0.07), at(i * 0.22 * r + 0.02 * r, -0.48 * r, 0.07), at(i * 0.22 * r - 0.02 * r, -0.48 * r, 0.07), '#17181a');
}

/** The park gate across a road: two black doors with skulls, and a pair of whale ribs crossed above. */
function skeletonGate(s: Site, length: number, ctx: LandmarkContext) {
  const fb = s.fb;
  const y = Math.min(ctx.groundAt(...s.at(0, 0)), ctx.groundAt(...s.at(length, 0))) - 0.3;
  for (const [u0, u1] of [[-7.5, 0], [length, length + 7.5]]) {
    s.box(u0 === -7.5 ? -8 : length + 8, 0, y, 1.1, 1.1, 5.6, '#cdbb92', '#b8a67e');
    s.box(u0 === -7.5 ? 0 : length, 0, y, 1.1, 1.1, 5.6, '#cdbb92', '#b8a67e');
    panel(fb, s.p(u0, 0, y + 0.9), s.p(u1, 0, y + 0.9), s.p(u1, 0, y + 5), s.p(u0, 0, y + 5), '#1d1f22');
    for (const out of [-1, 1]) skull(fb, (a, h, o) => s.p((u0 + u1) / 2 + a * out, o * out, y + 3 + h), 1.35);
  }
  // The ribs: from the top of each inner post up over the road.
  for (const e of [-1, 1]) {
    let prev = s.p(e > 0 ? length : 0, 0, y + 5.6);
    for (let k = 1; k <= 8; k++) {
      const t = k / 8;
      const next = s.p(length / 2 + e * (length / 2) * (1 - t * 1.12), 0, y + 5.6 + 5.4 * Math.sin(t * 1.5));
      bar(fb, prev, next, 0.5 - t * 0.25, BONE);
      prev = next;
    }
  }
}

/** Namibia's flag on tall poles: blue above, green below, a red band with white edges between, and the sun. */
function namibiaFlags(s: Site, length: number, ctx: LandmarkContext) {
  const n = Math.max(1, Math.round(length / 12));
  for (let k = 0; k <= n; k++) {
    const u = (length * k) / n;
    const y = ctx.groundAt(...s.at(u, 0));
    s.box(u, 0, y - 0.5, 0.18, 0.18, 11.5, '#e8eaeb');
    const sway = 0.3 + hash2(k, 11) * 0.5;
    const [W, H] = [4.2, 2.8];
    const at = (a: number, h: number, off = 0) => s.p(u + 0.1 + a * W, a * sway + off, y + 8 + h * H);
    const fill = (pts: P[], colour: string, off = 0) => {
      for (let i = 1; i + 1 < pts.length; i++) leaf(s.fb, at(pts[0][0], pts[0][1], off), at(pts[i][0], pts[i][1], off), at(pts[i + 1][0], pts[i + 1][1], off), colour);
    };
    fill([[0, 1], [0, 0.3], [0.7, 1]], '#003580');
    fill([[0, 0.3], [0, 0.22], [0.78, 1], [0.7, 1]], '#ffffff');
    fill([[0, 0.22], [0, 0], [0.22, 0], [1, 0.78], [1, 1], [0.78, 1]], '#d21034');
    fill([[0.22, 0], [0.3, 0], [1, 0.7], [1, 0.78]], '#ffffff');
    fill([[0.3, 0], [1, 0], [1, 0.7]], '#009543');
    for (const off of [-0.05, 0.05]) {
      const rays: P[] = Array.from({ length: 12 }, (_, i): P => [0.19 + Math.cos((i / 12) * 6.283) * (i % 2 ? 0.07 : 0.115) * (H / W), 0.74 + Math.sin((i / 12) * 6.283) * (i % 2 ? 0.07 : 0.115)]);
      for (let i = 0; i < 12; i++) leaf(s.fb, at(0.19, 0.74, off), at(...rays[i], off), at(...rays[(i + 1) % 12], off), '#ffce00');
    }
  }
}

/** An old wreck in the sand: a keel, a row of rusted frames, and what is left of the bow. */
function oldWreck(s: Site, length: number, ctx: LandmarkContext) {
  const fb = s.fb;
  const y = (u: number, v = 0) => ctx.groundAt(...s.at(u, v));
  const n = Math.round(length / 3);
  for (let i = 0; i <= n; i++) {
    const u = (length * i) / n;
    const w = 4.2 * Math.sin((i / n) * Math.PI * 0.85 + 0.3);
    const tall = (2.2 + hash2(i, 91) * 3.2) * (i > n * 0.6 ? 1.3 : 0.8);
    for (const e of [-1, 1]) {
      if (hash2(i, 92 + e) < 0.2) continue;
      bar(fb, s.p(u, e * w * 0.55, y(u) - 0.6), s.p(u, e * w, y(u) + tall * 0.55), 0.3, RUST[3]);
      bar(fb, s.p(u, e * w, y(u) + tall * 0.55), s.p(u, e * w * 1.02, y(u) + tall), 0.26, RUST[4]);
    }
  }
  // The bow still stands, leaning.
  for (const e of [-1, 1]) panel(fb, s.p(length * 0.72, e * 3.6, y(length * 0.72) - 0.8), s.p(length + 3, 0, y(length) - 0.8), s.p(length + 5.5, 0, y(length) + 7.5), s.p(length * 0.72, e * 3.9, y(length * 0.72) + 6), e > 0 ? RUST[3] : RUST[5]);
  s.box(length * 0.3, 0, y(length * 0.3) - 0.5, 5, 3, 2.6, RUST[4], RUST[5]);
  bar(fb, s.p(length * 0.3, 0, y(length * 0.3) + 2), s.p(length * 0.3 + 1.2, 0.6, y(length * 0.3) + 8.5), 0.5, RUST[5]);
}

/** Safari trucks parked on the sand, some with their roof tents up. */
function safariTrucks(fb: FlatBuilder, points: P[], ctx: LandmarkContext) {
  points.forEach(([x, z], k) => {
    const { at, box } = creature(fb, x, ctx.groundAt(x, z), z, hash2(k, 95) * 6.28, 1);
    const paint = ['#e9e4d6', '#c9b98a', '#6b705a', '#d9d4c7', '#a8553a'][k % 5];
    box(0, 0, 0.45, 1.9, 0.85, 4.9, paint);
    box(-0.5, 0, 1.3, 1.8, 0.85, 3.2, paint);
    box(0.72, 0, 1.4, 1.7, 0.6, 0.1, '#27323a');
    for (const a of [-1.5, 1.5]) for (const c of [-0.95, 0.95]) box(a, c, 0, 0.3, 0.85, 0.85, '#1d1f22');
    if (k % 3 !== 2) {
      const tent = ['#d2a04a', '#6b705a', '#c2552f'][k % 3];
      const [a0, a1] = [-1.9, 0.6];
      for (const c of [-0.85, 0.85]) panel(fb, at(a0, c, 2.2), at(a1, c, 2.2), at(a1, 0, 3.5), at(a0, 0, 3.5), tent);
      for (const a of [a0, a1]) leaf(fb, at(a, -0.85, 2.2), at(a, 0.85, 2.2), at(a, 0, 3.5), '#e9e4d6');
    } else box(-0.5, 0, 2.15, 1.5, 0.3, 2.4, '#3a3f45');
  });
}

/** Fans on the sand: standing in a loose crowd round each spot, facing the lap, with a few parasols. */
function duneFans(fb: FlatBuilder, points: P[], across: number, ctx: LandmarkContext, crowd: CrowdSpot[], rng: () => number) {
  const road = ctx.pathById('main')!;
  for (const [cx, cz] of points) {
    const count = Math.round(across * across * 0.16);
    for (let i = 0; i < count; i++) {
      const r = Math.sqrt(rng()) * across * 0.5;
      const t = rng() * Math.PI * 2;
      const [x, z] = [cx + Math.cos(t) * r, cz + Math.sin(t) * r];
      if (ctx.drivableDist(x, z) < 7) continue;
      const [rx, rz] = road.pointAt(road.project(x, z).s);
      crowd.push({ x, y: ctx.groundAt(x, z), z, yaw: Math.atan2(rx - x, rz - z) });
    }
    for (let i = 0; i < Math.max(1, Math.round(across / 9)); i++) {
      const [x, z] = [cx + (rng() - 0.5) * across * 0.7, cz + (rng() - 0.5) * across * 0.7];
      if (ctx.drivableDist(x, z) < 9) continue;
      const y = ctx.groundAt(x, z);
      bar(fb, [x, y, z], [x, y + 2.4, z], 0.08, '#d9d4c7');
      const cloth = ['#003580', '#d21034', '#009543', '#ffce00', '#f6f6f2'][Math.floor(rng() * 5)];
      for (let k = 0; k < 6; k++) {
        const [t0, t1] = [(k / 6) * Math.PI * 2, ((k + 1) / 6) * Math.PI * 2];
        leaf(fb, [x, y + 2.75, z], [x + Math.cos(t0) * 1.5, y + 2.25, z + Math.sin(t0) * 1.5], [x + Math.cos(t1) * 1.5, y + 2.25, z + Math.sin(t1) * 1.5], k % 2 ? '#f6f6f2' : cloth);
      }
    }
  }
}

/** Rows of parked cars, campers and buses on the paddock's car park. The frame runs along the first row. */
function carPark(s: Site, length: number, depth: number, ctx: LandmarkContext) {
  const paints = ['#e9e4d6', '#3a3f45', '#a8553a', '#2c5f8a', '#c9b98a', '#d9d4c7', '#6b705a', '#b5452c', '#1d1f22', '#f6f6f2'];
  let k = 0;
  for (let v = 2; v < depth; v += 7.5) {
    for (let u = 1.5; u < length; u += 3.1, k++) {
      if (hash2(k, 97) < 0.16) continue;
      const big = hash2(k, 98) > 0.9;
      const y = ctx.groundAt(...s.at(u, v));
      const paint = paints[Math.floor(hash2(k, 99) * paints.length)];
      s.box(u, v, y + 0.3, 1.9, big ? 6.4 : 4.4, big ? 2.4 : 0.75, paint, big ? '#d9d4c7' : undefined);
      if (!big) s.box(u, v - 0.3, y + 1.05, 1.7, 2.4, 0.65, '#27323a', paint);
      if (big) u += 0.6;
    }
  }
}

export function namibiaLandmarks(group: THREE.Group, ctx: LandmarkContext, crowd: CrowdSpot[]) {
  return (l: { style: string; length: number; points?: P[] }, s: Site, depth: number, _ground: Ground, rng: () => number): boolean => {
    const points = l.points ?? [];
    if (l.style === 'shipwreck') shipwreck(s, l.length, depth, points[0]?.[0] ?? 8, points[0]?.[1] ?? 1, ctx);
    else if (l.style === 'mega-yacht') megaYacht(s, l.length, depth, points[0]?.[0] ?? 0, crowd, rng);
    else if (l.style === 'river-channel') riverChannel(group, points, l.length, ctx);
    else if (l.style === 'seals') seals(s.fb, points, l.length, ctx);
    else if (l.style === 'flamingos') flamingos(s.fb, points, l.length, depth, ctx);
    else if (l.style === 'oryx') oryx(s.fb, points, ctx);
    else if (l.style === 'quiver-trees') quiverTrees(s.fb, points, l.length, ctx);
    else if (l.style === 'welwitschias') welwitschias(s.fb, points, ctx);
    else if (l.style === 'whale-bones') whaleBones(s, l.length, ctx);
    else if (l.style === 'skeleton-gate') skeletonGate(s, l.length, ctx);
    else if (l.style === 'namibia-flags') namibiaFlags(s, l.length, ctx);
    else if (l.style === 'old-wreck') oldWreck(s, l.length, ctx);
    else if (l.style === 'safari-trucks') safariTrucks(s.fb, points, ctx);
    else if (l.style === 'dune-fans') duneFans(s.fb, points, l.length, ctx, crowd, rng);
    else if (l.style === 'car-park') carPark(s, l.length, depth, ctx);
    else return false;
    return true;
  };
}
