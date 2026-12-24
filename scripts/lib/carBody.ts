import { mix, PartBuilder, type CarNode, type Facing, type P } from './carBuilder';

/**
 * The parts every car body shares: sides with wheel arches, bonnet, cabin,
 * front and tail, wheels, wings and splitters. A car file gives the numbers.
 */

export const WHEEL_Y = 0.34;
export const WHEEL_X = 0.79;
export const FRONT_Z = 1.32;
export const REAR_Z = -1.23;
export const SILL = 0.2;
/** How deep the windows sit in their frames. */
const GLASS_DEPTH = 0.022;

export type Pt = [number, number];
/** [z, value] points from front to rear, joined by straight lines. */
export type Table = Pt[];

/** Straight lines between [z, value] points, given from front to rear. */
export const along = (pts: Table) => (z: number) => {
  if (z >= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [z0, a] = pts[i - 1];
    const [z1, b] = pts[i];
    if (z >= z1) return a + ((b - a) * (z0 - z)) / (z0 - z1);
  }
  return pts[pts.length - 1][1];
};

/** One upright line of the body side, bottom to top, then in to the bonnet or window line. */
export type Column = [P, P, P, P, P];

/** How high and wide the body is along its length. */
export interface Lines {
  shoulderY: Table;
  shoulderX: Table;
  creaseY: Table;
  creaseX: Table;
  /** Where the bonnet, windows and boot start. */
  innerX: Table;
  innerY: Table;
}

export interface CabinSpec {
  /** Corners seen from the side, [z, y]: windscreen foot and top, highest roof point, roof end, tail window foot. */
  screenFoot: Pt;
  screenTop: Pt;
  roofTop: Pt;
  roofEnd: Pt;
  hatchFoot: Pt;
  windows: Pt[][];
  /** Half the cabin's width at the windscreen foot, and how much it leans in per metre. */
  width: number;
  lean: number;
  /** Behind the last window: the painted pillar starts here (roof, then foot). */
  pillar: [Pt, Pt];
  /** Black surround of the tail window, seen from the side: where it starts (roof, then foot). */
  surround?: [Pt, Pt];
  /** Glass in the tail window: across, then from the foot up. */
  hatchGlass: [number, number, number];
  hatchFrame?: string;
  /** How far logos on the pillar move back in the livery to land on this pillar, and the height that starts at. */
  pillarShift?: { back: number; from: number };
  /** How much higher the roof is in the middle. */
  crown?: number;
}

export type WheelStyle = { kind: 'covered' } | { kind: 'spokes'; count: number; width: number; twin?: number; /** How much wider a spoke is at the rim than at the hub. */ flare?: number; /** How far the rim reaches (metres); bigger leaves less tyre. */ size?: number; /** A red ring on the tyre. */ stripe?: boolean; mat: string };

/**
 * How the straight-built body is shaped at the end. Points are [distance from the middle, metres]
 * for the plan view and [height, metres] for the side view; metres count towards the car's middle.
 */
export interface Shape {
  nosePlan: Table;
  tailPlan: Table;
  /** Ledges and lips on the nose, top first. */
  noseSide?: Table;
  /** The ledges fade out between these two distances from the middle, so the corners stay smooth. */
  ledgeFade?: [number, number];
  /** From this far out the corners are bent in whole faces, without extra folds. */
  plainFrom?: number;
  /** Ledges and lips on the tail, top first. */
  tailSide?: Table;
  /** A raised middle of the bonnet: its flat half width, where it ends, and its height. */
  dome?: [number, number, number];
  /** The manufacturer's badge on the nose and the tail: [height of its middle, width, height]. Leave one out where the logo is part of the body. */
  badges: { nose?: [number, number, number]; tail?: [number, number, number] };
}

const up = { dir: [0, 1, 0] as P };

export class CarBody {
  /** Built as the left half and mirrored. */
  readonly b = new PartBuilder(true);
  /** Parts across the middle. */
  readonly whole = new PartBuilder(false);
  /** Wings and stays: not bent with the body. */
  readonly aero = new PartBuilder(true);
  private readonly ends: PartBuilder[] = [];
  private readonly at: Record<keyof Lines, (z: number) => number>;
  /** The top of the front, and the bonnet corners behind it: outer, inner. Set by `shell`. */
  private nose?: { edge: P; outer: P; inner: P };
  /** Lights that go on once the body has its final shape: see `onBentNose`. */
  private readonly late: ((shift: (x: number, y: number) => number, folds: { axis: 0 | 1; at: number }[]) => void)[] = [];

  /** @param heights [height on this car, height in the livery], lowest first. Liveries are drawn for rally-car-01. */
  constructor(lines: Lines, heights: Pt[]) {
    this.at = Object.fromEntries(Object.entries(lines).map(([k, t]) => [k, along(t)])) as Record<keyof Lines, (z: number) => number>;
    const fit = (p: P): P => [p[0], liveryHeight(heights, p[1]), p[2]];
    this.b.fit = fit;
    this.whole.fit = fit;
    this.aero.fit = fit;
  }

  inner(z: number): P {
    return [this.at.innerX(z), this.at.innerY(z), z];
  }

  shoulder(z: number): P {
    return [this.at.shoulderX(z), this.at.shoulderY(z), z];
  }

  /** The bonnet's height in the middle of the car. */
  bonnetY(z: number) {
    return this.at.innerY(z) + 0.012;
  }

  column(z: number, low: P, lip: P): Column {
    return [low, lip, [this.at.creaseX(z), this.at.creaseY(z), z], this.shoulder(z), this.inner(z)];
  }

  /** The columns round a wheel arch, front to rear. */
  arch(cz: number, r: number, xLip: number): Column[] {
    const start = Math.asin((SILL - WHEEL_Y) / r);
    const n = 8;
    return Array.from({ length: n + 1 }, (_, k) => {
      const a = start + ((Math.PI - 2 * start) * k) / n;
      const x = xLip - 0.05 * (1 - Math.max(0, Math.sin(a)));
      const rise = 1 - Math.max(0, Math.sin(a));
      const zAt = cz + (r + 0.055) * Math.cos(a);
      const yAt = Math.max(SILL, WHEEL_Y + (r + 0.055) * Math.sin(a));
      const c = this.column(zAt, [x - 0.012, WHEEL_Y + r * Math.sin(a), cz + r * Math.cos(a)], [x, yAt, zAt]);
      c[2] = [Math.max(c[2][0], x - 0.02 - 0.03 * rise), Math.max(c[2][1], yAt + 0.03), zAt];
      return c;
    });
  }

  doors(zs = [0.72, 0, -0.66]): Column[] {
    return zs.map((z) => this.column(z, [0.815, SILL, z], [0.835, 0.29, z]));
  }

  /** The skin of the side through all the columns, front to rear. `mat` picks a material per strip and row. */
  skin(side: Column[], mat: (z: number, row: number) => string = () => 'Paint') {
    for (let i = 1; i < side.length; i++) {
      const [p, q] = [side[i - 1], side[i]];
      const z = (p[3][2] + q[3][2]) / 2;
      for (let r = 0; r < 3; r++) this.b.face(mat(z, r), [p[r], q[r], q[r + 1], p[r + 1]], { from: [0, 0.5, z * 0.9] });
    }
  }

  /** From the nose's top edge back to the cowl under the windscreen. */
  bonnet(noseTop: [P, P, P], columns: Column[], cowl: P, mats: [string, string] = ['Paint', 'Stripe']) {
    let prev = noseTop;
    columns.forEach((c, i) => {
      const mid: P = i === columns.length - 1 ? cowl : [0, this.bonnetY(Math.max(c[4][2], cowl[2] + 0.06)), Math.max(c[4][2], cowl[2] + 0.06)];
      const now: [P, P, P] = [c[3], c[4], mid];
      this.b.face(mats[0], [prev[0], now[0], now[1], prev[1]], up);
      this.b.face(mats[1], [prev[1], now[1], now[2], prev[2]], up);
      prev = now;
    });
  }

  /** The ledge under the windows, and the boot between the tail window and the tail's top edge. */
  deck(shelf: Column[], tailTop: [P, P, P]) {
    const { b } = this;
    for (let i = 1; i < shelf.length; i++) b.face('Paint', [shelf[i - 1][3], shelf[i][3], shelf[i][4], shelf[i - 1][4]], up);
    const corner = shelf[shelf.length - 1];
    const before = shelf[shelf.length - 2][4];
    const y = corner[4][1];
    const mid: P = [0, y, corner[4][2]];
    b.face('Paint', [before, corner[4], mid, [0, y, before[2]]], up);
    b.face('Paint', [corner[3], tailTop[0], tailTop[1], corner[4]], up);
    b.face('Paint', [corner[4], tailTop[1], tailTop[2], mid], up);
  }

  /** A flat front (or tail) across the car; see EndPanel. `lift` moves its livery up by that much. */
  end(edge: P[], bands: [number, number][], facing: 1 | -1, lift = 0): EndPanel {
    const part = new PartBuilder(false);
    const fit = this.b.fit;
    part.fit = (p) => fit([p[0], p[1] + lift, p[2]]);
    this.ends.push(part);
    return new EndPanel(part, edge, bands, facing);
  }

  /** Everything between a flat front and a flat tail. */
  shell(s: { front: EndPanel; noseCorner: Column; frontArch: Column[]; rearArch: Column[]; tailCorner: Column; tail: EndPanel; cowl: P; doors?: number[]; mat?: (z: number, row: number) => string }) {
    const doors = this.doors(s.doors);
    this.nose = { edge: s.front.edge[3], outer: s.noseCorner[3], inner: s.noseCorner[4] };
    const column = (e: P[]): Column => [e[0], e[1], e[2], e[3], e[3]];
    this.skin([column(s.front.edge), s.noseCorner, ...s.frontArch, ...doors, ...s.rearArch, s.tailCorner, column(s.tail.edge)], s.mat);
    const across = (p: P, x: number): [P, P, P] => [p, [x, p[1], p[2]], [0, p[1], p[2]]];
    this.bonnet(across(s.front.edge[3], s.noseCorner[4][0] - 0.04), [s.noseCorner, ...s.frontArch, doors[0]], s.cowl);
    this.deck([...doors, ...s.rearArch, s.tailCorner], across(s.tail.edge[3], s.tailCorner[4][0] - 0.1));
    this.wells([[FRONT_Z, s.frontArch], [REAR_Z, s.rearArch]]);
  }

  /** A flat piece lying on the bonnet: vents and pads. Mirrored if it is off the middle. */
  onBonnet(mat: string, x0: number, x1: number, z0: number, z1: number, out = 0.012) {
    const y = (x: number, z: number) => {
      const i = this.inner(z);
      return this.bonnetY(z) + ((i[1] - this.bonnetY(z)) * x) / i[0];
    };
    const at = (x: number, z: number, o: number): P => [x, y(x, z) + o, z];
    this.b.hexa(mat, [at(x0, z0, -0.02), at(x1, z0, -0.02), at(x1, z0, out), at(x0, z0, out), at(x0, z1, -0.02), at(x1, z1, -0.02), at(x1, z1, out), at(x0, z1, out)]);
  }

  /**
   * A shape laid over the nose like a sticker, `out` from the paint, for lights that wrap into the
   * bonnet. Corners are [x, up]: up the front, over its top edge and up the slope behind it, then
   * back along the bonnet. Call after `shell`.
   */
  onNose(mat: string, shape: Pt[], out: number) {
    if (!this.nose) throw new Error('onNose needs the shell first');
    const { edge, outer, inner } = this.nose;
    const crest = (outer[1] + inner[1]) / 2;
    const top = (x: number, z: number) => {
      const [i, o] = [this.inner(z), this.shoulder(z)];
      return i[1] + ((o[1] - i[1]) * (x - i[0])) / (o[0] - i[0]);
    };
    const part = new PartBuilder(true);
    part.fit = this.b.fit;
    part.sheet(mat, shape, [], (x, up) => [x, up, 0], [0, 0, 1]);
    const back = (up: number) => outer[2] - (up - crest) * 2.4;
    const planes = [edge[1], crest, crest + (outer[2] - 1.75) / 2.4, crest + 0.08].map((at) => ({ axis: 1 as const, at }));
    part.bend(() => true, planes, ([side, up]) => {
      const x = Math.abs(side);
      const at = (y: number, z: number): P => [side, y, z];
      if (up <= edge[1]) return at(up, edge[2] + out);
      const corner = inner[1] + ((outer[1] - inner[1]) * (x - inner[0])) / (outer[0] - inner[0]);
      if (up <= crest) {
        const t = (up - edge[1]) / (crest - edge[1]);
        return at(edge[1] + (corner - edge[1]) * t + out * 0.7, edge[2] + (outer[2] - edge[2]) * t + out * 0.7);
      }
      const z = back(up);
      const t = Math.min(1, (outer[2] - z) / (outer[2] - 1.75));
      return at(corner + (top(x, Math.min(z, 1.75)) - corner) * t + out, z);
    });
    this.b.add(part);
  }

  /**
   * Like `onNose`, but laid on the paint after the body is bent. For a light that reaches in over the
   * folds of the bonnet: bending the two apart would let the paint poke through it.
   */
  onBentNose(mat: string, shape: Pt[], out: number) {
    this.late.push((shift, folds) => {
      const { edge, outer } = this.nose!;
      const top = edge[1];
      const high = outer[1];
      const part = new PartBuilder(true);
      part.fit = this.b.fit;
      part.sheet(mat, shape, [], (x, up) => [x, up, 0], [0, 0, 1]);
      const planes = [...folds, ...[0, 0.2, 0.4, 0.6, 0.8, 1, 1.07, 1.13, 1.25, 1.4].map((t) => ({ axis: 1 as const, at: top + (high - top) * t }))];
      for (let x = 0.24; x < 0.78; x += 0.045) planes.push({ axis: 0, at: x }, { axis: 0, at: -x });
      part.bend(() => true, planes, ([side, up]) => {
        const back = shift(Math.abs(side), Math.min(up, top));
        if (up <= top) return [side, up, edge[2] + out - back];
        // The bend fades out towards the back of the nose.
        const t = (up - top) / (high - top);
        const fade = Math.max(0, (outer[2] - 1.76) / 0.18);
        const z = t <= 1 ? edge[2] - back + (outer[2] - back * fade - edge[2] + back) * t : outer[2] - back * fade - (up - high) * 2.4;
        // Stop at the edge of the bonnet, or the light hangs down the side.
        const wing = 1.755; // the wheel arch starts here
        const behind = z < wing ? this.shoulder(z)[0] : outer[0] + ((this.shoulder(wing)[0] - outer[0]) * (outer[2] - z)) / (outer[2] - wing);
        const end = t <= 1 ? edge[0] + (outer[0] - edge[0]) * t : behind;
        // The wing folds up along that edge further back: stay clear of the fold.
        const x = Math.min(Math.abs(side), end - 0.002 - 0.02 * Math.max(0, Math.min(1, (t - 0.4) / 0.5)));
        return [Math.sign(side) * x, this.b.paintTop(x, z) + out * 1.3, z];
      });
      this.b.add(part);
    });
  }

  /** A flat piece on the body side above the crease; `t` runs from the crease (0) to the shoulder (1). */
  onSide(mat: string, z0: number, z1: number, t0: number, t1: number, out = 0.014) {
    const at = (z: number, t: number, o: number): P => {
      const p = mix([this.at.creaseX(z), this.at.creaseY(z), z], this.shoulder(z), t);
      return [p[0] + o, p[1], z];
    };
    this.b.hexa(mat, [at(z0, t0, -0.03), at(z0, t0, out), at(z0, t1, out), at(z0, t1, -0.03), at(z1, t0, -0.03), at(z1, t0, out), at(z1, t1, out), at(z1, t1, -0.03)]);
  }

  wells(arches: [number, Column[]][]) {
    for (const [cz, cols] of arches) {
      const inner = (p: P): P => [0.52, p[1], p[2]];
      for (let i = 1; i < cols.length; i++) {
        const [p, q] = [cols[i - 1][0], cols[i][0]];
        const m = mix(p, q, 0.5);
        this.b.face('Dark', [p, q, inner(q), inner(p)], { dir: [0, WHEEL_Y - m[1], cz - m[2]] });
        this.b.tri('Dark', inner(p), inner(q), [0.52, WHEEL_Y, cz], { dir: [1, 0, 0] });
      }
    }
  }

  /** Black skirts between the wheels, and the floor. */
  skirts(floorFront = 2.0, floorRear = -1.8) {
    this.b.hexa('Trim', [[0.6, 0.12, 0.95], [0.86, 0.12, 0.9], [0.84, 0.215, 0.92], [0.6, 0.215, 0.95], [0.6, 0.12, -0.84], [0.89, 0.12, -0.82], [0.85, 0.215, -0.83], [0.6, 0.215, -0.84]]);
    this.b.face('Trim', [[0, 0.16, floorFront], [0.82, 0.16, floorFront - 0.2], [0.82, 0.16, floorRear + 0.05], [0, 0.16, floorRear]], { dir: [0, -1, 0] });
  }

  cabin(s: CabinSpec) {
    const { b } = this;
    const crown = s.crown ?? 0.035;
    // The whole side of the cabin is one leaning plane, so windows sit in it cleanly.
    const sideX = (y: number) => s.width - s.lean * (y - s.screenFoot[1]);
    const onSide = (z: number, y: number): P => [sideX(y), y, z];
    const left: P = [1, 0.2, 0];
    const [pillarTop, pillarFoot] = s.pillar;
    const [backTop, backFoot] = s.surround ?? [s.roofEnd, s.hatchFoot];
    b.sheet('Paint', [s.screenFoot, s.screenTop, s.roofTop, pillarTop, pillarFoot], s.windows, onSide, left);
    const deep = (p: Pt): P => {
      const q = onSide(...p);
      return [q[0] - GLASS_DEPTH, q[1], q[2]];
    };
    for (const w of s.windows) {
      b.sheet('Glass', w, [], (z, y) => deep([z, y]), left);
      const mid = mix(deep(w[0]), deep(w[Math.floor(w.length / 2)]), 0.5);
      w.forEach((p, i) => {
        const q = w[(i + 1) % w.length];
        const m = mix(onSide(...p), onSide(...q), 0.5);
        b.face('Trim', [onSide(...p), onSide(...q), deep(q), deep(p)], { dir: [0, mid[1] - m[1], mid[2] - m[2]] });
      });
    }
    if (s.surround) b.sheet('Trim', [backTop, s.roofEnd, s.hatchFoot, backFoot], [], onSide, left);

    // The pillar behind the windows. Its logos sit further back on rally-car-01, so its paint is
    // fetched from there. A strip along the foot slides back into line with the body below.
    const { back, from } = s.pillarShift ?? { back: 0, from: pillarFoot[1] + 0.1 };
    const cut = (p: Pt, q: Pt): Pt => [p[0] + ((q[0] - p[0]) * (from - p[1])) / (q[1] - p[1]), from];
    const [f, r] = [cut(pillarFoot, pillarTop), cut(backFoot, backTop)];
    const fit = b.fit;
    b.fit = (p) => fit([p[0], p[1], p[2] - back * Math.max(0, Math.min(1, (p[1] - pillarFoot[1]) / (from - pillarFoot[1])))]);
    b.sheet('Paint', [f, pillarTop, backTop, r], [], onSide, left);
    b.sheet('Paint', [pillarFoot, f, r, backFoot], [], onSide, left);
    b.fit = fit;

    const bow = (u: number) => (u <= 0.55 ? 1 : (1 - u) / 0.45);
    const edge = ([z, y]: Pt, rise: number, push: number) => (u: number): P => [sideX(y) * u, y + rise * bow(u), z + push * (1 - u * u)];
    /** A strip between two curved edges, cut at `us` across and `vs` along. */
    const strip = (lo: (u: number) => P, hi: (u: number) => P, us: number[], vs: number[], mat: (i: number, j: number) => string, facing: Facing) => {
      for (let i = 1; i < us.length; i++)
        for (let j = 1; j < vs.length; j++) {
          const at = (u: number, v: number) => mix(lo(u), hi(u), v);
          const quad = [at(us[i - 1], vs[j - 1]), at(us[i], vs[j - 1]), at(us[i], vs[j]), at(us[i - 1], vs[j])];
          if (mat(i, j) !== 'Glass') {
            b.face(mat(i, j), quad, facing);
            continue;
          }
          // Glass sits a little deeper than its frame.
          const d = 'dir' in facing ? facing.dir : up.dir;
          const l = Math.hypot(...d) / GLASS_DEPTH;
          const sunk = quad.map((p): P => [p[0], p[1] - d[1] / l, p[2] - d[2] / l]);
          b.face('Glass', sunk, facing);
          const mid = mix(sunk[0], sunk[2], 0.5);
          const beside: [number, number][] = [[i, j - 1], [i + 1, j], [i, j + 1], [i - 1, j]];
          beside.forEach(([u, v], k) => {
            const inside = u === 0 || (u < us.length && v > 0 && v < vs.length && mat(u, v) === 'Glass');
            if (inside) return;
            const n = (k + 1) % 4;
            const m = mix(quad[k], quad[n], 0.5);
            b.face('Trim', [quad[k], quad[n], sunk[n], sunk[k]], { dir: [mid[0] - m[0], mid[1] - m[1], mid[2] - m[2]] });
          });
        }
    };
    const screenTop = edge(s.screenTop, crown, 0.05);
    strip(edge(s.screenFoot, 0.012, 0.14), screenTop, [0, 0.55, 0.93, 1], [0, 0.88, 1], (i, j) => (i === 3 || j === 2 ? 'Paint' : 'Glass'), { dir: [0, 1, 1] });
    const roofMid = edge(s.roofTop, crown, 0);
    const roofRear = edge(s.roofEnd, crown, 0);
    strip(roofMid, screenTop, [0, 0.55, 1], [0, 1], () => 'Paint2', up);
    strip(roofRear, roofMid, [0, 0.55, 1], [0, 1], () => 'Paint2', up);
    const [across, foot, top] = s.hatchGlass;
    strip(edge(s.hatchFoot, 0, -0.05), roofRear, [0, 0.55, across, 1], [0, foot, top, 1], (i, j) => (i < 3 && j === 2 ? 'Glass' : (s.hatchFrame ?? 'Trim')), { dir: [0, 0.5, -1] });
  }

  /** Where the runtime number plates go: flat on the door and on the back half of the roof. */
  plates(s: CabinSpec, roofZ = -0.8, crown = 0.035) {
    const door = Math.atan2(0.845 - 0.835, 0.7 - 0.29);
    const [[z1, y1], [z2, y2]] = [s.roofTop, s.roofEnd];
    const roof = Math.atan2(y1 - y2, z1 - z2);
    return {
      door: { center: [0.84, 0.495, -0.33], normal: [Math.cos(door), -Math.sin(door), 0] },
      roof: { center: [0, y1 + (s.crown ?? crown) - Math.tan(roof) * (z1 - roofZ), roofZ], normal: [0, Math.cos(roof), -Math.sin(roof)] },
    };
  }

  /** A roof scoop with its mouth at `z`, sitting on the roof at height `y`. */
  roofScoop(z: number, y: number, half = 0.17, x0 = 0, mat = 'Paint2') {
    const x1 = x0 + half;
    this.b.hexa(mat, [[x0, y - 0.02, z], [x1, y - 0.02, z], [x1 - 0.02, y + 0.075, z - 0.04], [x0, y + 0.075, z - 0.04], [x0, y - 0.02, z - 0.42], [x1 - 0.04, y - 0.02, z - 0.42], [x1 - 0.05, y + 0.02, z - 0.4], [x0, y + 0.02, z - 0.4]]);
    const i = x0 > 0 ? x0 + 0.03 : 0;
    this.b.hexa('Dark', [[i, y + 0.01, z], [x1 - 0.03, y + 0.01, z], [x1 - 0.04, y + 0.058, z - 0.02], [i, y + 0.058, z - 0.02], [i, y + 0.01, z - 0.08], [x1 - 0.03, y + 0.01, z - 0.08], [x1 - 0.04, y + 0.058, z - 0.08], [i, y + 0.058, z - 0.08]]);
  }

  /** A black pod on a short arm at the foot of the windscreen. */
  mirrors(dz = 0, dy = 0) {
    const p = (x: number, y: number, z: number): P => [x, y + dy, z + dz];
    this.b.hexa('Trim', [p(0.72, 0.93, 0.44), p(0.86, 0.965, 0.43), p(0.86, 0.985, 0.43), p(0.72, 0.965, 0.44), p(0.72, 0.93, 0.38), p(0.86, 0.965, 0.38), p(0.86, 0.985, 0.38), p(0.72, 0.965, 0.38)]);
    const pod = (x: number, h: number, z0: number, z1: number, mid: number): P[] => [p(x, mid - h, z0), p(x, mid + h, z0), p(x, mid + h * 0.8, z1), p(x, mid - h * 0.8, z1)];
    this.b.hexa('Trim', [...pod(0.815, 0.045, 0.36, 0.45, 1.005), ...pod(0.9, 0.055, 0.35, 0.47, 1.01)]);
    this.b.hexa('Trim', [...pod(0.9, 0.055, 0.35, 0.47, 1.01), ...pod(0.965, 0.03, 0.35, 0.42, 1.0)]);
  }

  /** A flat black blade under the nose. Corners [x, z] from the middle round to the wheel. */
  splitter(shape: Pt[], y0 = 0.105, y1 = 0.14, mat = 'Trim') {
    const [low, top] = [y0, y1].map((y) => shape.map(([x, z]): P => [x, y, z]));
    this.b.face(mat, top, up);
    this.b.face(mat, low, { dir: [0, -1, 0] });
    for (let i = 1; i < shape.length - 1; i++) this.b.face(mat, [low[i - 1], low[i], top[i], top[i - 1]], { from: [0, 0.12, 1.5] });
  }

  /** A wing across the car. `blade` runs front to rear: [z, top y, thickness, half width]. */
  wing(blade: [number, number, number, number][], mat = 'Trim') {
    const at = ([z, y, t, x]: [number, number, number, number]): P[] => [[0, y - t, z], [x, y - t, z], [x, y, z], [0, y, z]];
    for (let i = 1; i < blade.length; i++) this.aero.hexa(mat, [...at(blade[i - 1]), ...at(blade[i])]);
  }

  /** A wing bent into a hoop: corners [x, y] from the middle out and down, between `front` and `rear`. */
  hoop(line: Pt[], front: number, rear: number, mat = 'Paint2') {
    const mid: P = [0, line[0][1] - 0.1, (front + rear) / 2];
    // Seen from the side: a rounded front, thicker in the middle, kicked up at the back.
    const at = ([x, y]: Pt, thin: number): P[] => {
      const [ix, iy] = [x * (1 - thin), y - thin];
      return [[ix, iy, front - 0.02], [x, y, front - 0.05], [x, y + 0.045, rear], [ix, iy + 0.05, rear]];
    };
    for (let i = 1; i < line.length; i++) {
      const [p, q] = [at(line[i - 1], 0.045), at(line[i], 0.045)];
      for (let k = 0; k < 4; k++) {
        const n = (k + 1) % 4;
        const quad = [p[k], q[k], q[n], p[n]];
        const m = mix(mix(p[0], q[2], 0.5), mix(p[2], q[0], 0.5), 0.5);
        this.aero.face(k === 2 ? 'Trim' : mat, quad, { from: k === 3 ? m : k === 1 ? mid : m });
      }
    }
  }

  /**
   * A wing and its feet in one bent band, from the foot on the tailgate, round the corner, to the middle.
   * Each step has the front, middle and back edge of the band's outer face, and which way (and how far) its inner face lies.
   */
  band(steps: { edge: [P, P, P]; inner: P }[], mat = 'Paint') {
    // The band is thin at its back edge.
    const ring = ({ edge, inner }: (typeof steps)[number], k: number): P[] =>
      [k, k + 1].flatMap((e) => {
        const [x, y, z] = edge[e];
        const thin = [0.7, 1, 0.45][e];
        const far: P = [Math.max(0, x + inner[0] * thin), y + inner[1] * thin, z + inner[2] * thin];
        return e === k ? [far, edge[e]] : [edge[e], far];
      });
    for (let i = 1; i < steps.length; i++) for (const k of [0, 1]) this.aero.hexa(mat, [...ring(steps[i - 1], k), ...ring(steps[i], k)]);
  }

  /** An upright plate running along the car at `x`; corners [z, y]. */
  fin(shape: Pt[], x: number, thick = 0.018, mat = 'Trim') {
    const part = shape[0][0] < 0 ? this.aero : this.b;
    for (const [px, dx] of [[x, -1], [x + thick, 1]]) part.sheet(mat, shape, [], (z, y) => [px, y, z], [dx, 0, 0]);
    const n = shape.length;
    const mid: P = [x + thick / 2, shape.reduce((s, p) => s + p[1], 0) / n, shape.reduce((s, p) => s + p[0], 0) / n];
    shape.forEach((p, i) => {
      const q = shape[(i + 1) % n];
      part.face(mat, [[x, p[1], p[0]], [x + thick, p[1], p[0]], [x + thick, q[1], q[0]], [x, q[1], q[0]]], { from: mid });
    });
  }

  /** The black tray under the tail with upright fins at `fins`. */
  diffuser(fins: number[], z = -2.09, half = 0.78, top = 0.33) {
    const { b } = this;
    b.face('Trim', [[0, 0.16, -1.72], [half, 0.16, -1.72], [half, top - 0.03, z], [0, top - 0.03, z]], { dir: [0, -1, -0.5] });
    b.face('Trim', [[0, top + 0.005, -1.9], [half, top + 0.005, -1.9], [half, top, z], [0, top, z]], up);
    b.face('Trim', [[0, top - 0.03, z], [half, top - 0.03, z], [half, top, z], [0, top, z]], { dir: [0, 0, -1] });
    b.face('Trim', [[half, 0.16, -1.72], [half, top, -1.72], [half, top, z], [half, top - 0.03, z]], { dir: [1, 0, 0] });
    for (const x of fins) b.hexa('Trim', [[x, 0.13, -1.74], [x + 0.014, 0.13, -1.74], [x + 0.014, 0.2, -1.74], [x, 0.2, -1.74], [x, 0.14, z - 0.01], [x + 0.014, 0.14, z - 0.01], [x + 0.014, top - 0.015, z - 0.01], [x, top - 0.015, z - 0.01]]);
  }

  /** A round tailpipe ending at `z`; `part` is `b` for a pair, `whole` for a single one. */
  pipe(part: PartBuilder, x: number, y: number, r: number, z = -2.12) {
    const behind: P = [0, 0, -1];
    part.ring('Steel', [x, y, z], [1, 0, 0], [0, 1, 0], r * 0.74, r, 10, behind, [0, 0, 0.1]);
    part.ring('Dark', [x, y, z + 0.015], [1, 0, 0], [0, 1, 0], 0, r * 0.76, 8, behind);
  }

  /** Raised lips round the wheel arches. */
  flares(arches: Column[][], mat = 'Paint', out = 0.018) {
    for (const cols of arches)
      for (let i = 1; i < cols.length; i++) {
        const [p, q] = [cols[i - 1], cols[i]];
        const raise = (v: P): P => [v[0] + out, v[1], v[2]];
        const from: P = [0, WHEEL_Y, (cols[0][0][2] + cols[cols.length - 1][0][2]) / 2];
        this.b.face(mat, [raise(p[0]), raise(q[0]), raise(q[1]), raise(p[1])], { dir: [1, 0, 0] });
        this.b.face(mat, [raise(p[1]), raise(q[1]), q[1], p[1]], { from });
        const m = mix(p[0], q[0], 0.5);
        this.b.face(mat, [p[0], q[0], raise(q[0]), raise(p[0])], { dir: [0, from[1] - m[1], from[2] - m[2]] });
      }
  }

  /** The gaps round a door between `front` and `rear`, and its handle. */
  doorLines(front: number, rear: number) {
    const { b } = this;
    const at = (z: number, out: number): P[] => {
      const low: P = [0.835, 0.29, z];
      return [low, [this.at.creaseX(z), this.at.creaseY(z), z], this.shoulder(z)].map((p): P => [p[0] + out, p[1], z]);
    };
    for (const z of [front, rear]) {
      const [p, q] = [at(z + 0.007, 0.004), at(z - 0.007, 0.004)];
      for (const i of [1, 2]) b.face('Dark', [p[i - 1], q[i - 1], q[i], p[i]], { dir: [1, 0, 0] });
    }
    const [p, q] = [at(front, 0.004)[0], at(rear, 0.004)[0]];
    b.face('Dark', [p, q, [q[0], q[1] + 0.012, q[2]], [p[0], p[1] + 0.012, p[2]]], { dir: [1, 0, 0] });
    this.onSide('Trim', rear + 0.17, rear + 0.05, 0.5, 0.68, 0.018);
  }

  /** Hanging rubber behind the rear wheels. */
  mudFlaps(mat = 'Trim') {
    this.b.hexa(mat, [[0.62, 0.06, -1.76], [0.92, 0.06, -1.76], [0.92, 0.34, -1.7], [0.62, 0.34, -1.7], [0.62, 0.06, -1.772], [0.92, 0.06, -1.772], [0.92, 0.34, -1.712], [0.62, 0.34, -1.712]]);
  }

  /** The closed bottom corner of the tail beside a narrow diffuser, from `x0` out to the wheel. */
  valance(x0: number, mat = 'Trim', z = -1.95, y0 = 0.19) {
    this.b.hexa(mat, [[x0, y0 + 0.03, -1.72], [0.84, y0 + 0.03, -1.72], [0.87, 0.32, -1.72], [x0, 0.32, -1.72], [x0, y0, z], [0.8, y0, z + 0.02], [0.82, 0.325, z], [x0, 0.325, z]]);
  }

  /** Bend everything but the wings: swept corners, tail ledges, bonnet dome. */
  private shapeBody(s: Shape) {
    const table = (t: Table) => along([...t].reverse());
    const [nose, tail] = [table(s.nosePlan), table(s.tailPlan)];
    const side = s.tailSide ? along(s.tailSide) : () => 0;
    const brow = s.noseSide ? along(s.noseSide) : () => 0;
    const clamp = (v: number) => Math.max(0, Math.min(1, v));
    const [f0, f1] = s.ledgeFade ?? [9, 10];
    const ledge = (x: number) => clamp((f1 - Math.abs(x)) / (f1 - f0));
    const plain = (p: P) => Math.abs(p[0]) >= (s.plainFrom ?? 9);
    const cuts = (t: Table) => t.flatMap(([at]) => (at > 0 ? [at, -at] : [0])).map((at) => ({ axis: 0 as const, at }));
    const levels = (t: Table = []) => t.map(([at]) => ({ axis: 1 as const, at }));
    this.b.bend((p) => p[2] > 1.78, [...cuts(s.nosePlan), ...levels(s.noseSide)], ([x, y, z]) => [x, y, z - (nose(Math.abs(x)) + brow(y) * ledge(x)) * clamp((z - 1.76) / 0.18)], plain);
    const planes = [...cuts(s.tailPlan), ...levels(s.tailSide)];
    this.b.bend((p) => p[2] < -1.8, planes, ([x, y, z]) => [x, y, z + (tail(Math.abs(x)) + side(y) * ledge(x)) * clamp((-1.8 - z) / 0.12)], plain);
    const finish = () => this.late.forEach((lay) => lay((x, y) => nose(x) + brow(y) * ledge(x), cuts(s.nosePlan)));
    if (!s.dome) return finish();
    const [flat, end, h] = s.dome;
    const rise: Table = [[1.8, 0], [1.4, 1], [1.0, 1], [0.78, 0]];
    const onTop = (p: P) => p[2] < 1.8 && p[2] > 0.78 && Math.abs(p[0]) < 0.62 && p[1] > this.at.innerY(p[2]) - 0.03;
    this.b.bend(onTop, cuts([[flat, 0], [end, 0]]), (p) => {
      if (!onTop(p)) return p;
      return [p[0], p[1] + h * along(rise)(p[2]) * clamp((end - Math.abs(p[0])) / (end - flat)), p[2]];
    });
    finish();
  }

  /** Lay a badge flat on the nose or tail, clear of whatever is behind it. */
  private badge([y, width, height]: [number, number, number], facing: 1 | -1) {
    const z = (x: number, up: number) => this.b.reach(x, y + up, facing);
    const slope = (z(0, height / 2) - z(0, -height / 2)) / height;
    const out = Math.max(...[-0.5, 0, 0.5].flatMap((u) => [-0.5, 0, 0.5].map((v) => facing * (z(u * width, v * height) - slope * v * height))));
    const l = Math.hypot(1, slope);
    return { center: [0, y, facing * (out + 0.004)], normal: [0, (-slope * facing) / l, facing / l], width, height };
  }

  build(name: string, wheel: WheelStyle, plates: unknown, shape: Shape): CarNode {
    for (const p of [this.whole, ...this.ends]) this.b.add(p);
    this.shapeBody(shape);
    const { nose, tail } = shape.badges;
    const badges = [...(nose ? [this.badge(nose, 1)] : []), ...(tail ? [this.badge(tail, -1)] : [])];
    this.b.add(this.aero);
    const w = makeWheel(wheel);
    const at = (n: string, x: number, z: number): CarNode => ({ name: n, part: w, position: [x, WHEEL_Y, z], turnY: x < 0 ? Math.PI : 0 });
    return {
      name,
      extras: { plates, badges },
      children: [
        { name: 'Body', part: this.b },
        at('Wheel_FL', WHEEL_X, FRONT_Z),
        at('Wheel_FR', -WHEEL_X, FRONT_Z),
        at('Wheel_RL', WHEEL_X, REAR_Z),
        at('Wheel_RR', -WHEEL_X, REAR_Z),
      ],
    };
  }
}

function liveryHeight(heights: Pt[], y: number): number {
  let i = 1;
  while (i < heights.length - 1 && y > heights[i][0]) i++;
  const [[y0, l0], [y1, l1]] = [heights[i - 1], heights[i]];
  return l0 + ((l1 - l0) * (y - y0)) / (y1 - y0);
}

/**
 * The flat front or tail of a car. It is as wide as `edge` (the outer line,
 * bottom to top) and leans with it. Grilles and lights are shapes in [x, y]
 * seen from outside the car, x to the car's left; each also appears mirrored
 * unless it crosses the middle.
 */
export class EndPanel {
  private readonly holes: Pt[][] = [];

  /** @param bands pairs of rows that make one flat piece; a hole must fit inside one */
  constructor(
    private readonly part: PartBuilder,
    readonly edge: P[],
    private readonly bands: [number, number][],
    private readonly facing: 1 | -1,
  ) {
    // Rows inside a flat piece have to lie on it.
    for (const [a, c] of bands)
      for (let r = a + 1; r < c; r++) {
        const y = edge[r][1];
        edge[r] = mix(edge[a], edge[c], (y - edge[a][1]) / (edge[c][1] - edge[a][1]));
      }
  }

  z(y: number) {
    const e = this.edge;
    let i = 1;
    while (i < e.length - 1 && y > e[i][1]) i++;
    return mix(e[i - 1], e[i], (y - e[i - 1][1]) / (e[i][1] - e[i - 1][1]))[2];
  }

  private at = (out: number) => (x: number, y: number): P => [x, y, this.z(y) + this.facing * out];

  private both(shape: Pt[]): Pt[][] {
    return shape.some((p) => p[0] < 0.001) ? [shape] : [shape, shape.map(([x, y]): Pt => [-x, y])];
  }

  /** Sink a hole of this shape into the panel. */
  pocket(shape: Pt[], depth = 0.05, wall = 'Trim', floor = 'Dark') {
    const dir: P = [0, 0, this.facing];
    for (const s of this.both(shape)) {
      this.holes.push(s);
      this.part.sheet(floor, s, [], this.at(-depth), dir);
      this.sides(wall, s, 0, -depth, true);
    }
  }

  /** A flat shape standing `out` from the panel (negative: inside a pocket), `thick` deep. */
  shape(mat: string, shape: Pt[], out = 0.01, thick = 0.02) {
    for (const s of this.both(shape)) {
      this.part.sheet(mat, s, [], this.at(out), [0, 0, this.facing]);
      this.sides(mat, s, out, out - thick, false);
    }
  }

  /** The outline of a shape as a band `w` wide: LED frames, grille surrounds. */
  outline(mat: string, shape: Pt[], w: number, out = 0.01, thick = 0.02) {
    const inner = inset(shape, w);
    for (const [s, h] of this.both(shape).map((o, i) => [o, this.both(inner)[i]])) {
      this.part.sheet(mat, s, [h], this.at(out), [0, 0, this.facing]);
      this.sides(mat, s, out, out - thick, false);
      this.sides(mat, h, out, out - thick, true);
    }
  }

  private sides(mat: string, s: Pt[], from: number, to: number, inwards: boolean) {
    const cx = s.reduce((t, p) => t + p[0], 0) / s.length;
    const cy = s.reduce((t, p) => t + p[1], 0) / s.length;
    // Which way round the shape goes says which side of each edge is outside, also for hollow shapes.
    let area = 0;
    s.forEach(([x, y], i) => {
      const [u, v] = s[(i + 1) % s.length];
      area += x * v - u * y;
    });
    const turn = (area > 0 ? 1 : -1) * (inwards ? -1 : 1);
    if (!Number.isFinite(cx + cy)) throw new Error('bad shape');
    s.forEach((p, i) => {
      const q = s[(i + 1) % s.length];
      this.part.face(mat, [this.at(from)(...p), this.at(from)(...q), this.at(to)(...q), this.at(to)(...p)], { dir: [(q[1] - p[1]) * turn, (p[0] - q[0]) * turn, 0] });
    });
  }

  /** Close the panel around its holes. Call last. */
  finish(mat: (band: number) => string = () => 'Paint') {
    const left = [...this.holes];
    this.bands.forEach(([a, c], i) => {
      const rows = this.edge.slice(a, c + 1);
      const [lo, hi] = [rows[0][1], rows[rows.length - 1][1]];
      const mine = left.filter((h) => h.every((p) => p[1] > lo && p[1] < hi));
      for (const h of mine) left.splice(left.indexOf(h), 1);
      const contour: Pt[] = [...rows.map((p): Pt => [p[0], p[1]]), ...rows.map((p): Pt => [-p[0], p[1]]).reverse()];
      this.part.sheet(mat(i), contour, mine, this.at(0), [0, 0, this.facing]);
    });
    if (left.length) throw new Error(`a hole does not fit in one flat piece: ${JSON.stringify(left[0])}`);
  }
}

/** Shrink a shape by `w` on every edge. */
export function inset(shape: Pt[], w: number): Pt[] {
  const n = shape.length;
  let area = 0;
  shape.forEach(([x, y], i) => (area += x * shape[(i + 1) % n][1] - shape[(i + 1) % n][0] * y));
  const s = area > 0 ? 1 : -1;
  const line = (p: Pt, q: Pt) => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const [nx, ny] = [(-(q[1] - p[1]) / l) * s, ((q[0] - p[0]) / l) * s];
    return { nx, ny, d: nx * p[0] + ny * p[1] + w };
  };
  return shape.map((p, i) => {
    const a = line(shape[(i + n - 1) % n], p);
    const b = line(p, shape[(i + 1) % n]);
    const det = a.nx * b.ny - b.nx * a.ny;
    if (Math.abs(det) < 1e-6) return [p[0] + a.nx * w, p[1] + a.ny * w];
    return [(a.d * b.ny - b.d * a.ny) / det, (a.nx * b.d - b.nx * a.d) / det];
  });
}

export const rect = (x0: number, y0: number, x1: number, y1: number): Pt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** A wheel with its outside towards +X. */
function makeWheel(style: WheelStyle): PartBuilder {
  const p = new PartBuilder();
  const R = WHEEL_Y;
  const n = 18;
  const y: P = [0, 1, 0];
  const z: P = [0, 0, 1];
  const outside: P = [1, 0, 0];
  const circle = (x: number, r: number, k: number): P => [x, r * Math.cos((2 * Math.PI * k) / n), r * Math.sin((2 * Math.PI * k) / n)];
  const tyre: [number, number, string][] = [[-0.13, 0.22, 'Tyre'], [-0.14, R - 0.03, 'Tyre'], [-0.115, R, 'Tyre'], [0.115, R, 'Tyre']];
  const size = (style.kind === 'spokes' && style.size) || 0.25;
  const stripe: typeof tyre = style.kind === 'spokes' && style.stripe ? [[0.1385, R - 0.042, 'Accent'], [0.1365, R - 0.053, 'Tyre']] : [];
  /** Rings from the inside of the tyre round the tread to the hub: [x, radius, material up to the next]. */
  const profile: [number, number, string][] =
    style.kind === 'covered'
      ? // A white tyre ring round a dark disc.
        [...tyre, [0.14, R - 0.03, 'Rim'], [0.143, R - 0.055, 'Tyre'], [0.135, 0.262, 'Rim'], [0.128, 0.246, 'Trim'], [0.142, 0.1, 'Trim'], [0.142, 0.055, 'Trim']]
      : // An open rim: the lip, its barrel and a dark back.
        [...tyre, [0.14, R - 0.035, 'Tyre'], ...stripe, [0.132, size, style.mat], [0.126, size - 0.022, style.mat], [0.03, size - 0.035, 'Trim'], [0.03, 0.03, 'Trim']];
  for (let i = 1; i < profile.length; i++) {
    const [x0, r0, mat] = profile[i - 1];
    const [x1, r1] = profile[i];
    const barrel = style.kind === 'spokes' && i === profile.length - 2;
    for (let k = 0; k < n; k++) {
      const quad = [circle(x0, r0, k), circle(x1, r1, k), circle(x1, r1, k + 1), circle(x0, r0, k + 1)];
      const m = mix(quad[0], quad[2], 0.5);
      p.face(mat, quad, barrel ? { dir: [0, -m[1], -m[2]] } : { from: [0, 0, 0] });
    }
  }
  p.ring('Trim', [-0.12, 0, 0], y, z, 0, 0.225, 10, [-1, 0, 0]);
  const bar = (mat: string, a: number, r0: number, r1: number, w0: number, w1: number, x: (r: number) => number, off = 0) => {
    const at = (r: number, s: number): P => [x(r), r * Math.cos(a) - s * Math.sin(a), r * Math.sin(a) + s * Math.cos(a)];
    p.face(mat, [at(r0, off - w0), at(r1, off * 1.6 - w1), at(r1, off * 1.6 + w1), at(r0, off + w0)], { dir: outside });
  };
  if (style.kind === 'covered') {
    p.ring('Accent', [0.158, 0, 0], y, z, 0, 0.05, 8, outside, [-0.02, 0, 0]);
    // Marks on the disc, so you can see it turn: one long, four short.
    const x = (r: number) => 0.1445 - ((r - 0.1) / 0.146) * 0.014;
    bar('Rim', 0, 0.09, 0.225, 0.011, 0.011, x);
    for (let k = 1; k < 5; k++) bar('Rim', (2 * Math.PI * k) / 5, 0.16, 0.215, 0.009, 0.009, x);
  } else {
    p.ring(style.mat, [0.118, 0, 0], y, z, 0, 0.065, 8, outside, [-0.03, 0, 0]);
    p.ring('Trim', [0.124, 0, 0], y, z, 0, 0.026, 6, outside);
    for (let k = 0; k < style.count; k++)
      for (const off of style.twin ? [-style.twin, style.twin] : [0]) bar(style.mat, (2 * Math.PI * k) / style.count, 0.05, size - 0.016, style.width, style.width * (style.flare ?? 0.8), (r) => 0.112 + ((r - 0.05) / 0.184) * 0.016, off);
  }
  return p;
}
