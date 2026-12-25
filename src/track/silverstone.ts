/**
 * Silverstone's own pieces (track 19): the Wing (the Formula 1 pits, a long
 * white building under a run of slanting roof blades), Union Flags, the Stowe
 * circuit's garages, the concrete round turn 1 and the grass banks in the infield. Render only. The
 * landmarks are called from landmarks.ts, in the same frame: `u` runs along the
 * front, `v` back from it.
 */
import * as THREE from 'three';
import type { LandmarkContext, Site } from './landmarks';

type P = [number, number];
type V3 = [number, number, number];
type Ground = (u0: number, u1: number, v0?: number, v1?: number) => { lo: number; hi: number };

const WHITE = '#eef0f1';
const SILVER = '#c5cace';
const GLASS = '#2f4352';
const BLUE = '#1f3f7a';
const RED = '#c8202f';

function canvasTexture(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [w, h];
  paint(canvas.getContext('2d')!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// --- The Wing ------------------------------------------------------------------------------

/** The roof's blades along the building: where each starts and ends (shares of the length), and its height at either end. */
const BLADES: [number, number, number, number][] = [
  [0, 0.2, 19, 15.5],
  [0.2, 0.42, 16.5, 21],
  [0.42, 0.6, 25, 20],
  [0.6, 0.8, 17, 21.5],
  [0.8, 1, 19.5, 15],
];

function wing(group: THREE.Group, s: Site, length: number, depth: number, ground: Ground) {
  const g = ground(0, length);
  const y = g.hi;
  const mid = length / 2;
  const F1 = 5.4;
  const F2 = 10;
  // Ground floor: garages right through to the pit lane, behind white piers.
  s.box(mid, depth / 2, g.lo - 0.8, length, depth, y - g.lo + 0.8 + F1, SILVER);
  for (const v of [-0.12, depth + 0.12]) for (let u = 4.5; u < length - 3; u += 7) s.box(u, v, y + 0.1, 5.6, 0.3, 4, '#23272c');
  // Two floors of glass between white decks that stand out like shelves.
  s.box(mid, depth / 2, y + F1, length - 3, depth - 3, F2 - F1 + 4.5, GLASS);
  for (const [h, out] of [[F1 - 0.5, 1.6], [F2 - 0.4, 0.9]]) s.box(mid, depth / 2, y + h, length + 1, depth + out * 2, 0.8, WHITE, '#f6f7f7');
  for (const v of [1.4, depth - 1.4]) for (let u = 6; u < length - 4; u += 9) s.box(u, v, y + F1, 0.35, 0.3, F2 - F1 + 4.4, SILVER);
  // The blades: thin wedges leaning along the building and out over both sides, glazed underneath.
  BLADES.forEach(([a, b, ha, hb], k) => {
    const [u0, u1] = [a * length - (k ? 3 : 5), b * length + (k === BLADES.length - 1 ? 5 : 3)];
    const [v0, v1] = [-4.5, depth + 4.5];
    const thick = 1.5;
    const at = (u: number, v: number, h: number): V3 => s.p(u, v, y + h);
    const [A, B, C, D] = [at(u0, v0 + 1, ha), at(u1, v0, hb), at(u1, v1, hb), at(u0, v1 - 1, ha)];
    const up = (p: V3): V3 => [p[0], p[1] + thick, p[2]];
    s.fb.quad(A, B, C, D, '#aab0b5');
    s.fb.quad(up(D), up(C), up(B), up(A), k % 2 ? '#f4f5f5' : '#e6e9ea');
    // The edges, both ways round, so they show whichever way the front faces.
    for (const [p, q] of [[A, B], [B, C], [C, D], [D, A]] as [V3, V3][]) {
      s.fb.quad(p, q, up(q), up(p), WHITE);
      s.fb.quad(q, p, up(p), up(q), WHITE);
    }
    const [w0, w1] = [a * length + 1.5, b * length - 1.5];
    const under = (u: number) => ha + ((hb - ha) * (u - u0)) / (u1 - u0);
    for (const v of [1.4, depth - 1.4]) {
      const q: [V3, V3, V3, V3] = [at(w0, v, F2), at(w1, v, F2), at(w1, v, under(w1)), at(w0, v, under(w0))];
      s.fb.quad(...q, GLASS);
      s.fb.quad(q[1], q[0], q[3], q[2], GLASS);
    }
    for (const u of [w0, w1]) {
      const q: [V3, V3, V3, V3] = [at(u, 1.4, F2), at(u, depth - 1.4, F2), at(u, depth - 1.4, under(u)), at(u, 1.4, under(u))];
      s.fb.quad(...q, SILVER);
      s.fb.quad(q[1], q[0], q[3], q[2], SILVER);
    }
  });
  // The name along the paddock side.
  const [w, h] = [44, 4];
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({
      roughness: 0.8,
      map: canvasTexture(1408, 128, (c) => {
        c.fillStyle = BLUE;
        c.fillRect(0, 0, 1408, 128);
        c.fillStyle = '#ffffff';
        c.font = '800 96px "Barlow Condensed", "Arial Narrow", Arial, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('S I L V E R S T O N E', 704, 68);
      }),
    }),
  );
  sign.position.set(...s.p(length * 0.51, 0.9, y + 12.6));
  // A plane looks along +z: turn it to look out over the front, along -v.
  sign.rotation.y = Math.atan2(s.f.dirZ, -s.f.dirX);
  sign.name = 'WingSign';
  group.add(sign);
}

// --- Union Flags -----------------------------------------------------------------------------

/** The Union Flag, to its official proportions: a 60 x 30 field with the red diagonals set off centre. */
function unionFlag(): THREE.CanvasTexture {
  return canvasTexture(240, 120, (g) => {
    g.scale(4, 4);
    g.fillStyle = '#012169';
    g.fillRect(0, 0, 60, 30);
    const line = (x0: number, y0: number, x1: number, y1: number, w: number, c: string) => {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.stroke();
    };
    line(0, 0, 60, 30, 6, '#ffffff');
    line(60, 0, 0, 30, 6, '#ffffff');
    g.save();
    g.beginPath();
    for (const t of [[[30, 15], [60, 15], [60, 30]], [[30, 15], [30, 30], [0, 30]], [[30, 15], [0, 15], [0, 0]], [[30, 15], [30, 0], [60, 0]]]) {
      t.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
    }
    g.clip();
    line(0, 0, 60, 30, 4, RED);
    line(60, 0, 0, 30, 4, RED);
    g.restore();
    for (const [w, c] of [[10, '#ffffff'], [6, RED]] as [number, string][]) {
      line(30, 0, 30, 30, w, c);
      line(0, 15, 60, 15, w, c);
    }
  });
}

/** Union Flags flying from white poles `height` m tall. */
function unionFlags(group: THREE.Group, s: Site, points: P[], height: number, ctx: LandmarkContext) {
  const [w, h] = [height * 0.44, height * 0.22];
  const cloth = new THREE.PlaneGeometry(w, h, 12, 2);
  const pos = cloth.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const f = pos.getX(i) / w + 0.5;
    const down = 0.5 - pos.getY(i) / h;
    pos.setXYZ(i, f * w * 0.96, -down * h - f * f * h * 0.12, Math.sin(f * 7 - down * 0.7) * height * 0.028 * f);
  }
  cloth.computeVertexNormals();
  const flags = new THREE.InstancedMesh(cloth, new THREE.MeshStandardMaterial({ map: unionFlag(), side: THREE.DoubleSide, roughness: 0.9 }), points.length);
  points.forEach(([x, z], i) => {
    const y = ctx.groundAt(x, z);
    s.fb.box(x, y - 0.5, z, 0, 0.18, height + 0.8, 0.18, WHITE);
    flags.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x + 0.1, y + height, z));
  });
  flags.name = 'UnionFlags';
  flags.castShadow = true;
  flags.computeBoundingSphere();
  group.add(flags);
}

// --- Round the Stowe circuit --------------------------------------------------------------------

/** The Stowe circuit's garages: a long low shed, grey over blue doors, with a glazed end. */
function stoweGarages(s: Site, length: number, depth: number, ground: Ground) {
  const g = ground(0, length);
  s.box(length / 2, depth / 2, g.lo - 0.5, length, depth, g.hi - g.lo + 5.2, '#d3d7d9');
  for (let u = 4; u < length - 12; u += 6.2) s.box(u + 0.6, -0.1, g.hi, 5, 0.3, 3.7, BLUE);
  s.box(length - 5, -0.1, g.hi + 0.7, 8, 0.3, 3, GLASS);
  s.box(length / 2, depth / 2 - 0.8, g.hi + 4.7, length + 1.4, depth + 3, 0.6, '#5d666d', '#7a838a');
  s.box(length / 2, -2.35, g.hi + 4.75, length + 1.4, 0.12, 0.5, RED);
}

/** A grassed earth bank along `points`: `height` m tall, sloping down on both sides and at its ends. */
function earthBank(s: Site, points: P[], height: number, ctx: LandmarkContext) {
  const line = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  const n = Math.max(4, Math.round(line.getLength() / 3.5));
  const half = height * 3;
  /** Across the bank: how far out, and how high. */
  const section: [number, number][] = [[-1, -0.15], [-0.45, 0.8], [-0.12, 1], [0.2, 0.97], [0.55, 0.7], [1, -0.15]];
  const greens = ['#689447', '#6f9b4c', '#74a04c', '#6e9a4a', '#66923f'];
  const rows = Array.from({ length: n + 1 }, (_, i) => {
    const f = i / n;
    const [p, t] = [line.getPointAt(f), line.getTangentAt(f)];
    const end = Math.sin(Math.min(1, f * n / 2.5, ((1 - f) * n) / 2.5) * (Math.PI / 2));
    return section.map(([o, h]): V3 => {
      const [x, z] = [p.x - t.z * o * half * (0.35 + 0.65 * end), p.z + t.x * o * half * (0.35 + 0.65 * end)];
      return [x, ctx.groundAt(x, z) + (h > 0 ? h * end * height : h), z];
    });
  });
  for (let i = 0; i < n; i++) for (let k = 0; k + 1 < section.length; k++) s.fb.quad(rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k], greens[(k + (i % 3 === 0 ? 1 : 0)) % greens.length]);
}

/** Flat grey concrete with the outline `points` (in order round it). For level ground. */
function pavedArea(s: Site, points: P[], ctx: LandmarkContext) {
  const outline = points.map(([x, z]) => new THREE.Vector2(x, z));
  const at = (i: number): V3 => [points[i][0], ctx.groundAt(...points[i]) + 0.035, points[i][1]];
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(outline, [])) {
    // Counter-clockwise seen from above.
    const cross = (points[b][0] - points[a][0]) * (points[c][1] - points[a][1]) - (points[b][1] - points[a][1]) * (points[c][0] - points[a][0]);
    s.fb.tri(at(a), at(cross > 0 ? c : b), at(cross > 0 ? b : c), '#8b8c8b');
  }
}

/** Build one landmark if it is one of this track's; false if it isn't. */
export function silverstoneLandmarks(group: THREE.Group, ctx: LandmarkContext) {
  return (l: { style: string; length: number; points?: P[] }, s: Site, depth: number, ground: Ground): boolean => {
    if (l.style === 'the-wing') wing(group, s, l.length, depth, ground);
    else if (l.style === 'union-flags') unionFlags(group, s, l.points ?? [], l.length, ctx);
    else if (l.style === 'stowe-garages') stoweGarages(s, l.length, depth, ground);
    else if (l.style === 'earth-bank') earthBank(s, l.points ?? [], l.length, ctx);
    else if (l.style === 'paved-area') pavedArea(s, l.points ?? [], ctx);
    else if (l.style !== 'clearing') return false; // a clearing only keeps the trees away
    return true;
  };
}
