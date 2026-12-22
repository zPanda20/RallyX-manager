/**
 * The Australia track's own pieces (track 13): the giant red rock in the middle,
 * the dry creek, the painted grandstands, the roadhouse, a windmill, a road
 * train, ghost gums and kangaroos. Render only.
 *
 * The paintings on the grandstands are in the spirit of Central Desert dot
 * painting (rings, lines of dots, bands of colour that follow the shapes). They
 * are worked out here from plain geometry and a seed. They copy no artwork and
 * no design with a story of its own, and the rock is an invented one.
 */
import * as THREE from 'three';
import { createRng, hash2 } from '../sim/rng';
import { FlatBuilder } from './flatBuilder';
import type { CrowdSpot, LandmarkContext, Site } from './landmarks';
import type { CreekTag, MonolithTag } from './scenery';

type P = [number, number];
type V3 = [number, number, number];
type Ground = (u0: number, u1: number, v0?: number, v1?: number) => { lo: number; hi: number };

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function distToLine(line: P[], x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az] = line[i];
    const [dx, dz] = [line[i + 1][0] - ax, line[i + 1][1] - az];
    const t = clamp01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

// --- The dry creek ---------------------------------------------------------------------

export interface Creek {
  /** Distance from the middle of the bed (m). */
  dist(x: number, z: number): number;
  /** The ground here, given the land without a creek and the distance to the nearest road's edge. */
  terrain(x: number, z: number, land: number, roadDist: number): number;
}

/** A sandy bed cut into the plain. Beside a road the road's own dip takes over. */
export function readCreek(tag: CreekTag): Creek {
  const dist = (x: number, z: number) => distToLine(tag.points, x, z);
  const half = tag.width / 2;
  return {
    dist,
    terrain: (x, z, land, roadDist) => {
      const d = dist(x, z);
      if (d > half + 7 || land <= tag.level) return land;
      return land + (tag.level - land) * (1 - smooth(half - 2, half + 7, d)) * smooth(1, 9, roadDist);
    },
  };
}

// --- The rock ----------------------------------------------------------------------------

export interface Monolith {
  tag: MonolithTag;
  /** Height above its foot, 0 outside its outline. */
  height(x: number, z: number): number;
  /** Its edge in a direction from the middle. */
  edge(angle: number): number;
  gully(angle: number): number;
  centre: P;
}

export function readMonolith(tag: MonolithTag): Monolith {
  const o = tag.outline;
  const centre: P = [o.reduce((a, p) => a + p[0], 0) / o.length, o.reduce((a, p) => a + p[1], 0) / o.length];
  // How far the outline is from the middle, all the way round.
  const N = 240;
  const reach = Array.from({ length: N }, (_, k) => {
    const a = (k / N) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    let best = 1;
    o.forEach(([ax, az], i) => {
      const [bx, bz] = o[(i + 1) % o.length];
      const [px, pz, ex, ez] = [ax - centre[0], az - centre[1], bx - ax, bz - az];
      const det = ex * s - ez * c;
      if (Math.abs(det) < 1e-9) return;
      const r = (ex * pz - ez * px) / det;
      const t = (c * pz - s * px) / det;
      if (r > 0 && t >= 0 && t <= 1) best = Math.max(best, r);
    });
    return best;
  });
  const soft = reach.map((_, i) => [-3, -2, -1, 0, 1, 2, 3].reduce((a, k) => a + reach[(i + k + N) % N], 0) / 7);
  /** Rain gullies running down the sides: 0 on the ribs, 1 in the deepest. */
  const gully = (a: number) => Math.pow(Math.abs(Math.sin(a * 13 + 2.2 * Math.sin(a * 3 + 1) + 0.7)), 5) * (0.55 + 0.45 * Math.sin(a * 5 + 2));
  const edge = (a: number) => {
    const f = ((((a / (Math.PI * 2)) % 1) + 1) % 1) * N;
    const i = Math.floor(f) % N;
    return (soft[i] + (soft[(i + 1) % N] - soft[i]) * (f - Math.floor(f))) * (1 - 0.075 * gully(a));
  };
  return {
    tag,
    centre,
    edge,
    gully,
    height: (x, z) => {
      const [dx, dz] = [x - centre[0], z - centre[1]];
      const a = Math.atan2(dz, dx);
      const inward = 1 - Math.hypot(dx, dz) / edge(a);
      if (inward <= 0) return 0;
      // Steep at the foot, rounding over to a long, gently rolling top.
      const side = 1 - Math.pow(1 - Math.min(1, inward / 0.36), 2.7);
      const top = 1 + (0.045 * Math.sin(x / 19 + 1) + 0.04 * Math.sin(z / 23 + x / 41)) * smooth(0.2, 0.6, inward);
      return tag.height * side * top * (1 - 0.2 * gully(a) * (1 - smooth(0.3, 0.75, inward)));
    },
  };
}

export function buildMonoliths(group: THREE.Group, rocks: Monolith[], landAt: (x: number, z: number) => number) {
  const fb = new FlatBuilder();
  const c = new THREE.Color();
  rocks.forEach((rock, n) => {
    const far = rock.tag.far ?? false;
    const [cx, cz] = rock.centre;
    const y0 = landAt(cx, cz);
    const rings = far ? [1.02, 0.94, 0.8, 0.6, 0.3, 0] : [1.03, 0.99, 0.965, 0.93, 0.89, 0.84, 0.78, 0.71, 0.62, 0.5, 0.35, 0.17, 0];
    const N = far ? 26 : 168;
    const at = (k: number, i: number): V3 => {
      const a = ((k % N) / N) * Math.PI * 2;
      const r = rings[i] * rock.edge(a);
      const [x, z] = [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
      return i === 0 ? [x, Math.min(y0, landAt(x, z)) - 1.5, z] : [x, y0 + rock.height(x, z), z];
    };
    const paint = (k: number, i: number, half: number) => {
      const g = rock.gully(((k + 0.5) / N) * Math.PI * 2);
      c.set(rock.tag.colour ?? '#a9492e');
      if (!far && i < 9) {
        if (g > 0.42) c.lerp(new THREE.Color('#4d2823'), 0.6 * g); // the dark stain where the water runs down
        else if (i > 1 && i < 6 && hash2(k * 3 + half, i + n * 50) > 0.975) c.set('#6b3022'); // a hollow
      }
      return c.offsetHSL(0, 0, (hash2(k * 2 + half, i + 20 + n * 50) - 0.5) * 0.045 + (far ? 0 : i > 8 ? 0.025 : 0.02 * Math.sin(i * 2.1)));
    };
    for (let i = 0; i + 1 < rings.length; i++)
      for (let k = 0; k < N; k++) {
        const [a, b, d, e] = [at(k, i), at(k + 1, i), at(k + 1, i + 1), at(k, i + 1)];
        fb.tri(a, e, b, paint(k, i, 0));
        if (rings[i + 1] > 0) fb.tri(b, e, d, paint(k, i, 1));
      }
  });
  const m = new THREE.Mesh(fb.build(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
  m.name = 'Rock';
  m.castShadow = true;
  m.receiveShadow = true;
  group.add(m);
}

// --- Dot paintings ---------------------------------------------------------------------------

const EARTH = '#7e2a1a';
const DARK = '#241310';
const OCHRE = '#d9882f';
const GOLD = '#f0b64a';
const CREAM = '#f6e8cc';
const RUST = '#b4452a';
const TIMBER = '#5b3a28';

interface Painting {
  w: number;
  h: number;
  /** Space between dots (px). */
  step: number;
  seed: number;
  /** Rings, as shares of the width and height, with a radius as a share of the height. */
  rings: [number, number, number][];
}

/**
 * Paint a panel: rings of dots, joined by winding tracks, on a field of dots
 * whose colours run in bands round them. The two ends match, so it can repeat.
 */
function dotPainting({ w, h, step, seed, rings }: Painting): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d')!;
  const rng = createRng(seed);
  g.fillStyle = DARK;
  g.fillRect(0, 0, w, h);
  const dot = (x: number, y: number, r: number, colour: string) => {
    g.fillStyle = colour;
    for (const o of x < r ? [0, w] : x > w - r ? [0, -w] : [0]) {
      g.beginPath();
      g.arc(x + o, y, r, 0, Math.PI * 2);
      g.fill();
    }
  };
  const spots = rings.map(([x, y, r]) => ({ x: x * w, y: y * h, r: r * h }));
  // The tracks run from each ring to the next, and off the end back to the first.
  const track: P[] = [];
  spots.forEach((a, i) => {
    const last = i === spots.length - 1;
    const b = last ? { ...spots[0], x: spots[0].x + w } : spots[i + 1];
    for (let k = 0; k < 24; k++) {
      const t = k / 24;
      track.push([a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t + Math.sin(t * Math.PI * 2) * h * 0.1 * (i % 2 ? 1 : -1)]);
    }
  });
  track.push([track[0][0] + w, track[0][1]]);
  const trackDist = (x: number, y: number) => Math.min(distToLine(track, x, y), distToLine(track, x + w, y));
  const ringDist = (x: number, y: number) => Math.min(...spots.map((s) => Math.min(...[-w, 0, w].map((o) => Math.hypot(x + o - s.x, y - s.y))) - s.r));
  const half = step * 1.7;
  // The field.
  const bands = [RUST, EARTH, OCHRE, EARTH, RUST, GOLD, EARTH, CREAM];
  for (let j = 0, y = step / 2; y < h + step; y += step * 0.87, j++)
    for (let i = 0; i < Math.round(w / step); i++) {
      const x = ((i + (j % 2) / 2) * w) / Math.round(w / step);
      const [a, b] = [trackDist(x, y) - half, ringDist(x, y)];
      const d = Math.min(a, b);
      if (d < step * 0.6) continue;
      dot(x + (rng() - 0.5) * step * 0.16, y + (rng() - 0.5) * step * 0.16, step * (0.36 + rng() * 0.07), bands[Math.floor(d / (step * 2)) % bands.length]);
    }
  // The tracks: a cream line of dots on each side of a gold one.
  for (const [off, colour] of [[-1, CREAM], [0, GOLD], [1, CREAM]] as [number, string][]) {
    let left = 0;
    for (let i = 0; i + 1 < track.length; i++) {
      const [a, b] = [track[i], track[i + 1]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [nx, ny] = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
      for (; left < l; left += step * 0.92) {
        const [x, y] = [a[0] + ((b[0] - a[0]) * left) / l + nx * off * step, a[1] + ((b[1] - a[1]) * left) / l + ny * off * step];
        if (ringDist(x, y) > 0) dot(((x % w) + w) % w, y, step * 0.4, colour);
      }
      left -= l;
    }
  }
  // The rings, from the outside in.
  const inner = [CREAM, RUST, GOLD, DARK, CREAM, OCHRE];
  for (const s of spots)
    for (let k = 0, r = s.r; r > step * 0.5; r -= step, k++) {
      const n = Math.max(1, Math.round((Math.PI * 2 * r) / (step * 0.92)));
      for (let i = 0; i < n; i++) dot(s.x + Math.cos((i / n) * Math.PI * 2) * r, s.y + Math.sin((i / n) * Math.PI * 2) * r, step * 0.43, inner[k % inner.length] === DARK ? EARTH : inner[k % inner.length]);
    }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = 8;
  return map;
}

/** Quads with a picture on them: corners in turn from the bottom left, and the part of the picture they show. */
class Panels {
  private pos: number[] = [];
  private uv: number[] = [];
  quad(a: V3, b: V3, c: V3, d: V3, u0: number, u1: number, v0 = 0, v1 = 1) {
    this.pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    this.uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  }
  mesh(map: THREE.Texture, name: string): THREE.Mesh {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, roughness: 0.95, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.22 })); // the glow keeps the paint bright in the shade
    m.name = name;
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }
}

/** The pictures, painted once however many stands there are. */
interface Art {
  roof: THREE.Texture;
  wall: THREE.Texture;
}
const newArt = (): Art => ({
  roof: dotPainting({ w: 4096, h: 1024, step: 25, seed: 1313, rings: [[0.1, 0.52, 0.34], [0.29, 0.3, 0.19], [0.47, 0.6, 0.3], [0.67, 0.34, 0.22], [0.86, 0.66, 0.26]] }),
  wall: dotPainting({ w: 2048, h: 512, step: 18, seed: 4747, rings: [[0.13, 0.5, 0.36], [0.38, 0.42, 0.24], [0.62, 0.55, 0.36], [0.87, 0.46, 0.24]] }),
});

/**
 * A grandstand under a painted canopy. The roof sweeps up and forward in soft
 * waves like dunes, painted above and below; the parapet, the ends and the back
 * wall are painted too, and the seats make ochre diamonds.
 */
function paintedStand(group: THREE.Group, art: Art, s: Site, length: number, tiers: number, ground: Ground, crowd: CrowdSpot[], rng: () => number) {
  const pitch = 0.95;
  const rise = 0.55;
  const depth = tiers * pitch;
  const front = ground(0, length, 0, 1).hi + 2;
  const lo = ground(0, length, 0, depth + 3).lo - 0.6;
  const backV = depth + 1.2;
  const backY = front + tiers * rise;
  const seats = [EARTH, OCHRE, CREAM, RUST, GOLD, RUST];
  const block = length / Math.round(length / 2.4);
  for (let t = 0; t < tiers; t++) {
    const y = front + t * rise;
    for (let k = 0; k * block < length - 0.01; k++) {
      const c = seats[(Math.abs((k % 14) - 7) + Math.abs(t - Math.floor(tiers / 2))) % seats.length];
      s.box((k + 0.5) * block, (t + 0.5) * pitch, y - 0.5, block, pitch, 0.5, c);
    }
    for (let u = 0.6; u < length - 0.3; u += 0.62) {
      if (u % 14 < 1.2 || rng() < 0.42) continue;
      const [x, z] = s.at(u, t * pitch + 0.5);
      crowd.push({ x, y, z, yaw: s.yaw });
    }
  }
  s.box(length / 2, depth + 0.6, backY - 0.4, length, 1.2, 0.4, TIMBER);

  const roof = new Panels();
  const wall = new Panels();
  const p = (u: number, v: number, y: number) => s.p(u, v, y);
  const WALL = 18; // metres of wall one picture covers
  // Parapet along the front, the back wall, and the two ends.
  wall.quad(p(0, -0.12, lo), p(length, -0.12, lo), p(length, -0.12, front + 0.9), p(0, -0.12, front + 0.9), 0, length / WALL);
  wall.quad(p(length, backV, lo), p(0, backV, lo), p(0, backV, backY + 2.6), p(length, backV, backY + 2.6), 0, Math.round((length / WALL) * 1.5) / 2);
  for (const u of [-0.05, length + 0.05]) {
    const share = backV / WALL;
    const k = (y: number) => (y - lo) / (backY + 2.6 - lo);
    // Two pieces: under the deck, and the rising side of the seats.
    wall.quad(p(u, 0, lo), p(u, backV, lo), p(u, backV, front), p(u, 0, front), 0, share, 0, k(front));
    wall.quad(p(u, 0, front), p(u, backV, front), p(u, backV, backY + 0.9), p(u, 0, front + 0.9), 0, share, k(front), k(backY));
  }
  s.box(length / 2, -0.12, front + 0.86, length + 0.2, 0.34, 0.16, TIMBER);
  // The canopy.
  const n = Math.round(length / 3);
  const m = 7;
  const edge = (i: number, j: number): V3 => {
    const u = -1.5 + ((length + 3) * i) / n;
    const t = j / m; // 0 at the back, 1 at the front edge
    const wave = Math.sin((u / length) * Math.PI * 4 + 0.6);
    return p(u, backV + 1.4 - t * (backV + 0.6 + 0.9 * wave), backY + 2.7 + Math.sin(t * 1.9) * 3 + t * (0.5 + 0.9 * wave));
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) roof.quad(edge(i, j), edge(i + 1, j), edge(i + 1, j + 1), edge(i, j + 1), i / n, (i + 1) / n, j / m, (j + 1) / m);
  // Timber: a rim round the canopy, posts at the back and through the seats.
  const beam = (a: V3, b: V3, t: number) => s.fb.wall(a[0], a[2], a[1] - t / 2, b[0], b[2], b[1] - t / 2, t, t, TIMBER, TIMBER, 0);
  for (let i = 0; i < n; i++) for (const j of [0, m]) beam(edge(i, j), edge(i + 1, j), 0.32);
  for (const i of [0, n]) for (let j = 0; j < m; j++) beam(edge(i, j), edge(i, j + 1), 0.32);
  const posts = Math.max(2, Math.round(length / 12));
  for (let k = 0; k <= posts; k++) {
    const i = Math.round((k * n) / posts);
    const u = Math.max(0.2, Math.min(length - 0.2, -1.5 + ((length + 3) * i) / n));
    s.box(u, backV + 0.3, lo, 0.4, 0.4, edge(i, 1)[1] - lo - 0.1, TIMBER);
    const mid = edge(i, 4);
    s.box(u, backV + 1.4 - (4 / m) * (backV + 0.6), front, 0.26, 0.26, mid[1] - front - 0.1, TIMBER);
  }
  group.add(roof.mesh(art.roof, 'PaintedCanopy'), wall.mesh(art.wall, 'Grandstands_Painted'));
}

// --- Flags ---------------------------------------------------------------------------------------

/** The Aboriginal flag and the Australian flag side by side in one picture. */
function flagCloth(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 192;
  const g = canvas.getContext('2d')!;
  // Black over red with a yellow sun.
  g.fillStyle = '#121212';
  g.fillRect(0, 0, 384, 96);
  g.fillStyle = '#c8102e';
  g.fillRect(0, 96, 384, 96);
  g.fillStyle = '#ffcd00';
  g.beginPath();
  g.arc(192, 96, 55, 0, Math.PI * 2);
  g.fill();
  // Blue, with the Union Flag, the seven-pointed star below it and the Southern Cross.
  g.save();
  g.translate(384, 0);
  g.fillStyle = '#012169';
  g.fillRect(0, 0, 384, 192);
  g.save();
  g.beginPath();
  g.rect(0, 0, 192, 96);
  g.clip();
  const line = (a: P, b: P, w: number, c: string) => {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(...a);
    g.lineTo(...b);
    g.stroke();
  };
  for (const [w, c] of [[19, '#fff'], [7, '#e4002b']] as [number, string][]) {
    line([0, 0], [192, 96], w, c);
    line([0, 96], [192, 0], w, c);
  }
  for (const [w, c] of [[32, '#fff'], [19, '#e4002b']] as [number, string][]) {
    line([96, 0], [96, 96], w, c);
    line([0, 48], [192, 48], w, c);
  }
  g.restore();
  const star = (x: number, y: number, r: number, n: number) => {
    g.fillStyle = '#fff';
    g.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
      const q = i % 2 ? r * 0.45 : r;
      g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    g.fill();
  };
  star(96, 144, 29, 7);
  for (const [x, y, r, n] of [[288, 160, 14, 7], [240, 85, 14, 7], [288, 32, 14, 7], [331, 71, 14, 7], [307, 104, 8, 5]]) star(x, y, r, n);
  g.restore();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** Tall flagpoles about 11 m apart, the two flags in turn. */
function flags(group: THREE.Group, s: Site, length: number, ctx: LandmarkContext) {
  const cloth = new Panels();
  const n = Math.max(1, Math.round(length / 11));
  for (let k = 0; k <= n; k++) {
    const u = (length * k) / n;
    const y = ctx.groundAt(...s.at(u, 0));
    s.box(u, 0, y - 0.5, 0.16, 0.16, 11.5, '#e8eaeb');
    const [W, H] = [4.4, k % 2 ? 2.2 : 2.9];
    const at = (a: number, h: number) => s.p(u + 0.1 + a * W, Math.sin(a * 4 + k) * 0.35 * a, y + 10.8 - H + h * H - a * 0.25);
    for (let i = 0; i < 4; i++) cloth.quad(at(i / 4, 0), at((i + 1) / 4, 0), at((i + 1) / 4, 1), at(i / 4, 1), (k % 2) / 2 + i / 8, (k % 2) / 2 + (i + 1) / 8);
  }
  group.add(cloth.mesh(flagCloth(), 'Flags'));
}

// --- Roadhouse, windmill, road train --------------------------------------------------------------

function roadhouse(s: Site, length: number, depth: number, ground: Ground) {
  const g = ground(0, length);
  const y = g.hi;
  const mid = length / 2;
  // Cream weatherboard under a rusty tin roof, with a deep verandah in front.
  s.box(mid, depth / 2, g.lo - 0.5, length, depth, y - g.lo + 4, '#e7d6b4');
  s.box(mid, -0.06, y, length, 0.1, 1, '#2f7f86');
  for (let u = 2; u < length - 1; u += 3) s.box(u, -0.08, y + 1.3, 1.7, 0.14, 1.4, '#3a4a52');
  s.box(mid + 1.5, -0.12, y, 1.3, 0.16, 2.4, '#5b3a28');
  s.hipRoof(-0.6, length + 0.6, -0.6, depth + 0.6, y + 3.5, 1.9, length * 0.6, '#a4482c');
  const eave = (u: number, v: number, h: number) => s.p(u, v, y + h);
  s.fb.quad(eave(-0.6, -2.4, 2.8), eave(length + 0.6, -2.4, 2.8), eave(length + 0.6, 0, 3.5), eave(-0.6, 0, 3.5), '#b8593a');
  for (let u = 0; u <= length + 0.01; u += length / 4) s.box(u, -2.2, g.lo - 0.3, 0.16, 0.16, y - g.lo + 3.1, CREAM);
  // Two old fuel pumps.
  for (const u of [mid - 2.6, mid - 1]) {
    s.box(u, -1.4, g.lo - 0.2, 0.7, 0.5, 1.9, '#c8262c', '#f6f1e4');
    s.box(u, -1.67, y + 1, 0.45, 0.06, 0.4, '#f6f1e4');
  }
}

/** The roadhouse's tall sign, readable from both sides. */
function roadhouseSign(group: THREE.Group, s: Site, y: number) {
  s.box(0, 0, y - 0.5, 0.35, 0.35, 10.5, TIMBER);
  s.box(5.4, 0, y - 0.5, 0.35, 0.35, 10.5, TIMBER);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#c8391f';
  g.fillRect(0, 0, 512, 256);
  g.strokeStyle = CREAM;
  g.lineWidth = 10;
  g.strokeRect(12, 12, 488, 232);
  g.fillStyle = CREAM;
  g.textAlign = 'center';
  g.font = 'bold 74px Arial, sans-serif';
  g.fillText('ROADHOUSE', 256, 112, 450);
  g.font = 'bold 50px Arial, sans-serif';
  g.fillStyle = GOLD;
  g.fillText('FUEL · PIES · ICE', 256, 192, 440);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const board = new Panels();
  const [u0, u1, y0, y1] = [-0.5, 5.9, y + 6.6, y + 9.8];
  board.quad(s.p(u0, -0.25, y0), s.p(u1, -0.25, y0), s.p(u1, -0.25, y1), s.p(u0, -0.25, y1), 1, 0);
  board.quad(s.p(u1, 0.25, y0), s.p(u0, 0.25, y0), s.p(u0, 0.25, y1), s.p(u1, 0.25, y1), 1, 0);
  group.add(board.mesh(map, 'RoadhouseSign'));
}

/** A farm windmill `h` m tall with its water tank. */
function windmill(s: Site, h: number, ctx: LandmarkContext) {
  const y = ctx.groundAt(...s.at(0, 0));
  const steel = '#a7adb0';
  const foot = 1.6;
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) s.beam(a * foot, b * foot, y - 0.5, a * 0.15, b * 0.15, y + h, 0.14, steel);
  for (let k = 1; k < 5; k++) {
    const [r, hh] = [foot * (1 - k / 5.4), y + (h * k) / 5];
    for (const [a, b] of [[-1, 0], [1, 0]]) s.box(a * r, b, hh, 0.09, r * 2, 0.09, steel);
    for (const b of [-1, 1]) s.box(0, b * r, hh, r * 2, 0.09, 0.09, steel);
  }
  // The fan faces along -v, its tail behind it.
  const R = h * 0.17;
  for (let k = 0; k < 14; k++) {
    const [a0, a1] = [(k / 14) * Math.PI * 2, ((k + 0.62) / 14) * Math.PI * 2];
    const q = (a: number, r: number, v: number) => s.p(Math.cos(a) * r, -0.7 + v, y + h + Math.sin(a) * r);
    s.fb.quad(q(a0, R * 0.3, 0), q(a0, R, 0), q(a1, R, 0.18), q(a1, R * 0.3, 0.18), k % 2 ? '#c9ced1' : '#b7bdc0');
  }
  s.beam(0, -0.7, y + h, 0, R * 1.1, y + h, 0.1, steel);
  s.fb.quad(s.p(0, R * 0.7, y + h - 0.6), s.p(0, R * 1.5, y + h - 0.9), s.p(0, R * 1.5, y + h + 0.9), s.p(0, R * 0.7, y + h + 0.6), '#c8391f');
  const tank = (k: number, up: number) => s.p(5 + Math.cos((k / 12) * Math.PI * 2) * 2.4, Math.sin((k / 12) * Math.PI * 2) * 2.4, y + up);
  for (let k = 0; k < 12; k++) {
    s.fb.quad(tank(k + 1, -0.5), tank(k, -0.5), tank(k, 2.2), tank(k + 1, 2.2), k % 2 ? '#9aa3a6' : '#8b9598');
    s.fb.tri(tank(k + 1, 2.2), tank(k, 2.2), s.p(5, 0, y + 2.5), '#a5563a');
  }
}

/** A road train: one prime mover and as many long trailers as fit, heading along the front. */
function roadTrain(s: Site, length: number, ctx: LandmarkContext) {
  const y = ctx.groundAt(...s.at(length / 2, 0)) + 0.05;
  const wheels = (u: number, n: number) => {
    for (let k = 0; k < n; k++) for (const v of [-1.05, 1.05]) s.box(u + k * 1.25, v, y, 1, 0.45, 1, '#1b1b1c');
  };
  const cab = length - 3.4;
  s.box(cab, 0, y + 0.6, 2.6, 2.5, 2.9, '#c8391f', '#a92f19');
  s.box(cab + 2.2, 0, y + 0.6, 2, 2.1, 1.5, '#c8391f');
  s.box(cab + 1.33, 0, y + 2.1, 0.08, 2.1, 1, '#2f3d47');
  s.box(cab + 3.4, 0, y + 0.4, 0.2, 2.5, 1.6, '#c9ced1'); // the roo bar
  for (const v of [-1.35, 1.35]) s.box(cab - 1.2, v, y + 0.6, 0.22, 0.22, 3.9, '#d5d9db');
  wheels(cab + 2.1, 1);
  wheels(cab - 2.4, 2);
  for (let u = cab - 1.9, k = 0; u - 12.5 >= 0; u -= 13.6, k++) {
    s.box(u - 6.25, 0, y + 1.05, 12.5, 2.5, 3.1, [CREAM, '#d9882f', '#7e2a1a'][k % 3], '#e9e4d6');
    s.box(u - 6.25, 0, y + 0.8, 12.5, 2.2, 0.3, '#33302e');
    wheels(u - 11.4, 3);
    if (k) wheels(u - 2.6, 2);
  }
}

// --- Ghost gums and kangaroos -----------------------------------------------------------------------

function instanced(group: THREE.Group, fb: FlatBuilder, points: P[], size: (i: number) => number, ctx: LandmarkContext, name: string, seed: number) {
  const inst = new THREE.InstancedMesh(fb.build(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, side: THREE.DoubleSide }), points.length);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  points.forEach(([x, z], i) => {
    const k = size(i);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), hash2(i, seed) * 6.3);
    m4.compose(new THREE.Vector3(x, ctx.groundAt(x, z), z), q, new THREE.Vector3(k, k, k));
    inst.setMatrixAt(i, m4);
  });
  inst.name = name;
  inst.castShadow = true;
  group.add(inst);
}

/** Ghost gums about `height` m tall: smooth white trunks that fork low, with thin grey-green crowns. */
function ghostGums(group: THREE.Group, points: P[], height: number, ctx: LandmarkContext) {
  const fb = new FlatBuilder();
  const limb = (a: V3, b: V3, r0: number, r1: number) => {
    const ring = (p: V3, r: number, k: number): V3 => [p[0] + Math.cos((k / 5) * Math.PI * 2) * r, p[1], p[2] + Math.sin((k / 5) * Math.PI * 2) * r];
    for (let k = 0; k < 5; k++) fb.quad(ring(a, r0, k + 1), ring(a, r0, k), ring(b, r1, k), ring(b, r1, k + 1), k % 2 ? '#f1ece0' : '#dcd3c3');
  };
  const fork: V3 = [0.03, 0.3, 0.01];
  limb([0, -0.05, 0], fork, 0.045, 0.034);
  const tips: V3[] = [[-0.2, 0.68, 0.06], [0.2, 0.74, -0.08], [0.05, 0.86, 0.16], [0.02, 0.62, -0.24]];
  tips.forEach((t, i) => {
    limb(fork, t, 0.026, 0.01);
    const w = 0.17 + hash2(i, 61) * 0.05;
    const rim = (k: number): V3 => [t[0] + Math.cos((k / 6) * Math.PI * 2) * w, t[1] + (k % 2 ? 0.02 : -0.02), t[2] + Math.sin((k / 6) * Math.PI * 2) * w];
    for (let k = 0; k < 6; k++) {
      fb.tri(rim(k + 1), rim(k), [t[0], t[1] + 0.13, t[2]], k % 2 ? '#8b9c63' : '#7b8e58');
      fb.tri(rim(k), rim(k + 1), [t[0], t[1] - 0.06, t[2]], '#64774a');
    }
  });
  instanced(group, fb, points, (i) => height * (0.75 + hash2(i, 62) * 0.5), ctx, 'GhostGums', 63);
}

/** Red kangaroos sitting up, about 1.6 m tall. */
function kangaroos(group: THREE.Group, points: P[], ctx: LandmarkContext) {
  const fb = new FlatBuilder();
  const [fur, belly] = ['#a3603a', '#d8b48c'];
  const taper = (a: V3, b: V3, r0: number, r1: number, colour: string) => {
    const ring = (p: V3, r: number, k: number): V3 => [p[0] + Math.cos((k / 5) * Math.PI * 2) * r, p[1], p[2] + Math.sin((k / 5) * Math.PI * 2) * r];
    for (let k = 0; k < 5; k++) fb.quad(ring(a, r0, k + 1), ring(a, r0, k), ring(b, r1, k), ring(b, r1, k + 1), k === 1 ? belly : colour);
    for (let k = 0; k < 5; k++) fb.tri(ring(b, r1, k + 1), ring(b, r1, k), b, colour);
  };
  taper([0, 0.25, -0.05], [0, 0.72, 0], 0.27, 0.22, fur);
  taper([0, 0.72, 0], [0, 1.2, 0.1], 0.22, 0.11, fur);
  fb.box(0, 1.2, 0.2, 0, 0.17, 0.2, 0.36, fur);
  for (const x of [-0.06, 0.06]) fb.box(x, 1.38, 0.08, 0, 0.05, 0.24, 0.05, fur);
  for (const x of [-0.19, 0.19]) {
    fb.box(x, 0.12, -0.02, 0, 0.13, 0.42, 0.36, fur);
    fb.box(x, 0, 0.14, 0, 0.1, 0.09, 0.6, '#7b4529');
    fb.box(x * 0.7, 0.72, 0.22, 0, 0.06, 0.28, 0.06, '#7b4529');
  }
  fb.quad([-0.1, 0.32, -0.2], [0.1, 0.32, -0.2], [0.03, 0.05, -1.2], [-0.03, 0.05, -1.2], fur);
  instanced(group, fb, points, (i) => 1 + hash2(i, 71) * 0.35, ctx, 'Kangaroos', 72);
}

/** Every outback landmark by style; false if this one isn't from here. */
export function outbackLandmarks(group: THREE.Group, ctx: LandmarkContext, crowd: CrowdSpot[]) {
  let art: Art | null = null;
  return (l: { style: string; length: number; tiers?: number; points?: P[] }, s: Site, depth: number, ground: Ground, rng: () => number): boolean => {
    if (l.style === 'painted-stand') paintedStand(group, (art ??= newArt()), s, l.length, l.tiers ?? 12, ground, crowd, rng);
    else if (l.style === 'australia-flags') flags(group, s, l.length, ctx);
    else if (l.style === 'roadhouse') roadhouse(s, l.length, depth, ground);
    else if (l.style === 'roadhouse-sign') roadhouseSign(group, s, ctx.groundAt(...s.at(2.7, 0)));
    else if (l.style === 'windmill') windmill(s, l.length, ctx);
    else if (l.style === 'road-train') roadTrain(s, l.length, ctx);
    else if (l.style === 'ghost-gums') ghostGums(group, l.points ?? [], l.length, ctx);
    else if (l.style === 'kangaroos') kangaroos(group, l.points ?? [], ctx);
    else return false;
    return true;
  };
}
