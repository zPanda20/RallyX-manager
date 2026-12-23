import { mix, PartBuilder, type CarNode, type P } from '../lib/carBuilder';

/**
 * The modern retro Lancia Delta: a wide two-door with a thick raked C-pillar,
 * four ring headlights, a full-width brake bar behind slats, three tailpipes in
 * the middle and covered wheels. Wheels and size match rally-car-01.
 */

const WHEEL_Y = 0.34;
const WHEEL_X = 0.79;
const FRONT_Z = 1.32;
const REAR_Z = -1.23;
const SILL = 0.2;

/** Straight lines between [z, value] points, given from front to rear. */
const along = (pts: [number, number][]) => (z: number) => {
  if (z >= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [z0, a] = pts[i - 1];
    const [z1, b] = pts[i];
    if (z >= z1) return a + ((b - a) * (z0 - z)) / (z0 - z1);
  }
  return pts[pts.length - 1][1];
};

/** One upright line of the body side, bottom to top, then in to the bonnet or window line. */
type Column = [P, P, P, P, P];

export function lanciaDelta(): CarNode {
  const b = new PartBuilder(true);
  const out = (z: number) => ({ from: [0, 0.5, z] as P });

  // ---- Lower body ---------------------------------------------------------
  const shoulderY = along([[1.95, 0.71], [1.32, 0.88], [0.72, 0.895], [0, 0.925], [-0.66, 0.955], [-1.23, 1.0], [-1.75, 0.985]]);
  const shoulderX = along([[1.8, 0.8], [1.32, 0.875], [0.72, 0.8], [0, 0.785], [-0.66, 0.8], [-1.23, 0.905], [-1.78, 0.85]]);
  const creaseY = along([[1.9, 0.52], [1.0, 0.64], [0.72, 0.69], [-0.66, 0.7], [-1.8, 0.66]]);
  const creaseX = along([[1.8, 0.86], [1.32, 0.93], [0.72, 0.845], [-0.66, 0.845], [-1.23, 0.945], [-1.78, 0.875]]);
  const innerX = along([[1.9, 0.52], [1.32, 0.64], [0.72, 0.72], [-0.66, 0.725], [-1.23, 0.72], [-1.75, 0.66]]);
  const innerY = along([[1.95, 0.72], [1.32, 0.812], [0.86, 0.878], [0.72, 0.9], [0, 0.93], [-0.66, 0.96], [-1.75, 0.985]]);

  const column = (z: number, low: P, lip: P): Column => [low, lip, [creaseX(z), creaseY(z), z], [shoulderX(z), shoulderY(z), z], [innerX(z), innerY(z), z]];

  /** The columns round a wheel arch, front to rear. */
  const arch = (cz: number, r: number, xLip: number): Column[] => {
    const start = Math.asin((SILL - WHEEL_Y) / r);
    const n = 8;
    return Array.from({ length: n + 1 }, (_, k) => {
      const a = start + ((Math.PI - 2 * start) * k) / n;
      const up = Math.max(0, Math.sin(a));
      const x = xLip - 0.05 * (1 - up);
      const zAt = cz + (r + 0.055) * Math.cos(a);
      const yAt = Math.max(SILL, WHEEL_Y + (r + 0.055) * Math.sin(a));
      const c = column(zAt, [x - 0.012, WHEEL_Y + r * Math.sin(a), cz + r * Math.cos(a)], [x, yAt, zAt]);
      c[2] = [Math.max(c[2][0], x - 0.02 - 0.03 * (1 - up)), Math.max(c[2][1], yAt + 0.03), zAt];
      return c;
    });
  };
  const frontArch = arch(FRONT_Z, 0.4, 0.94);
  const rearArch = arch(REAR_Z, 0.41, 0.955);

  // The nose, from the middle of the car outwards.
  const nose: Column[] = [
    [0, 2.05, 2.015], [0.34, 2.04, 2.0], [0.7, 1.985, 1.945],
  ].map(([x, z, zTop]): Column => [[x, 0.17, z], [x, 0.26, z + 0.005], [x, 0.5, z], [x, 0.7 - 0.01 * x, zTop], [x, 0.7, zTop]]);
  const noseCorner: Column = [[0.85, 0.17, 1.83], [0.87, 0.26, 1.835], [0.865, 0.52, 1.83], [0.81, 0.725, 1.8], [innerX(1.75), innerY(1.75), 1.75]];

  const doors: Column[] = [0.72, 0, -0.66].map((z) => column(z, [0.815, SILL, z], [0.835, 0.29, z]));

  // The tail, from the outside to the middle.
  const tailCorner: Column = [[0.86, 0.32, -1.84], [0.885, 0.4, -1.84], [0.88, 0.65, -1.85], [0.83, 0.985, -1.83], [0.64, 0.985, -1.78]];
  const tail: Column[] = [
    [0.71, -2.0, -1.955], [0.34, -2.045, -2.0], [0, -2.05, -2.005],
  ].map(([x, z, zTop]): Column => [[x, 0.32, z + 0.03], [x, 0.4, z], [x, 0.62, z], [x, 0.985, zTop], [x, 0.985, zTop]]);

  const side = [nose[2], noseCorner, ...frontArch, ...doors, ...rearArch, tailCorner, tail[0]];
  for (let i = 1; i < side.length; i++) {
    const [p, q] = [side[i - 1], side[i]];
    const z = (p[3][2] + q[3][2]) / 2;
    for (let r = 0; r < 3; r++) b.face('Paint', [p[r], q[r], q[r + 1], p[r + 1]], out(z * 0.9));
  }

  // ---- Bonnet, shoulders and boot -------------------------------------------
  const up = { dir: [0, 1, 0] as P };
  const bonnetMid = (z: number): P => [0, innerY(z) + 0.012, z];
  /** Cowl: the bonnet ends in a curve under the windscreen. */
  const cowl: P = [0, 0.905, 0.84];
  const bonnet = [noseCorner, ...frontArch, doors[0]];
  let prev: [P, P, P] = [nose[2][3], nose[1][3], nose[0][3]];
  for (const c of bonnet) {
    const last = c === doors[0];
    const now: [P, P, P] = [c[3], c[4], last ? cowl : bonnetMid(Math.max(c[4][2], 0.9))];
    b.face('Paint', [prev[0], now[0], now[1], prev[1]], up);
    b.face('Stripe', [prev[1], now[1], now[2], prev[2]], up);
    prev = now;
  }
  const shelf = [...doors, ...rearArch, tailCorner];
  for (let i = 1; i < shelf.length; i++) b.face('Paint', [shelf[i - 1][3], shelf[i][3], shelf[i][4], shelf[i - 1][4]], up);
  const deckFront: [P, P] = [rearArch[8][4], [0, 0.985, rearArch[8][4][2]]];
  b.face('Paint', [deckFront[0], tailCorner[4], [0, 0.985, -1.78], deckFront[1]], up);
  b.face('Paint', [tailCorner[3], tail[0][3], tail[1][3], tailCorner[4]], up);
  b.face('Paint', [tailCorner[4], tail[1][3], tail[2][3], [0, 0.985, -1.78]], up);

  // ---- Face: four ring lights and the grille ----------------------------------
  const ahead: P = [0, 0, 1];
  const [n0, n1, n2] = nose;
  // Two sunken halves: the rib left between them is the Lancia grille bar.
  b.recess('Paint', 'Accent', 'Dark', [n0[2], n1[2], n1[3], n0[3]], [0.06, 0.0, 0.1, 0.05], [0, 0, -0.05], ahead);
  const lamps = b.recess('Paint', 'Trim', 'Dark', [n1[2], n2[2], n2[3], n1[3]], [0.02, 0.06, 0.06, 0.04], [0, 0, -0.05], ahead);
  for (const t of [0.26, 0.74]) {
    const c = mix(mix(lamps[0], lamps[1], t), mix(lamps[3], lamps[2], t), 0.5);
    const at: P = [c[0], c[1], c[2] + 0.055];
    b.ring('Headlight', at, [1, 0, 0], [0, 1, 0], 0.052, 0.082, 12, ahead, [0, 0, -0.055]);
    b.ring('Trim', [at[0], at[1], at[2] - 0.012], [1, 0, 0], [0, 1, 0], 0, 0.053, 8, ahead);
  }
  for (const y of [0.555, 0.6, 0.645]) b.hexa('Trim', [[0.02, y, 1.985], [0.33, y, 1.975], [0.33, y + 0.016, 1.975], [0.02, y + 0.016, 1.985], [0.02, y, 2.015], [0.33, y, 2.005], [0.33, y + 0.016, 2.005], [0.02, y + 0.016, 2.015]]);

  // Bumper: a wide mouth in the middle and a duct at each side.
  for (const [p, q] of [[n0, n1], [n1, n2]]) b.face('Paint', [p[0], q[0], q[1], p[1]], { dir: ahead });
  b.recess('Paint', 'Trim', 'Dark', [n0[1], n1[1], n1[2], n0[2]], [0.02, 0.0, 0.28, 0], [0, 0, -0.07], ahead);
  b.recess('Paint', 'Trim', 'Dark', [n1[1], n2[1], n2[2], n1[2]], [0.02, 0.2, 0.28, 0.12], [0, 0, -0.07], ahead);

  // Splitter with fins, and a lip that runs back to the wheel.
  const lipShape: [number, number][] = [[0, 2.13], [0.72, 2.1], [0.9, 1.97], [0.95, 1.74], [0.8, 1.7], [0, 1.7]];
  const lip = (y: number) => lipShape.map(([x, z]): P => [x, y, z]);
  const [lipLow, lipTop] = [lip(0.105), lip(0.14)];
  b.face('Trim', lipTop, up);
  b.face('Trim', lipLow, { dir: [0, -1, 0] });
  for (let i = 1; i < 5; i++) b.face('Trim', [lipLow[i - 1], lipLow[i], lipTop[i], lipTop[i - 1]], { from: [0, 0.12, 1.5] });
  b.face('Trim', [[0, 0.14, 2.03], [0.7, 0.14, 1.97], [0.7, 0.18, 1.97], [0, 0.18, 2.04]], { dir: ahead });
  b.face('Trim', [[0.7, 0.14, 1.97], [0.86, 0.14, 1.82], [0.86, 0.18, 1.82], [0.7, 0.18, 1.97]], { dir: [1, 0, 1] });
  for (const x of [0.2, 0.52]) b.hexa('Trim', [[x, 0.13, 2.0], [x + 0.014, 0.13, 2.0], [x + 0.014, 0.27, 2.0], [x, 0.27, 2.0], [x, 0.13, 2.11], [x + 0.014, 0.13, 2.11], [x + 0.014, 0.15, 2.09], [x, 0.15, 2.09]]);
  // The end fence of the splitter.
  b.hexa('Trim', [[0.885, 0.13, 1.96], [0.9, 0.13, 1.97], [0.9, 0.3, 1.86], [0.885, 0.3, 1.86], [0.93, 0.13, 1.74], [0.95, 0.13, 1.74], [0.95, 0.34, 1.74], [0.93, 0.34, 1.74]]);

  // ---- Skirts, floor and wheel wells ----------------------------------------
  b.hexa('Trim', [[0.6, 0.12, 0.95], [0.86, 0.12, 0.9], [0.84, 0.215, 0.92], [0.6, 0.215, 0.95], [0.6, 0.12, -0.84], [0.89, 0.12, -0.82], [0.85, 0.215, -0.83], [0.6, 0.215, -0.84]]);
  b.face('Trim', [[0, 0.16, 2.0], [0.82, 0.16, 1.8], [0.82, 0.16, -1.75], [0, 0.16, -1.8]], { dir: [0, -1, 0] });
  for (const [cz, cols] of [[FRONT_Z, frontArch], [REAR_Z, rearArch]] as const) {
    const hub: P = [WHEEL_X, WHEEL_Y, cz];
    const inner = (p: P): P => [0.52, p[1], p[2]];
    for (let i = 1; i < cols.length; i++) {
      const [p, q] = [cols[i - 1][0], cols[i][0]];
      const m = mix(p, q, 0.5);
      b.face('Dark', [p, q, inner(q), inner(p)], { dir: [0, hub[1] - m[1], hub[2] - m[2]] });
      b.tri('Dark', inner(p), inner(q), inner(hub), { dir: [1, 0, 0] });
    }
  }

  // ---- Cabin -----------------------------------------------------------------
  // The whole side of the cabin is one leaning plane, so windows sit in it cleanly.
  const sideX = (y: number) => 0.74 - 0.35 * (y - 0.885);
  const onSide = (z: number, y: number): P => [sideX(y), y, z];
  const A0: [number, number] = [0.68, 0.885];
  const A1: [number, number] = [-0.02, 1.36];
  const R1: [number, number] = [-0.55, 1.378];
  const R2: [number, number] = [-1.3, 1.335];
  const H0: [number, number] = [-1.84, 0.97];
  const doorGlass: [number, number][] = [[0.47, 0.95], [-0.045, 1.302], [-0.49, 1.318], [-0.5, 0.965]];
  const rearGlass: [number, number][] = [[-0.555, 0.967], [-0.545, 1.32], [-0.87, 1.303], [-1.1, 1.1], [-1.03, 0.985]];
  const pillarTop: [number, number] = [-1.2, 1.341];
  const pillarFoot: [number, number] = [-1.7, 0.965];
  const left: P = [1, 0.2, 0];
  b.sheet('Paint', [A0, A1, R1, pillarTop, pillarFoot], [doorGlass, rearGlass], onSide, left);
  b.sheet('Glass', doorGlass, [], onSide, left);
  b.sheet('Glass', rearGlass, [], onSide, left);
  b.sheet('Trim', [pillarTop, R2, H0, pillarFoot], [], onSide, left);

  const bow = (u: number) => (u <= 0.55 ? 1 : (1 - u) / 0.45);
  const edge = ([z, y]: [number, number], rise: number, push: number) => (u: number): P => [sideX(y) * u, y + rise * bow(u), z + push * (1 - u * u)];
  /** A strip between two curved edges, cut at `us` across and `vs` along. */
  const strip = (lo: (u: number) => P, hi: (u: number) => P, us: number[], vs: number[], mat: (i: number, j: number) => string, facing: { dir: P }) => {
    for (let i = 1; i < us.length; i++)
      for (let j = 1; j < vs.length; j++) {
        const at = (u: number, v: number) => mix(lo(u), hi(u), v);
        b.face(mat(i, j), [at(us[i - 1], vs[j - 1]), at(us[i], vs[j - 1]), at(us[i], vs[j]), at(us[i - 1], vs[j])], facing);
      }
  };
  const screenTop = edge(A1, 0.035, 0.05);
  strip(edge(A0, 0.012, 0.14), screenTop, [0, 0.55, 0.93, 1], [0, 0.88, 1], (i, j) => (i === 3 || j === 2 ? 'Paint' : 'Glass'), { dir: [0, 1, 1] });
  const roofMid = edge(R1, 0.035, 0);
  const roofRear = edge(R2, 0.035, 0);
  strip(roofMid, screenTop, [0, 0.55, 1], [0, 1], () => 'Paint2', up);
  strip(roofRear, roofMid, [0, 0.55, 1], [0, 1], () => 'Paint2', up);
  strip(edge(H0, 0.0, -0.05), roofRear, [0, 0.55, 0.9, 1], [0, 0.16, 0.86, 1], (i, j) => (i < 3 && j === 2 ? 'Glass' : 'Trim'), { dir: [0, 0.5, -1] });

  // Roof scoop.
  const ry = 1.4;
  b.hexa('Paint2', [[0, ry - 0.02, -0.02], [0.17, ry - 0.02, -0.02], [0.15, ry + 0.075, -0.06], [0, ry + 0.075, -0.06], [0, ry - 0.02, -0.44], [0.13, ry - 0.02, -0.44], [0.12, ry + 0.02, -0.42], [0, ry + 0.02, -0.42]]);
  b.hexa('Dark', [[0, ry + 0.01, -0.02], [0.14, ry + 0.01, -0.02], [0.13, ry + 0.058, -0.04], [0, ry + 0.058, -0.04], [0, ry + 0.01, -0.1], [0.14, ry + 0.01, -0.1], [0.13, ry + 0.058, -0.1], [0, ry + 0.058, -0.1]]);

  // Mirrors: a black pod on a short arm at the foot of the windscreen.
  b.hexa('Trim', [[0.72, 0.93, 0.44], [0.86, 0.965, 0.43], [0.86, 0.985, 0.43], [0.72, 0.965, 0.44], [0.72, 0.93, 0.38], [0.86, 0.965, 0.38], [0.86, 0.985, 0.38], [0.72, 0.965, 0.38]]);
  const pod = (x: number, h: number, z0: number, z1: number, mid: number): P[] => [[x, mid - h, z0], [x, mid + h, z0], [x, mid + h * 0.8, z1], [x, mid - h * 0.8, z1]];
  b.hexa('Trim', [...pod(0.815, 0.045, 0.36, 0.45, 1.005), ...pod(0.9, 0.055, 0.35, 0.47, 1.01)]);
  b.hexa('Trim', [...pod(0.9, 0.055, 0.35, 0.47, 1.01), ...pod(0.965, 0.03, 0.35, 0.42, 1.0)]);

  // ---- Wing ------------------------------------------------------------------
  // One wide blade that leaves the roof, kicks up at the end and has a fence at each side.
  const blade: [number, number, number][] = [
    // z, top y, thickness
    [-1.22, 1.39, 0.03], [-1.6, 1.41, 0.045], [-1.94, 1.45, 0.035], [-2.05, 1.52, 0.02],
  ];
  const bladeAt = ([z, y, t]: [number, number, number], x: number): P[] => [[0, y - t, z], [x, y - t, z], [x, y, z], [0, y, z]];
  for (let i = 1; i < blade.length; i++) b.hexa('Trim', [...bladeAt(blade[i - 1], i === 1 ? 0.56 : 0.66), ...bladeAt(blade[i], 0.66)]);
  const fence: [number, number][] = [[-1.5, 1.42], [-1.95, 1.5], [-2.07, 1.55], [-2.07, 1.33], [-1.86, 1.27]];
  for (const [x, dx] of [[0.66, -1], [0.678, 1]]) b.sheet('Trim', fence, [], (z, y) => [x, y, z], [dx, 0, 0]);
  fence.forEach((p, i) => {
    const q = fence[(i + 1) % fence.length];
    b.face('Trim', [[0.66, p[1], p[0]], [0.678, p[1], p[0]], [0.678, q[1], q[0]], [0.66, q[1], q[0]]], { from: [0.67, 1.41, -1.83] });
  });
  // Stays down to the hatch.
  b.hexa('Trim', [[0.36, 1.2, -1.45], [0.378, 1.2, -1.45], [0.378, 1.39, -1.68], [0.36, 1.39, -1.68], [0.36, 1.14, -1.54], [0.378, 1.14, -1.54], [0.378, 1.4, -1.84], [0.36, 1.4, -1.84]]);

  // ---- Tail: brake bar behind slats, three tailpipes, diffuser ----------------
  const behind: P = [0, 0, -1];
  const [t0, t1, t2] = tail;
  b.recess('Paint', 'Trim', 'Dark', [t0[2], t1[2], t1[3], t0[3]], [0.1, 0, 0.08, 0.06], [0, 0, 0.06], behind, [1]);
  b.recess('Paint', 'Trim', 'Dark', [t1[2], t2[2], t2[3], t1[3]], [0.1, 0, 0.08, 0], [0, 0, 0.06], behind, [1, 3]);
  /** A bar across the tail that follows its shape; `x1` where it stops. */
  const bar = (mat: string, y: number, h: number, deep: number, thick: number) => {
    const face = (x: number, yy: number) => {
      const lean = ((yy - 0.62) / 0.365) * 0.045;
      return (x > 0.34 ? -2.045 + ((x - 0.34) / 0.37) * 0.045 : -2.05 + (x / 0.34) * 0.005) + lean + deep;
    };
    const ring = (x: number): P[] => [[x, y, face(x, y)], [x, y + h, face(x, y + h)], [x, y + h, face(x, y + h) + thick], [x, y, face(x, y) + thick]];
    b.hexa(mat, [...ring(0), ...ring(0.34)]);
    b.hexa(mat, [...ring(0.34), ...ring(0.685)]);
  };
  for (const y of [0.68, 0.735, 0.885, 0.93]) bar('Trim', y, 0.022, 0.0, 0.05);
  bar('Taillight', 0.795, 0.05, 0.008, 0.045);

  // The painted strip under the brake bar, with a duct at each corner.
  for (const r of [0, 1]) b.face('Paint', [t1[r], t2[r], t2[r + 1], t1[r + 1]], { dir: behind });
  b.face('Paint', [t0[0], t1[0], t1[1], t0[1]], { dir: behind });
  b.recess('Paint', 'Trim', 'Dark', [t0[1], t1[1], t1[2], t0[2]], [0.1, 0.45, 0.12, 0.08], [0, 0, 0.06], behind);
  const pipe = (p: PartBuilder, x: number, y: number, r: number) => {
    p.ring('Steel', [x, y, -2.12], [1, 0, 0], [0, 1, 0], r * 0.74, r, 10, behind, [0, 0, 0.1]);
    p.ring('Dark', [x, y, -2.105], [1, 0, 0], [0, 1, 0], 0, r * 0.76, 8, behind);
  };
  pipe(b, 0.13, 0.5, 0.055);

  b.face('Trim', [[0, 0.16, -1.72], [0.78, 0.16, -1.72], [0.78, 0.3, -2.09], [0, 0.3, -2.09]], { dir: [0, -1, -0.5] });
  b.face('Trim', [[0, 0.335, -1.9], [0.78, 0.335, -1.9], [0.78, 0.33, -2.09], [0, 0.33, -2.09]], up);
  b.face('Trim', [[0, 0.3, -2.09], [0.78, 0.3, -2.09], [0.78, 0.33, -2.09], [0, 0.33, -2.09]], { dir: behind });
  b.face('Trim', [[0.78, 0.16, -1.72], [0.78, 0.33, -1.72], [0.78, 0.33, -2.09], [0.78, 0.3, -2.09]], { dir: [1, 0, 0] });
  for (const x of [0.1, 0.32, 0.54, 0.766]) b.hexa('Trim', [[x, 0.13, -1.74], [x + 0.014, 0.13, -1.74], [x + 0.014, 0.2, -1.74], [x, 0.2, -1.74], [x, 0.14, -2.1], [x + 0.014, 0.14, -2.1], [x + 0.014, 0.315, -2.1], [x, 0.315, -2.1]]);

  // The middle tailpipe is the only thing without a twin.
  const single = new PartBuilder();
  pipe(single, 0, 0.5, 0.048);
  for (const [mat, t] of single.tris) b.tris.get(mat)!.push(...t);

  // ---- Wheels ------------------------------------------------------------------
  const w = wheel();
  const at = (name: string, x: number, z: number): CarNode => ({ name, part: w, position: [x, WHEEL_Y, z], turnY: x < 0 ? Math.PI : 0 });

  // Where the runtime number plates go: flat on the door and on the back half of the roof.
  const doorTilt = Math.atan2(0.845 - 0.835, 0.7 - 0.29);
  const roofTilt = Math.atan2(R1[1] - R2[1], R1[0] - R2[0]);
  const roofZ = -0.8;
  return {
    name: 'LanciaDelta',
    extras: {
      // Liveries are drawn for rally-car-01, which is taller. This lines up the sill, windows and roof: [this car, livery].
      liveryY: [[0.2, 0.28], [0.495, 0.505], [0.955, 1.045], [1.4, 1.57]],
      plates: {
        door: { center: [0.84, 0.495, -0.33], normal: [Math.cos(doorTilt), -Math.sin(doorTilt), 0] },
        roof: { center: [0, 1.413 - Math.tan(roofTilt) * (-0.55 - roofZ), roofZ], normal: [0, Math.cos(roofTilt), -Math.sin(roofTilt)] },
      },
    },
    children: [
      { name: 'Body', part: b },
      at('Wheel_FL', WHEEL_X, FRONT_Z),
      at('Wheel_FR', -WHEEL_X, FRONT_Z),
      at('Wheel_RL', WHEEL_X, REAR_Z),
      at('Wheel_RR', -WHEEL_X, REAR_Z),
    ],
  };
}

/** A covered wheel, outside towards +X: a dark disc with one white mark, a white tyre ring and a red hub. */
function wheel(): PartBuilder {
  const p = new PartBuilder();
  const R = WHEEL_Y;
  const n = 18;
  const y: P = [0, 1, 0];
  const z: P = [0, 0, 1];
  const outside: P = [1, 0, 0];
  const circle = (x: number, r: number, k: number): P => [x, r * Math.cos((2 * Math.PI * k) / n), r * Math.sin((2 * Math.PI * k) / n)];
  /** Rings from the inside of the tyre round the tread to the disc: [x, radius, material up to the next]. */
  const profile: [number, number, string][] = [
    [-0.13, 0.22, 'Tyre'], [-0.14, R - 0.03, 'Tyre'], [-0.115, R, 'Tyre'], [0.115, R, 'Tyre'], [0.14, R - 0.03, 'Rim'], [0.143, R - 0.055, 'Tyre'], [0.135, 0.262, 'Rim'], [0.128, 0.246, 'Trim'], [0.142, 0.1, 'Trim'], [0.142, 0.055, 'Trim'],
  ];
  for (let i = 1; i < profile.length; i++) {
    const [x0, r0, mat] = profile[i - 1];
    const [x1, r1] = profile[i];
    for (let k = 0; k < n; k++) p.face(mat, [circle(x0, r0, k), circle(x1, r1, k), circle(x1, r1, k + 1), circle(x0, r0, k + 1)], { from: [0, 0, 0] });
  }
  p.ring('Trim', [-0.12, 0, 0], y, z, 0, 0.225, 10, [-1, 0, 0]);
  p.ring('Accent', [0.158, 0, 0], y, z, 0, 0.05, 8, outside, [-0.02, 0, 0]);
  // Marks on the disc, so you can see it turn: one white, four dark slots.
  const mark = (mat: string, a: number, r0: number, r1: number, half: number) => {
    const at = (r: number, s: number): P => [0.1445 - ((r - 0.1) / 0.146) * 0.014, r * Math.cos(a) - s * Math.sin(a), r * Math.sin(a) + s * Math.cos(a)];
    p.face(mat, [at(r0, -half), at(r1, -half), at(r1, half), at(r0, half)], { dir: outside });
  };
  mark('Rim', 0, 0.09, 0.225, 0.011);
  for (let k = 1; k < 5; k++) mark('Rim', (2 * Math.PI * k) / 5, 0.16, 0.215, 0.009);
  return p;
}
