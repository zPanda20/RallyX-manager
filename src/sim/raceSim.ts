/**
 * The race simulation. Fixed 60 Hz steps, deterministic from the seed and the
 * entries (drivers plus pre-race calls): the only randomness is the seeded
 * RNG, drawn in a fixed order. It writes a RaceTimeline; the renderer only
 * plays that back.
 *
 * Hybrid model:
 * - The scripted layer decides pace and racecraft. Each car lives on a route
 *   (start spur, main lap or joker) at centreline distance s and lateral
 *   offset d (m, right of the centreline). It follows the racing line at a
 *   speed from the line's cap, its driver's ratings, the pre-race calls and a
 *   per-lap variation, and leaves the line to follow, pass, defend, take the
 *   joker or after a mistake.
 * - The physics layer (Rapier, plan view) carries every car as a box body. The
 *   scripted layer steers each body by setting its velocity; Rapier resolves
 *   contact. Each step the body's pose is read back into (s, d), so a shove
 *   stays a shove. Hard hits become bumps (lost time), spins or punctures.
 * - A vertical model gives airtime over crests, landings and suspension bounce.
 * - Starts (reaction, launch, wheelspin, stalls, jump starts) and mechanical
 *   failures (puncture, engine, retirement) come from ratings, calls and the RNG.
 * - The weather and each car's tyres set its share of the dry grip (weather.ts).
 */
import { ROAD_LIFT, type Track } from '../track/track';
import type { TrackPath } from '../track/trackPath';
import type { PathId, SurfaceType } from '../track/trackTypes';
import { CAR_LENGTH, CAR_WIDTH, PhysicsWorld } from './physics';
import { BRAKE, GRIP, V_MAX, buildJokerLines, buildRacingLine, withGrip, type RacingLine, type TrackLines } from './racingLine';
import { createRng } from './rng';
import { conditionsFor, slip, type SlipFactors, type SurfaceGrip } from './weather';
import {
  FLAG,
  FRAME_STRIDE,
  type CarResult,
  type DramaKnobs,
  type Entry,
  type RaceEvent,
  type RaceSetup,
  type RaceTimeline,
} from './types';
import * as D from './dmath';

export const SIM_DT = 1 / 60;
const FRAME_EVERY = 2; // 30 Hz frames
const WHEELBASE = 2.55;
const SPLIT_STEP = 10;
const G = 9.81;
/** Cars closer than this (centre to centre) go through Rapier this step. Touching starts at about 4.7 m. */
const NEAR = 6;
/** With less than this share of the dry grip, asphalt can throw a car into a spin as dirt does. */
const SLIPPERY = 0.8;
/** A snap: the tail steps out for SNAP_OUT s, then swings a little the other way for SNAP_BACK s as the driver catches it. */
const SNAP_OUT = 0.9;
const SNAP_BACK = 0.6;
/** The biggest angle (rad) a car slides at without spinning. */
const MAX_DRIFT = 0.95;
/** Off-camber bends: how much more the tail slides, and how many more mistakes there are, per share of grip lost (as in weather.ts, slip()). */
const OFF_CAMBER_SLIDE = 6;
const OFF_CAMBER_MISTAKES = 4;

/** Share of its speed a car loses when it falls short of a gap jump. */
const SHORT_LOSS = 0.3;

type CarState = 'drive' | 'spin' | 'recover' | 'retired';

interface Car {
  idx: number;
  entry: Entry;
  /** Share of the dry grip its tyres find in this weather, and the lines with speeds to match. */
  grip: SurfaceGrip;
  lines: TrackLines;
  state: CarState;
  stateT: number;
  path: PathId;
  s: number;
  d: number;
  dDot: number;
  v: number;
  lap: number;
  backCross: boolean;
  lapStart: number;
  lapTimes: number[];
  finished: boolean;
  finishTime: number;
  penalty: number;
  jokerLap: number | null;
  jokerDecidedLap: number;
  jokerDone: boolean;
  jokerTakenLap: number | null;
  jokerChangeT: number;
  // Start.
  reaction: number;
  launch: number;
  jumpStart: boolean;
  stalled: boolean;
  wheelspinT: number;
  // Pace.
  pace: { asphalt: number; dirt: number };
  lapFactor: number;
  aggr: number;
  // Racecraft.
  passSide: number;
  passTarget: number;
  passTimer: number;
  defendSide: number;
  defendTimer: number;
  defendCooldown: number;
  mistakeTimer: number;
  mistakeDir: number;
  mistakeLoss: number;
  stuckTimer: number;
  // Damage and failures.
  damage: number;
  puncture: boolean;
  engine: boolean;
  unsettleT: number;
  spinRate: number;
  // This step's targets, set by decide().
  vT: number;
  dT: number;
  /** Sideways speed that keeps the car on its line as the line crosses the road, and how much of it is in use now. */
  ffT: number;
  ff: number;
  /** Following the line (not passing, lining up for the joker or squeezed). */
  follow: boolean;
  /** 0..1: how much of ffT is used. Eases in when the car goes back to its line. */
  ffW: number;
  /** Another car is alongside (less room to hang the tail out). */
  boxed: boolean;
  // Body (from physics) and visuals.
  x: number;
  z: number;
  yaw: number;
  yawRate: number;
  vx: number;
  vz: number;
  /** Back on the lap from the joker, still easing onto the lap's line. */
  rejoining: boolean;
  /** This step's commanded velocity and yaw rate (set by control). */
  cvx: number;
  cvz: number;
  cw: number;
  ghost: boolean;
  /** Time spent nearly stopped while trying to drive (a jam with other cars). */
  jamT: number;
  /** While > 0 the car passes through other cars and ignores them, to work free of a jam. */
  phaseT: number;
  tx: number;
  tz: number;
  /** Route sample index at s, and the centreline point there (set by readBack). */
  i: number;
  cx: number;
  cz: number;
  /** Drift angle: how far the body points into the corner from its direction of travel (rad, + = nose left). */
  drift: number;
  /** Time left in a snap (s, 0 = none), and its angle (rad, signed like the drift). */
  snapT: number;
  snapAngle: number;
  /** Wobbles on top of the drift (visual only). */
  slide: number;
  steer: number;
  scrapeT: number;
  /** Against a barrier last step (an impact costs speed once; staying on it only scrubs). */
  onWall: boolean;
  // Vertical model.
  y: number;
  vy: number;
  air: boolean;
  airT: number;
  pitch: number;
  roll: number;
  comp: number;
  compV: number;
  landedT: number;
  // Bookkeeping.
  progress: number;
  nextSplit: number;
}

/** `lines` and `rejoin` (for a car coming back from the joker) are for a dry track. */
export interface SimContext extends TrackLines {
  track: Track;
  /** The same lines with the speeds for less grip, worked out when a race first needs them. */
  slower: Map<string, TrackLines>;
}

export interface SimOptions {
  /** Record playback frames (default true). The drama harness turns this off. */
  frames?: boolean;
}

/** Racing lines are the slow part of setup; build them once per track and reuse. */
export function createSimContext(track: Track): SimContext {
  const main = buildRacingLine(track, 'main');
  const { joker, rejoin } = buildJokerLines(track, main);
  return { track, lines: { main, joker, start: buildRacingLine(track, 'start') }, rejoin, slower: new Map() };
}

function linesFor(ctx: SimContext, grip: SurfaceGrip): TrackLines {
  if (grip.asphalt === 1 && grip.dirt === 1 && grip.ice === 1) return ctx;
  const key = `${grip.asphalt}/${grip.dirt}/${grip.ice}`;
  let lines = ctx.slower.get(key);
  if (!lines) ctx.slower.set(key, (lines = withGrip(ctx.track, ctx, grip)));
  return lines;
}

/** Simulate a whole race. Call `initPhysics()` (once) before the first race. */
export function simulateRace(ctx: SimContext, setup: RaceSetup, knobs: DramaKnobs, opts: SimOptions = {}): RaceTimeline {
  const sim = new RaceSim(ctx, setup, knobs, opts);
  try {
    return sim.run();
  } finally {
    sim.dispose();
  }
}

/**
 * Separating-axis test for two car footprints (boxes) grown by `pad`:
 * true if no axis separates them, so they could be touching.
 */
function boxesClose(A: { x: number; z: number; yaw: number }, B: { x: number; z: number; yaw: number }, pad: number): boolean {
  const hl = CAR_LENGTH / 2 + pad / 2;
  const hw = CAR_WIDTH / 2 + pad / 2;
  const dx = B.x - A.x;
  const dz = B.z - A.z;
  const af = [D.sin(A.yaw), D.cos(A.yaw)];
  const bf = [D.sin(B.yaw), D.cos(B.yaw)];
  const axes = [af, [af[1], -af[0]], bf, [bf[1], -bf[0]]];
  for (const [ax, az] of axes) {
    const dist = Math.abs(dx * ax + dz * az);
    const ra = hl * Math.abs(af[0] * ax + af[1] * az) + hw * Math.abs(af[1] * ax - af[0] * az);
    const rb = hl * Math.abs(bf[0] * ax + bf[1] * az) + hw * Math.abs(bf[1] * ax - bf[0] * az);
    if (dist > ra + rb) return false;
  }
  return true;
}

const angDiff = (a: number, b: number) => {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
};
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * A stretch where the joker's road overlaps the lap's: the split or the merge.
 * There's no barrier between the two roads there.
 */
interface Mouth {
  /** Distance along the lap from the junction to the point where the two roads part (m, >= 0). */
  len: number;
  /** Which side of the lap the joker is on: +1 right, -1 left. */
  side: number;
}

/** Follow the joker away from the junction until its road is clear of the lap's. */
function mouthOf(track: Track, end: 'out' | 'in'): Mouth {
  const { main, joker } = track.paths;
  const junction = end === 'out' ? track.jokerOut.mainS : track.jokerIn.mainS;
  const apart = (main.width + joker.width) / 2;
  let hint = junction;
  for (let j = 0; j < joker.count; j++) {
    const i = end === 'out' ? j : joker.count - 1 - j;
    const p = main.project(joker.xs[i], joker.zs[i], hint, 8);
    hint = p.s;
    if (p.dist < apart) continue;
    const L = main.length;
    const len = end === 'out' ? p.s - junction : junction - p.s;
    return { len: ((len % L) + L) % L, side: Math.sign(p.lateral) };
  }
  return { len: 0, side: 1 };
}

/** The share of failures that are punctures. */
const PUNCTURES = 0.45;

/** Contacts from this closing speed (m/s) are kept in the results. */
const HARD_HIT = 5;

export class RaceSim {
  readonly ctx: SimContext;
  readonly setup: RaceSetup;
  readonly k: DramaKnobs;
  private rng: () => number;
  private phys: PhysicsWorld;
  private cars: Car[] = [];
  private t = 0;
  private step = 0;
  private readonly slip: SlipFactors;
  private readonly startTime: number;
  private readonly recordFrames: boolean;
  private events: RaceEvent[] = [];
  private frames: number[] = [];
  private firstReach: number[] = [];
  private bestLap = Infinity;
  private order: number[] = [];
  private pendingPasses: { a: number; b: number; t: number; joker: boolean }[] = [];
  /** Confirmed order per pair (key lo*64+hi): true if the lower index is ahead. */
  private pairAhead = new Map<number, boolean>();
  private contactCooldown = new Map<number, number>();
  private leaderIdx = 0;
  private leadCandidate = 0;
  private leadSince = 0;
  private readonly lapLen: number;
  /** Where on the lap's road (m right of its centreline) the joker's line starts. */
  private readonly jokerLineUp: number;
  private readonly mouths: { out: Mouth; in: Mouth };

  constructor(ctx: SimContext, setup: RaceSetup, knobs: DramaKnobs, opts: SimOptions = {}) {
    this.ctx = ctx;
    this.setup = setup;
    this.k = knobs;
    this.recordFrames = opts.frames ?? true;
    this.rng = createRng(setup.seed);
    this.startTime = knobs.startHold;
    this.lapLen = ctx.track.paths.main.length;
    this.mouths = { out: mouthOf(ctx.track, 'out'), in: mouthOf(ctx.track, 'in') };
    const j0 = ctx.track.paths.joker.pointAt(0, ctx.lines.joker.d[0]);
    this.jokerLineUp = ctx.track.paths.main.project(j0[0], j0[1], ctx.track.jokerOut.mainS, 20).lateral;
    this.jumps = (ctx.track.def.jumps ?? []).map((j) => ({ path: j.path, s: j.s }));
    this.phys = new PhysicsWorld(SIM_DT);
    const slots = ctx.track.gridSlots();
    const spur = ctx.track.paths.start;
    const conditions = conditionsFor(setup);
    this.slip = conditions.slip;
    const startSurface = ctx.track.surfaceAt('start', 0);
    setup.entries.forEach((entry, idx) => {
      const slot = slots[idx];
      if (!slot) throw new Error(`no grid slot for car ${idx}`);
      const p = spur.project(slot.x, slot.z);
      const r = entry.driver.ratings;
      const calls = entry.calls;
      const skill = (surface: number) => (1 - knobs.surfaceSkillWeight) * r.pace + knobs.surfaceSkillWeight * surface;
      const paceOf = (surface: number) => 1 + knobs.paceSpread * ((skill(surface) - 75) / 25);
      const grip = conditions.grip[calls.tyres];
      // Asphalt with little grip suits drivers with a feel for gravel.
      const asphaltSkill = r.tarmac + (r.gravel - r.tarmac) * conditions.gravelFeel;
      const b = calls.setup.surfaceBias;
      const sus = calls.setup.suspension;
      const aggr = clamp(r.aggression + (calls.aggression === 'elbows' ? 18 : calls.aggression === 'clean' ? -20 : 0), 15, 100);

      // Start: reaction and launch from the starts rating and the start call,
      // with the chance of a jump start, a stall or wheelspin. Always draw the
      // same numbers so the stream stays in step.
      const call = calls.start;
      const u1 = this.rng();
      const u2 = this.rng();
      const u3 = this.rng();
      const u4 = this.rng();
      const u5 = this.rng();
      const u6 = this.rng();
      const startSkill = 1 - r.starts / 100;
      let reaction =
        knobs.reactionBase + startSkill * knobs.reactionSpread + u1 * knobs.reactionSpread * 0.6 + (call === 'big' ? -0.04 : call === 'safe' ? 0.05 : 0);
      let launch = 1 - knobs.launchSpread * startSkill - u2 * knobs.launchSpread * 0.5 + (call === 'big' ? 0.04 : call === 'safe' ? -0.04 : 0);
      const jumpStart = u3 < knobs.jumpStartChance * (call === 'big' ? 2.5 : call === 'safe' ? 0.3 : 1) * (0.5 + startSkill * 2);
      const stalled = !jumpStart && u4 < knobs.stallChance * (call === 'big' ? 1.5 : call === 'safe' ? 0.6 : 1) * (0.5 + startSkill * 2.5);
      const wheelspin = !stalled && u5 < knobs.wheelspinChance * slip(conditions.slip.wheelspin, grip[startSurface]) * (call === 'big' ? 2 : call === 'safe' ? 0.35 : 1) * (0.5 + startSkill * 2);
      if (jumpStart) reaction = -0.08 - u6 * 0.15;
      if (stalled) reaction += 1.2 + u6 * 1.6;
      if (wheelspin) launch *= 0.72;

      const car: Car = {
        idx,
        entry,
        grip,
        lines: linesFor(ctx, grip),
        state: 'drive',
        stateT: 0,
        path: 'start',
        s: p.s,
        d: p.lateral,
        dDot: 0,
        v: 0,
        lap: 0,
        backCross: false,
        lapStart: 0,
        lapTimes: [],
        finished: false,
        finishTime: 0,
        penalty: 0,
        jokerLap: null,
        jokerDecidedLap: -1,
        jokerDone: false,
        jokerTakenLap: null,
        jokerChangeT: -99,
        reaction,
        launch,
        jumpStart,
        stalled,
        wheelspinT: wheelspin ? 1.8 : 0,
        pace: {
          asphalt: paceOf(asphaltSkill) * (1 + 0.006 * b + 0.003 * sus * conditions.stiffness),
          dirt: paceOf(r.gravel) * (1 - 0.006 * b - 0.002 * sus),
        },
        lapFactor: 1,
        aggr,
        passSide: 0,
        passTarget: -1,
        passTimer: 0,
        defendSide: 0,
        defendTimer: 0,
        defendCooldown: 0,
        mistakeTimer: 0,
        mistakeDir: 0,
        mistakeLoss: 0,
        stuckTimer: 0,
        damage: 0,
        puncture: false,
        engine: false,
        unsettleT: 0,
        spinRate: 0,
        vT: 0,
        dT: 0,
        ffT: 0,
        ff: 0,
        follow: true,
        ffW: 0,
        boxed: false,
        x: slot.x,
        z: slot.z,
        yaw: D.atan2(slot.tx, slot.tz),
        yawRate: 0,
        vx: 0,
        vz: 0,
        cvx: 0,
        cvz: 0,
        cw: 0,
        rejoining: false,
        ghost: false,
        jamT: 0,
        phaseT: 0,
        tx: slot.tx,
        tz: slot.tz,
        i: 0,
        cx: slot.x,
        cz: slot.z,
        drift: 0,
        snapT: 0,
        snapAngle: 0,
        slide: 0,
        steer: 0,
        scrapeT: 0,
        onWall: false,
        y: 0,
        vy: 0,
        air: false,
        airT: 0,
        pitch: 0,
        roll: 0,
        comp: 0,
        compV: 0,
        landedT: 0,
        progress: 0,
        nextSplit: 0,
      };
      car.lapFactor = this.newLapFactor(car);
      this.phys.addCar(slot.x, slot.z, car.yaw);
      this.cars.push(car);
    });
    this.order = this.cars.map((c) => c.idx);
    const marks = Math.ceil((setup.laps * this.lapLen) / SPLIT_STEP) + 2;
    this.firstReach = new Array(marks).fill(Infinity);
  }

  dispose() {
    this.phys.free();
  }

  run(): RaceTimeline {
    const maxT = this.startTime + this.setup.laps * 120 + 60;
    let doneAt = -1;
    for (const c of this.cars) this.readBack(c, 0);
    this.record(0);
    while (this.t < maxT) {
      this.tick();
      if (doneAt < 0 && this.cars.every((c) => c.finished || c.state === 'retired')) doneAt = this.t;
      if (doneAt >= 0 && this.t > doneAt + 4) break;
    }
    return this.timeline(doneAt >= 0 ? doneAt : this.t);
  }

  // --- One fixed step --------------------------------------------------------------

  private tick() {
    const dt = SIM_DT;
    this.t += dt;
    this.step++;
    if (this.step === Math.round(this.startTime / dt)) this.lightsOut();
    if (this.step % 60 === 0) this.failures();

    for (const c of this.cars) if (c.state === 'drive') this.decide(c, dt);
    for (const c of this.cars) this.control(c, dt);
    const contacts = this.physicsStep(dt);
    for (const c of this.cars) this.readBack(c, dt);
    for (const p of contacts) this.onContact(this.cars[p.a], this.cars[p.b]);
    this.updateOrder();
    if (this.recordFrames && this.step % FRAME_EVERY === 0) this.record();
  }

  private lightsOut() {
    this.event('lights-out', []);
    for (const c of this.cars) {
      if (c.jumpStart) {
        c.penalty += this.k.jumpStartPenalty;
        this.events.push({ t: this.t + 0.4, type: 'jump-start', cars: [c.idx], value: this.k.jumpStartPenalty });
      }
      if (c.stalled) this.events.push({ t: this.t + 0.8, type: 'stall', cars: [c.idx], value: c.reaction });
    }
  }

  /**
   * Move every car by its commanded velocity. Cars close to another car go
   * through Rapier (which resolves contact); the rest are integrated here,
   * the same way Rapier would, which is much cheaper.
   */
  private physicsStep(dt: number) {
    const n = this.cars.length;
    const near = new Array<boolean>(n).fill(false);
    let any = false;
    for (let a = 0; a < n; a++) {
      const A = this.cars[a];
      if (A.ghost || A.phaseT > 0) continue;
      for (let b = a + 1; b < n; b++) {
        const B = this.cars[b];
        if (B.ghost || B.phaseT > 0 || this.apart(A, B)) continue;
        const dx = A.x - B.x;
        const dz = A.z - B.z;
        if (dx * dx + dz * dz > NEAR * NEAR) continue;
        // Could they touch this step? Box gap test, padded by how fast they close.
        const pad = 0.25 + D.hypot(A.cvx - B.cvx, A.cvz - B.cvz) * dt * 2;
        if (boxesClose(A, B, pad)) {
          near[a] = near[b] = true;
          any = true;
        }
      }
    }
    let contacts: { a: number; b: number }[] = [];
    if (any) {
      for (const c of this.cars) {
        this.phys.setEnabled(c.idx, near[c.idx]);
        if (near[c.idx] && (this.ctx.track.crossing || this.ctx.track.def.gap)) this.phys.setLevel(c.idx, this.levelOf(c));
        if (near[c.idx]) this.phys.setState(c.idx, c.x, c.z, c.yaw, c.cvx, c.cvz, c.cw);
      }
      contacts = this.phys.step();
    }
    for (const c of this.cars) {
      if (near[c.idx]) {
        const p = this.phys.pose(c.idx);
        c.x = p.x;
        c.z = p.z;
        c.yaw = p.yaw;
        c.vx = p.vx;
        c.vz = p.vz;
        c.yawRate = p.yawRate;
      } else {
        c.x += c.cvx * dt;
        c.z += c.cvz * dt;
        c.yaw += c.cw * dt;
        c.vx = c.cvx;
        c.vz = c.cvz;
        c.yawRate = c.cw;
      }
    }
    return contacts;
  }

  /** Is one car on a bridge, or flying over a gap, and the other on the road below it? */
  private apart(a: Car, b: Car): boolean {
    const { track } = this.ctx;
    return (track.crossing !== null || track.def.gap !== undefined) && this.levelOf(a) * this.levelOf(b) < 0;
  }

  /** 1 up on a bridge or flying over a gap, -1 on the road underneath, 0 anywhere else (also down in the gap after falling short). */
  private levelOf(c: Car): -1 | 0 | 1 {
    const { track } = this.ctx;
    const gap = track.def.gap;
    if (!gap) return track.levelOf(c.path, c.s);
    if (c.path === 'main') return c.air && c.s >= gap.main[0] - 10 && c.s <= gap.main[1] ? 1 : 0;
    return c.path === 'joker' && c.s >= gap.joker[0] && c.s <= gap.joker[1] ? -1 : 0;
  }

  /** Is the car down in a gap it should have jumped? */
  private inGap(c: Car): boolean {
    const gap = this.ctx.track.def.gap;
    return gap !== undefined && c.path === 'main' && c.s > gap.main[0] + 4 && c.s < gap.main[1];
  }

  private command(c: Car, vx: number, vz: number, yawRate: number) {
    c.cvx = vx;
    c.cvz = vz;
    c.cw = yawRate;
  }

  private ghost(c: Car) {
    c.ghost = true;
    this.phys.setEnabled(c.idx, false);
  }

  private line(c: Car): RacingLine {
    return c.rejoining ? c.lines.rejoin.line : c.lines.lines[c.path];
  }

  private pathOf(c: Car): TrackPath {
    return this.ctx.track.paths[c.path];
  }

  /** The route's centreline at s, running on straight past the end of an open route. */
  private routeSample(path: TrackPath, s: number): { x: number; z: number; tx: number; tz: number } {
    const p = path.sample(Math.min(s, path.closed ? s : path.length), this.scratch);
    if (!path.closed && s > path.length) {
      p.x += p.tx * (s - path.length);
      p.z += p.tz * (s - path.length);
    }
    return p;
  }
  private scratch = { x: 0, z: 0, tx: 1, tz: 0, k: 0 };

  private racing(c: Car): boolean {
    return !c.finished && c.state !== 'retired';
  }

  private isDirt(c: Car): boolean {
    return this.line(c).dirt[c.i] === 1;
  }

  private isIce(c: Car): boolean {
    return this.line(c).ice[c.i] === 1;
  }

  private surface(c: Car, i = c.i): SurfaceType {
    const line = this.line(c);
    return line.ice[i] === 1 ? 'ice' : line.dirt[i] === 1 ? 'dirt' : 'asphalt';
  }

  /** Driving through a ford. */
  private inWater(c: Car): boolean {
    return this.ctx.track.def.fords?.some((f) => f.path === c.path && c.s >= f.from && c.s <= f.to) ?? false;
  }

  /** Pace multiplier from damage and failures. */
  private healthFactor(c: Car): number {
    let f = 1 - Math.min(0.03, c.damage * 0.004);
    if (c.puncture) f *= 0.84;
    if (c.engine) f *= 0.94;
    return f;
  }

  /** Free-running target speed at the car's place: the line's cap and the driver's pace. */
  private baseSpeed(c: Car): number {
    const line = this.line(c);
    const i = c.i;
    const dirt = line.dirt[i] === 1;
    let v = line.vCap[i] * (dirt ? c.pace.dirt : c.pace.asphalt) * c.lapFactor * this.healthFactor(c);
    // Off the ideal line in a corner costs speed; less so on the outside on dirt.
    const off = c.d - line.d[i];
    const cornerness = Math.min(1, Math.abs(line.k[i]) * 30);
    if (cornerness > 0.05 && Math.abs(off) > 0.3) {
      const inside = Math.sign(off) === Math.sign(line.k[i]);
      const coef = inside ? this.k.offLinePenaltyInside : this.k.offLinePenaltyOutside * (dirt ? 1 - this.k.outsideDirtBonus : 1);
      v *= 1 - coef * cornerness * Math.min(2.5, Math.abs(off) / 3);
    }
    if (c.finished) v *= 0.5;
    return v;
  }

  private decide(c: Car, dt: number) {
    const line = this.line(c);
    const path = this.pathOf(c);
    const hw = path.width / 2 - 1.1;
    let vT = this.baseSpeed(c);

    // Default: on the line, moving across the road with it.
    let dTarget = line.d[c.i];
    let follow = true;

    // Joker: decide on the approach, line up for the joker's own line before the split.
    const track = this.ctx.track;
    if (c.path === 'main' && !c.jokerDone && !c.finished && c.lap >= 1) {
      const toSplit = (((track.jokerOut.mainS - c.s) % this.lapLen) + this.lapLen) % this.lapLen;
      if (toSplit < 160 && c.jokerDecidedLap !== c.lap) {
        c.jokerDecidedLap = c.lap;
        c.jokerLap = this.wantsJoker(c) ? c.lap : null;
      }
      if (c.jokerLap === c.lap && toSplit < 90) {
        dTarget = clamp(this.jokerLineUp, -hw, hw);
        follow = false;
      }
    }

    // Car ahead in my lane; cars alongside.
    const elbows = c.entry.calls.aggression === 'elbows';
    const clean = c.entry.calls.aggression === 'clean';
    let ahead: Car | null = null;
    let aheadAlong = Infinity;
    let aheadAcross = 0;
    let behindClose: Car | null = null;
    let rightLimit = Infinity;
    let leftLimit = -Infinity;
    for (const o of this.cars) {
      if (o === c || !this.racing(o) || c.finished || c.phaseT > 0 || this.apart(c, o)) continue;
      const rx = o.x - c.x;
      const rz = o.z - c.z;
      if (rx * rx + rz * rz > 45 * 45) continue;
      const along = rx * c.tx + rz * c.tz;
      const across = rx * -c.tz + rz * c.tx;
      const blocking = o.state !== 'drive' ? CAR_WIDTH + 0.9 : CAR_WIDTH + 0.25;
      if (along > 0 && along < aheadAlong && Math.abs(across) < blocking) {
        ahead = o;
        aheadAlong = along;
        aheadAcross = across;
      }
      if (along < 0 && along > -12 && Math.abs(across) < 3 && o.passSide !== 0 && o.passTarget === c.idx) behindClose = o;
      // Alongside: don't steer into them (elbows-out drivers squeeze a little).
      const margin = elbows ? -0.15 : clean ? 0.6 : 0.3;
      if (Math.abs(along) < CAR_LENGTH + 1.2 && Math.abs(across) >= CAR_WIDTH - 0.2 && Math.abs(across) < 5) {
        if (across > 0) rightLimit = Math.min(rightLimit, c.d + across - CAR_WIDTH - margin);
        else leftLimit = Math.max(leftLimit, c.d + across + CAR_WIDTH + margin);
      }
    }

    // A spun or slow car ahead: go round it, now.
    if (ahead && ahead.state !== 'drive' && aheadAlong < 40 && c.passTarget !== ahead.idx) {
      const side = aheadAcross > 0 ? -1 : 1;
      const room = (sd: number) => (sd > 0 ? hw - (c.d + aheadAcross) : c.d + aheadAcross + hw);
      const pick = room(side) >= 2.6 ? side : room(-side) >= 2.6 ? -side : 0;
      if (pick !== 0) {
        c.passSide = pick;
        c.passTarget = ahead.idx;
        c.passTimer = 3;
      }
    }

    // Passing.
    if (c.passSide !== 0) {
      c.passTimer -= dt;
      const tgt = this.cars[c.passTarget];
      const rx = tgt.x - c.x;
      const rz = tgt.z - c.z;
      const along = rx * c.tx + rz * c.tz;
      const across = rx * -c.tz + rz * c.tx;
      const width = tgt.state !== 'drive' ? 3.4 : 2.7;
      if (along < -CAR_LENGTH - 1 || along > 45 || c.passTimer <= 0 || !this.racing(tgt)) {
        c.passSide = 0;
        c.passTarget = -1;
      } else {
        const want = c.d + across + c.passSide * width;
        if (Math.abs(want) > hw + 0.2) {
          // Squeezed out (the other car covered that side): give up for now.
          c.passSide = 0;
          c.passTarget = -1;
        } else {
          dTarget = clamp(want, -hw, hw);
          follow = false;
        }
      }
    } else if (ahead && aheadAlong < 20 && !c.finished && this.t > this.startTime + 1.5) {
      const r = c.entry.driver.ratings;
      const faster = vT > ahead.v + 0.4 || aheadAlong < 8;
      const p = this.k.overtakeAttemptPerSecond * dt * (0.4 + r.racecraft / 100) * (0.5 + c.aggr / 100);
      if (faster && this.rng() < p) {
        const side = this.chooseSide(c, aheadAcross, hw);
        if (side !== 0) {
          c.passSide = side;
          c.passTarget = ahead.idx;
          c.passTimer = 6;
        }
      }
    }

    // Defending: cover the side the attacker is going for.
    c.defendCooldown -= dt;
    if (c.defendTimer > 0) {
      c.defendTimer -= dt;
      dTarget = clamp(line.d[c.i] + c.defendSide * 2.4, -hw, hw);
    } else if (behindClose && c.defendCooldown <= 0) {
      c.defendCooldown = 4;
      const r = c.entry.driver.ratings;
      if (this.rng() < this.k.defendChance * (0.5 + r.racecraft / 100) * (0.6 + c.aggr / 125)) {
        c.defendSide = behindClose.passSide;
        c.defendTimer = 1.6;
      }
    }

    // Mistake: runs wide.
    if (c.mistakeTimer > 0) {
      c.mistakeTimer -= dt;
      dTarget = clamp(dTarget + c.mistakeDir * 3.5, -hw, hw);
      vT *= 1 - c.mistakeLoss;
    }

    // Following and slipstream.
    if (ahead) {
      const inLane = Math.abs(aheadAcross) < CAR_WIDTH + 0.1;
      const straight = Math.abs(line.k[c.i]) < 1 / 200;
      if (straight && aheadAlong < 22 && aheadAlong > 4 && ahead.state === 'drive') vT *= 1 + this.k.slipstream;
      if (inLane && c.passSide === 0) {
        const gap = 4.8 + 0.12 * c.v + (elbows ? -0.9 : clean ? 0.7 : 0);
        vT = Math.min(vT, ahead.v + 0.7 * (aheadAlong - gap));
        c.stuckTimer = aheadAlong < 18 ? c.stuckTimer + dt : 0;
      } else if (inLane) {
        // Moving across to pass: don't drive into the back of them meanwhile
        // (elbows-out drivers leave less room, and sometimes make contact).
        vT = Math.min(vT, ahead.v + 0.9 * (aheadAlong - CAR_LENGTH - (elbows ? 0.1 : 0.8)));
      }
    } else c.stuckTimer = Math.max(0, c.stuckTimer - dt);

    c.boxed = leftLimit > -Infinity || rightLimit < Infinity;
    if (leftLimit <= rightLimit) {
      const free = dTarget;
      dTarget = clamp(dTarget, leftLimit, rightLimit);
      if (dTarget !== free) follow = false;
    }
    c.vT = Math.max(0, vT);
    c.dT = dTarget;
    c.ffT = (line.slope[c.i] * c.v) / Math.max(0.3, 1 - path.ks[c.i] * c.d);
    c.follow = follow;
  }

  private chooseSide(c: Car, across: number, hw: number): number {
    const line = this.line(c);
    const room = (side: number) => (side > 0 ? hw - (c.d + across) : c.d + across + hw);
    let side = 0;
    const corner = line.corners.find((k) => {
      const dist = (((k.entry - c.s) % line.path.length) + line.path.length) % line.path.length;
      return dist < 110;
    });
    const r = c.entry.driver.ratings;
    if (corner) {
      const dirt = line.dirt[line.path.indexAt(corner.apex)] === 1;
      const insideBias = (dirt ? 0.45 : 0.75) * (0.6 + r.racecraft / 250);
      side = this.rng() < insideBias ? corner.dir : -corner.dir;
    } else side = room(1) > room(-1) ? 1 : -1;
    if (room(side) < 2.7) side = -side;
    if (room(side) < 2.7) return 0;
    return side;
  }

  private wantsJoker(c: Car): boolean {
    const laps = this.setup.laps;
    if (c.lap >= laps) return true;
    const plan = c.entry.calls.joker;
    if (plan === 'early') return c.lap === 1;
    if (plan === 'mid') return c.lap >= Math.ceil(laps / 2);
    if (plan === 'late') return c.lap >= laps;
    // Reactive: stuck behind someone, or clear air behind, from lap 2.
    if (c.lap < 2) return false;
    const behindClear = !this.cars.some((o) => o !== c && this.racing(o) && c.progress - o.progress > 0 && c.progress - o.progress < 60);
    return c.stuckTimer > 6 || (behindClear && this.rng() < 0.5);
  }

  // --- Driving the bodies ----------------------------------------------------------

  /** Set this step's body velocity from the car's state. */
  private control(c: Car, dt: number) {
    c.stateT += dt;
    c.unsettleT = Math.max(0, c.unsettleT - dt);
    c.scrapeT = Math.max(0, c.scrapeT - dt);
    c.landedT = Math.max(0, c.landedT - dt);
    if (c.state === 'spin') return this.controlSpin(c, dt);
    if (c.state === 'recover') return this.controlRecover(c, dt);
    if (c.state === 'retired') return this.controlRetired(c, dt);

    const path = this.pathOf(c);
    const surface = this.surface(c);
    const dirt = surface !== 'asphalt';
    const ice = surface === 'ice';
    const grip = c.grip[surface] * this.ctx.track.tiltGrip(c.path, c.s);
    const { vT, dT } = c;

    // Longitudinal (no drive or brakes in the air).
    const held = this.t < this.startTime + c.reaction;
    if (held) {
      c.v = 0;
      c.dDot = 0;
    } else if (c.air) {
      // Keep the speed.
    } else if (c.v < vT) {
      const top = V_MAX * (dirt ? c.pace.dirt : c.pace.asphalt) * this.healthFactor(c);
      let a = 8.2 * (1 - Math.min(1, D.sqr(c.v / top))) * (ice ? 0.55 : dirt ? 0.82 : 1) * (1 - 0.7 * (1 - grip));
      if (this.t < this.startTime + 4) a *= c.launch;
      if (c.wheelspinT > 0 && this.t > this.startTime) c.wheelspinT -= dt;
      c.v = Math.min(vT, c.v + a * dt);
    } else {
      c.v = Math.max(vT, c.v - BRAKE[surface] * grip * 1.15 * dt);
    }

    // Lateral.
    if (!c.air && !held) {
      c.ffW = c.follow ? Math.min(1, c.ffW + 2.5 * dt) : Math.max(0, c.ffW - 5 * dt);
      const ffStep = clamp(c.ffT * c.ffW - c.ff, -45 * dt, 45 * dt);
      c.ff += ffStep;
      const maxLat = Math.min(3.4, 0.13 * c.v + 0.2);
      const want = c.ff + clamp((dT - c.d) * 1.6, -maxLat, maxLat);
      // Tyres hold a shove back harder than a driver moves over.
      const maxStep = (c.dDot * (want - c.dDot) < 0 ? 10 : 7) * dt + Math.abs(ffStep);
      c.dDot += clamp(want - c.dDot, -maxStep, maxStep);
      c.drift += (clamp(this.driftTarget(c) + this.snap(c, dt), -MAX_DRIFT, MAX_DRIFT) - c.drift) * Math.min(1, dt / 0.22);
    }

    // World velocity: speed v along the route's direction half a step ahead
    // (which follows the arc), plus the lateral move. At an offset inside a
    // corner the same speed covers more of the route: the shorter way round.
    // The projection in readBack measures the progress.
    const k = this.pathOf(c).sample(c.s, this.scratch).k;
    const f = Math.max(0.15, 1 - k * c.d);
    const q = this.routeSample(path, c.s + (0.5 * c.v * dt) / f);
    const vx = q.tx * c.v - q.tz * c.dDot;
    const vz = q.tz * c.v + q.tx * c.dDot;
    const heading = c.v > 0.5 ? D.atan2(vx, vz) : D.atan2(c.tx, c.tz);
    const yawRate = clamp(angDiff(heading + c.drift, c.yaw) / (dt * 4), -6, 6);
    this.command(c, vx, vz, yawRate);
  }

  /**
   * The drift angle the car is aiming for: a little in fast corners (more on
   * the dirt), and a proper slide with the tail out through tight ones, most of
   * all hairpins. It starts before the turn-in, so the car is already rotating
   * when it gets there. Less with a car alongside.
   */
  private driftTarget(c: Car): number {
    if (c.v < 4) return 0;
    const line = this.line(c);
    const i = line.path.indexAt(c.s + c.v * 0.3);
    const k = line.k[i];
    const ak = Math.abs(k);
    const surface = this.surface(c, i);
    const dirt = surface !== 'asphalt';
    const tilt = this.ctx.track.tiltGrip(c.path, line.path.ss[i]);
    const grip = c.grip[surface] * tilt;
    const load = clamp((c.v * c.v * ak) / (GRIP[surface] * grip * G * 0.8), 0, 1);
    const tight = clamp((ak - 1 / 30) / (1 / 14 - 1 / 30), 0, 1);
    const fast = (dirt ? this.k.dirtSlide : 0.08) * slip(this.slip.drift[surface], c.grip[surface]) * slip(OFF_CAMBER_SLIDE, Math.min(1, tilt));
    const full = Math.max(fast, this.k.hairpinDrift * (dirt ? 1.1 : 1) * (0.85 + (c.aggr / 100) * 0.3));
    // Right of travel is a smaller yaw, so a right-hander (k > 0) drifts to the negative side.
    return -Math.sign(k) * load * load * (fast + (full - fast) * tight) * (c.boxed ? 0.6 : 1);
  }

  /** The extra angle of a snap, and the speed it scrubs off. */
  private snap(c: Car, dt: number): number {
    if (c.snapT <= 0) return 0;
    c.snapT = Math.max(0, c.snapT - dt);
    c.v *= 1 - 0.05 * dt;
    return c.snapT > SNAP_BACK
      ? c.snapAngle * D.sin((Math.PI * (SNAP_OUT + SNAP_BACK - c.snapT)) / SNAP_OUT)
      : -0.4 * c.snapAngle * D.sin((Math.PI * (SNAP_BACK - c.snapT)) / SNAP_BACK);
  }

  private controlSpin(c: Car, dt: number) {
    const sp = D.hypot(c.vx, c.vz);
    const decel = (this.isDirt(c) ? 6 : 8) * c.grip[this.surface(c)] * dt;
    const f = sp > 0.01 ? Math.max(0, sp - decel) / sp : 0;
    c.spinRate *= D.exp(-dt * 1.5);
    this.command(c, c.vx * f, c.vz * f, c.spinRate);
    c.steer = clamp(-Math.sign(c.spinRate) * 0.5, -0.55, 0.55);
    c.slide = 0;
    if ((c.stateT > 1.0 && sp < 5 && Math.abs(c.spinRate) < 1.3) || c.stateT > 3.5) {
      c.state = 'recover';
      c.stateT = 0;
    }
  }

  private controlRecover(c: Car, dt: number) {
    const heading = D.atan2(c.tx, c.tz);
    const err = angDiff(heading, c.yaw);
    const yawRate = clamp(err / 0.3, -2.6, 2.6);
    const big = Math.abs(err) > 1.2;
    const vT = big ? 3 : Math.min(this.baseSpeed(c), 8 + 8 * c.stateT);
    const sp = D.hypot(c.vx, c.vz);
    const next = sp < vT ? Math.min(vT, sp + 5 * dt) : Math.max(vT, sp - 8 * dt);
    // Drive where the car points.
    const fx = D.sin(c.yaw);
    const fz = D.cos(c.yaw);
    this.command(c, fx * next, fz * next, yawRate);
    c.steer = clamp(yawRate * 0.25, -0.55, 0.55);
    c.slide *= 0.9;
    if (Math.abs(err) < 0.12 && c.stateT > 0.6) {
      c.state = 'drive';
      c.stateT = 0;
      c.v = Math.max(0, fx * next * c.tx + fz * next * c.tz);
      c.dDot = fx * next * -c.tz + fz * next * c.tx;
      c.passSide = 0;
    }
  }

  private controlRetired(c: Car, dt: number) {
    const sp = D.hypot(c.vx, c.vz);
    const next = Math.max(0, sp - 4 * dt);
    const hw = this.pathOf(c).width / 2 - 1.2;
    const side = c.d >= 0 ? 1 : -1;
    const lat = clamp((side * hw - c.d) * 0.8, -2, 2) * Math.min(1, sp / 4);
    const vx = next * c.tx - lat * c.tz;
    const vz = next * c.tz + lat * c.tx;
    const heading = next > 0.5 ? D.atan2(vx, vz) : c.yaw;
    this.command(c, vx, vz, clamp(angDiff(heading, c.yaw) / 0.2, -2, 2));
    c.steer *= 0.95;
    c.slide *= 0.95;
  }

  private startSpin(c: Car, rate: number) {
    c.state = 'spin';
    c.stateT = 0;
    c.spinRate = rate;
    c.drift = 0;
    c.snapT = 0;
    c.ff = 0;
    c.ffW = 0;
    c.passSide = 0;
    c.passTarget = -1;
    c.mistakeTimer = 0;
    c.defendTimer = 0;
  }

  // --- Reading the bodies back -------------------------------------------------------

  private readBack(c: Car, dt: number) {
    const track = this.ctx.track;
    let path = this.pathOf(c);
    let proj = path.project(c.x, c.z, c.s, 3);

    // Route changes.
    if (c.path === 'start' && proj.s >= path.length - 0.3) {
      c.path = 'main';
      path = this.pathOf(c);
      proj = path.project(c.x, c.z, track.startJoin.mainS, 20);
      c.s = proj.s;
      if (this.joinsPastLine) this.crossLine(c);
    } else if (c.path === 'joker' && proj.s >= path.length - 0.3) {
      c.path = 'main';
      path = this.pathOf(c);
      proj = path.project(c.x, c.z, track.jokerIn.mainS, 20);
      c.s = proj.s;
      c.jokerDone = true;
      c.rejoining = true;
      c.jokerChangeT = this.t;
      this.event('joker-out', [c.idx], this.positionOf(c.idx) + 1);
    } else if (c.path === 'main') {
      if (c.rejoining) {
        // The car can be a touch short of the merge when it changes route.
        const past = (((proj.s - track.jokerIn.mainS + 20) % this.lapLen) + this.lapLen) % this.lapLen;
        if (past > this.ctx.rejoin.length + 20) c.rejoining = false;
      }
      const prev = c.s;
      let ds = proj.s - prev;
      if (ds < -this.lapLen / 2) ds += this.lapLen;
      else if (ds > this.lapLen / 2) ds -= this.lapLen;
      c.s = proj.s;
      if (ds > 0 && prev + ds >= this.lapLen) this.crossLine(c);
      else if (ds < 0 && prev + ds < 0) {
        // Went back over the line (a spin): undo the lap until it comes forward again.
        if (c.lap > 0 && !c.finished) {
          c.lap--;
          c.backCross = true;
        }
      }
      const out = track.jokerOut.mainS;
      if (ds > 0 && !c.finished && !c.jokerDone && c.jokerLap === c.lap && prev < out && prev + ds >= out && c.state === 'drive') {
        proj = this.enterJoker(c);
        path = this.pathOf(c);
      } else if (ds > 0 && c.state === 'drive') {
        // Corner entries: chance of a mistake.
        const main = this.ctx.lines.main;
        for (const nc of main.corners) {
          if (prev < nc.entry && prev + ds >= nc.entry) {
            this.maybeMistake(c, nc.dir, this.surface(c, track.paths.main.indexAt(nc.entry)), track.tiltGrip('main', nc.apex));
            break;
          }
        }
      }
    } else c.s = proj.s;
    if (this.pushedIntoJoker(c, proj.lateral)) {
      proj = this.enterJoker(c, c.jokerDone ? 'again' : 'forced');
      path = this.pathOf(c);
    }
    c.d = proj.lateral;
    const p = path.sample(c.s);
    c.tx = p.tx;
    c.tz = p.tz;
    c.cx = p.x;
    c.cz = p.z;
    c.i = path.indexAt(c.s);
    if (dt > 0 && c.state === 'drive' && !(this.t < this.startTime + c.reaction)) {
      // The body's velocity is the truth: a shove stays a shove.
      c.v = Math.max(0, c.vx * c.tx + c.vz * c.tz);
      c.dDot = c.vx * -c.tz + c.vz * c.tx;
      // Jams: where the joker and the lap run side by side at a shallow angle,
      // cars can wedge against each other (each held inside its own road), or
      // each see the other as the car ahead and wait for it. Nothing in a race
      // stops a driving car for long otherwise, so after 1.5 s nearly stopped
      // the car ignores and passes through the others for 3 s.
      if (c.v < 1 && !c.finished) c.jamT += dt;
      else c.jamT = 0;
      if (c.jamT > 1.5) {
        c.jamT = 0;
        c.phaseT = 3;
      }
    }
    if (c.phaseT > 0) c.phaseT -= dt;

    // Road edges: barriers stop the car going wider, with a scrape.
    const hwHard = path.width / 2 - 0.75;
    const mouth = Math.abs(c.d) > hwHard ? this.jokerRoadAt(c) : null;
    if (Math.abs(c.d) > hwHard && c.state !== 'retired' && !(mouth && mouth.over <= 0)) {
      // The nearest edge: this road's, or the joker's where the two overlap.
      const useJoker = mouth !== null && mouth.over < Math.abs(c.d) - hwHard;
      const e = useJoker ? track.paths.joker.sample(mouth.s) : p;
      const side = Math.sign(useJoker ? mouth.lateral : c.d);
      const nd = side * (useJoker ? track.paths.joker.width / 2 - 0.75 : hwHard);
      const outward = side * (c.vx * -e.tz + c.vz * e.tx);
      // Straight back towards the centreline point it is beside. Using the smoothed
      // normal instead would shift it along the route, which on the inside of a
      // hairpin can undo a whole step's progress and pin the car there.
      const back = nd / (useJoker ? mouth.lateral : c.d);
      c.x = e.x + (c.x - e.x) * back;
      c.z = e.z + (c.z - e.z) * back;
      c.d = useJoker ? (c.x - p.x) * -p.tz + (c.z - p.z) * p.tx : nd;
      if (outward > 0) {
        c.dDot = c.state === 'drive' ? -side * 0.3 : c.dDot;
        if (!c.onWall) c.v *= 1 - Math.min(0.25, 0.03 * outward);
        else c.v = Math.max(0, c.v - 1.5 * dt);
        c.vx -= -e.tz * side * outward;
        c.vz -= e.tx * side * outward;
        if (outward > 1.5) c.scrapeT = 0.35;
        if (c.state === 'spin' && !c.onWall) c.spinRate *= 0.7;
      }
      c.onWall = true;
    } else c.onWall = false;

    this.vertical(c, dt);
    this.updateProgress(c);
  }

  /** Put a car on the joker route. note: 'forced' when it was shoved there, 'again' when it had already done its joker. */
  private enterJoker(c: Car, note?: 'forced' | 'again') {
    const proj = this.ctx.track.paths.joker.project(c.x, c.z, Math.max(0, c.s - this.ctx.track.jokerOut.mainS), 25);
    c.path = 'joker';
    c.s = proj.s;
    c.jokerLap = c.lap;
    c.jokerTakenLap ??= c.lap;
    c.jokerChangeT = this.t;
    if (note) c.passSide = 0;
    this.event('joker-in', [c.idx], c.lap, note);
    return proj;
  }

  /**
   * Has a car on the lap been pushed so far into the joker's entrance that it
   * can't get back? Then it has to take the joker. It is too far when it is a
   * couple of metres past the edge of the lap, or when the roads part before it
   * could move back across.
   */
  private pushedIntoJoker(c: Car, d: number): boolean {
    if (c.path !== 'main' || c.finished || c.state === 'retired' || c.lap < 1) return false;
    const { out } = this.mouths;
    const over = d * out.side - (this.pathOf(c).width / 2 - 0.75);
    if (over <= 0) return false;
    const past = c.s - this.ctx.track.jokerOut.mainS;
    if (past < 0 || past > out.len + 2) return false;
    const joker = this.ctx.track.paths.joker;
    if (joker.project(c.x, c.z, past, 25).dist > joker.width / 2 + 1) return false;
    return over > 2.5 || over / 2.5 > (out.len - past) / Math.max(4, c.v);
  }

  /**
   * For a car on the lap beside the joker's split or merge: where it is on the
   * joker's road, and how far past that road's edge (`over`, negative on the
   * road). The two roads are one there, with no barrier between them.
   */
  private jokerRoadAt(c: Car): { s: number; lateral: number; over: number } | null {
    if (c.path !== 'main') return null;
    const track = this.ctx.track;
    const joker = track.paths.joker;
    const { out, in: back } = this.mouths;
    const past = c.s - track.jokerOut.mainS;
    const before = track.jokerIn.mainS - c.s;
    let hint: number;
    if (past >= 0 && past <= out.len + 2 && c.d * out.side > 0) hint = past;
    else if (before >= 0 && before <= back.len + 2 && c.d * back.side > 0) hint = joker.length - before;
    else return null;
    const q = joker.project(c.x, c.z, hint, 25);
    return { s: q.s, lateral: q.lateral, over: q.dist - (joker.width / 2 - 0.75) };
  }

  /** Is the car on the run-up to (or over) one of the track's jumps? Only there can it fly. */
  private nearJump(c: Car): boolean {
    for (const j of this.jumps) {
      if (j.path !== c.path) continue;
      const L = this.pathOf(c).length;
      let ds = c.s - j.s;
      if (this.pathOf(c).closed) ds = ((((ds + L / 2) % L) + L) % L) - L / 2;
      if (ds > -25 && ds < 45) return true;
    }
    return false;
  }
  private readonly jumps: { path: PathId; s: number }[];

  /** Airtime and landings (the vertical dynamics). Visual height, pitch and roll are in visuals(). */
  private vertical(c: Car, dt: number) {
    if (dt === 0 || (!c.air && !this.nearJump(c))) return;
    const track = this.ctx.track;
    const lift = ROAD_LIFT[c.path];
    const h0 = track.heightOn(c.path, c.s, c.x, c.z);
    const ground = h0 + lift;
    const sp = D.hypot(c.vx, c.vz);
    const ux = sp > 0.5 ? c.vx / sp : D.sin(c.yaw);
    const uz = sp > 0.5 ? c.vz / sp : D.cos(c.yaw);
    const hF = track.heightOn(c.path, c.s, c.x + ux * 1.5, c.z + uz * 1.5);
    const hB = track.heightOn(c.path, c.s, c.x - ux * 1.5, c.z - uz * 1.5);
    const slope = (hF - hB) / 3;
    if (!c.air) {
      const curv = (hF - 2 * h0 + hB) / 2.25;
      // A car that fell short climbs out of the gap on its wheels.
      if (sp > 8 && sp * sp * curv < -G && c.state !== 'retired' && !this.inGap(c)) {
        c.air = true;
        c.airT = 0;
        c.y = ground;
        c.vy = sp * slope;
      }
    }
    if (c.air) {
      c.airT += dt;
      c.vy -= G * dt;
      c.y += c.vy * dt;
      if (c.y <= ground) {
        const impact = sp * slope - c.vy;
        c.air = false;
        c.y = ground;
        c.compV += Math.min(4, impact) * 0.55;
        if (c.airT > 0.3) this.land(c, impact);
      }
    }
  }

  /**
   * Visual-only state, updated when a frame is recorded: ground height,
   * suspension bounce, pitch, roll, the slide angle and front-wheel steer.
   * None of it feeds back into the race.
   */
  private visuals(c: Car, dt: number) {
    const track = this.ctx.track;
    const sp = D.hypot(c.vx, c.vz);
    const ux = sp > 0.5 ? c.vx / sp : D.sin(c.yaw);
    const uz = sp > 0.5 ? c.vz / sp : D.cos(c.yaw);
    const h0 = track.heightOn(c.path, c.s, c.x, c.z);
    if (!c.air) c.y = h0 + ROAD_LIFT[c.path];
    if (dt === 0) return;
    const slope = (track.heightOn(c.path, c.s, c.x + ux * 1.5, c.z + uz * 1.5) - track.heightOn(c.path, c.s, c.x - ux * 1.5, c.z - uz * 1.5)) / 3;

    // Suspension: a damped spring (compression in m), in two half steps for stability.
    for (let k = 0; k < 2; k++) {
      c.compV += (-70 * c.comp - 10 * c.compV) * (dt / 2);
      c.comp = clamp(c.comp + c.compV * (dt / 2), -0.08, 0.16);
    }
    // Pitch: the ground under the car, the trajectory in the air, a dip on landing.
    const pitchT = c.air ? D.atan2(c.vy, Math.max(4, sp)) * 0.75 : D.atan(slope) - c.comp * 0.6;
    c.pitch += (pitchT - c.pitch) * Math.min(1, dt / (c.air ? 0.35 : 0.08));
    // Roll: the ground's cross slope and a little body lean in corners.
    const lx = D.cos(c.yaw);
    const lz = -D.sin(c.yaw);
    const cross = (track.heightOn(c.path, c.s, c.x + lx, c.z + lz) - track.heightOn(c.path, c.s, c.x - lx, c.z - lz)) / 2;
    const lean = clamp(sp * c.yawRate * 0.006, -0.06, 0.06);
    const rollT = c.air ? c.roll * 0.98 : D.atan(cross) + (c.state === 'drive' ? lean : 0);
    c.roll += (rollT - c.roll) * Math.min(1, dt / 0.12);

    if (c.state !== 'drive') return;
    // On top of the drift: understeer in a mistake, wobbles when unsettled. The
    // front wheels steer into the corner, and against the slide.
    const kl = this.line(c).k[c.i];
    let slideT = 0;
    if (c.mistakeTimer > 0) slideT += c.mistakeDir * -0.25;
    if (c.unsettleT > 0) slideT += D.sin(this.t * 11) * 0.18 * c.unsettleT;
    if (c.puncture) slideT += D.sin(this.t * 7.3) * 0.04;
    c.slide += (slideT - c.slide) * Math.min(1, dt / 0.3);
    const yawFromLat = D.atan2(c.dDot, Math.max(2, c.v));
    c.steer = clamp(-D.atan(WHEELBASE * kl) - yawFromLat * 0.6 - (c.drift + c.slide) * 1.1, -0.55, 0.55);
  }

  private land(c: Car, impact: number) {
    c.landedT = 0.3;
    this.event('jump', [c.idx], c.airT);
    if (!this.racing(c)) return;
    if (this.inGap(c)) {
      // Fell short: a heavy landing on the far slope.
      const loss = c.v * (SHORT_LOSS + this.rng() * 0.1);
      c.v -= loss;
      c.unsettleT = 1.4;
      c.damage += 1;
      this.event('landing', [c.idx], loss);
      return;
    }
    const r = c.entry.driver.ratings;
    const sus = c.entry.calls.setup.suspension;
    const p = this.k.badLandingChance * clamp(impact / 4, 0.3, 2) * (1.4 - r.jumps / 100) * (1 + 0.4 * sus);
    if (this.rng() < p) {
      const loss = c.v * (0.1 + this.rng() * 0.15);
      c.v -= loss;
      c.unsettleT = 1.4;
      c.damage += 0.5;
      this.event('landing', [c.idx], loss);
    }
  }

  private maybeMistake(c: Car, dir: number, surface: SurfaceType, tilt: number) {
    if (c.finished || c.lap < 1) return;
    const dirt = surface !== 'asphalt';
    const grip = c.grip[surface];
    const r = c.entry.driver.ratings;
    const p = this.k.mistakeRate * (1.5 - r.consistency / 100) * (dirt ? 1.3 : 1) * (0.7 + (c.aggr / 100) * 0.6) * (c.passSide !== 0 ? 1.5 : 1) * slip(this.slip.mistakes, grip) * slip(OFF_CAMBER_MISTAKES, Math.min(1, tilt));
    if (this.rng() < p) {
      // On the dirt or a slippery road a mistake can become a spin.
      if ((dirt || grip < SLIPPERY) && this.rng() < this.k.mistakeSpinShare * (0.6 + c.aggr / 100) * slip(this.slip.spins, grip)) {
        this.startSpin(c, dir * (3 + this.rng() * 2));
        this.event('spin', [c.idx], c.lap, dirt ? 'on the dirt' : 'on the wet road');
        return;
      }
      c.mistakeLoss = this.k.mistakeSpeedLoss * (0.5 + this.rng() * 0.5);
      c.mistakeTimer = 1.8;
      c.mistakeDir = -dir;
      c.passSide = 0;
      this.event('mistake', [c.idx], c.lap, dirt ? 'wide on the dirt' : 'wide');
    } else if (this.slip.snaps > 0 && !c.boxed && this.rng() < this.slip.snaps * (1 - grip) * (0.6 + c.aggr / 125)) {
      // Very slippery: the tail steps out, and the driver catches it.
      c.snapT = SNAP_OUT + SNAP_BACK;
      c.snapAngle = -dir * (0.35 + this.rng() * 0.3);
    }
  }

  // --- Contact ---------------------------------------------------------------------

  /** Two cars started touching: work out who hit whom, how hard, and what it does. */
  private onContact(A: Car, B: Car) {
    if (!this.racing(A) || !this.racing(B)) return;
    const rx = B.x - A.x;
    const rz = B.z - A.z;
    const dist = D.hypot(rx, rz) || 1;
    const nx = rx / dist;
    const nz = rz / dist;
    // Velocities going into the step that made contact.
    const aToward = A.vx * nx + A.vz * nz;
    const bToward = -(B.vx * nx + B.vz * nz);
    const closing = aToward + bToward;
    const key = A.idx * 64 + B.idx;
    if ((this.contactCooldown.get(key) ?? -9) + 1.2 > this.t) return;
    this.contactCooldown.set(key, this.t);
    if (closing < this.k.contactMinClosing) return;

    const [hitter, victim] = aToward >= bToward ? [A, B] : [B, A];
    // Where the hitter struck the victim, in the victim's frame.
    const fx = D.sin(victim.yaw);
    const fz = D.cos(victim.yaw);
    const hx = hitter.x - victim.x;
    const hz = hitter.z - victim.z;
    const along = hx * fx + hz * fz;
    const across = hx * -fz + hz * fx;
    const kind = along < -CAR_LENGTH * 0.45 ? 'rear' : along > CAR_LENGTH * 0.45 ? 'front' : 'side';
    const punt = (kind === 'rear' && Math.abs(across) > 0.5) || (kind === 'side' && along < -0.8);
    this.event('contact', [hitter.idx, victim.idx], closing, punt ? 'punt' : kind);

    // Bumps cost time; both cars pick up damage.
    const sev = Math.min(1, closing / 6);
    hitter.v *= 1 - this.k.contactSpeedLoss * sev;
    victim.v *= 1 - this.k.contactSpeedLoss * 0.6 * sev;
    victim.unsettleT = Math.max(victim.unsettleT, 0.6 + sev);
    hitter.passSide = 0;
    hitter.damage += closing * 0.15;
    victim.damage += closing * 0.12;

    // A spin? Mostly when hit at the rear quarter.
    const vr = victim.entry.driver.ratings;
    const pSpin =
      this.k.spinChance *
      clamp((closing - 1.5) / 4, 0, 1.25) *
      (punt ? 1 : 0.25) *
      (0.6 + (hitter.aggr / 100) * 0.8) *
      (this.isDirt(victim) ? 1.3 : 1) *
      slip(this.slip.spins, victim.grip[this.surface(victim)]) *
      (1.2 - (vr.consistency / 100) * 0.4);
    const u = this.rng();
    if (victim.state === 'drive' && u < pSpin) {
      const dir = across > 0.1 ? -1 : across < -0.1 ? 1 : this.rng() < 0.5 ? -1 : 1;
      this.startSpin(victim, dir * (3.5 + this.rng() * 2.5));
      this.event('spin', [victim.idx, hitter.idx], victim.lap);
    } else if (hitter.state === 'drive' && u > 1 - pSpin * 0.12) {
      this.startSpin(hitter, (this.rng() < 0.5 ? -1 : 1) * (3 + this.rng() * 2));
      this.event('spin', [hitter.idx, victim.idx], hitter.lap);
    }

    // A puncture?
    const pPunc = this.k.contactPunctureChance * clamp(closing / 6, 0, 1.5);
    if (!victim.puncture && this.rng() < pPunc) this.fail(victim, 'puncture');
    else if (!hitter.puncture && this.rng() < pPunc * 0.5) this.fail(hitter, 'puncture');
  }

  // --- Failures ----------------------------------------------------------------------

  /** Once a second: the chance of a mechanical failure. */
  private failures() {
    const raceSeconds = this.setup.laps * 50;
    for (const c of this.cars) {
      if (!this.racing(c) || c.lap < 1) continue;
      const p = (this.k.failureRate + this.k.damageFailureFactor * c.damage) * (0.8 + (c.aggr / 100) * 0.4);
      // A car with a risk of 1 has exactly the races it had before there was one.
      const risk = c.entry.engineRisk ?? 1;
      const total = risk === 1 ? 1 : PUNCTURES + (1 - PUNCTURES) * risk;
      if (this.rng() >= (p * total) / raceSeconds) continue;
      let u = this.rng();
      if (risk !== 1) u = u * total < PUNCTURES ? u * total : PUNCTURES + (u * total - PUNCTURES) / risk;
      if (u < PUNCTURES && !c.puncture) this.fail(c, 'puncture');
      else if (u < 0.85 && !c.engine) this.fail(c, 'engine');
      else this.fail(c, 'retired');
    }
  }

  private fail(c: Car, kind: 'puncture' | 'engine' | 'retired') {
    if (kind === 'puncture') c.puncture = true;
    if (kind === 'engine') c.engine = true;
    if (kind === 'retired') {
      c.state = 'retired';
      c.stateT = 0;
      c.passSide = 0;
      this.ghost(c);
    }
    this.event('failure', [c.idx], c.lap, kind);
  }

  // --- Laps --------------------------------------------------------------------------

  private crossLine(c: Car) {
    if (c.backCross) {
      c.backCross = false;
      c.lap++;
      return;
    }
    if (c.lap === 0) {
      c.lap = 1;
      c.lapStart = this.startTime;
      return;
    }
    if (c.finished) return;
    const lapTime = this.t - c.lapStart;
    c.lapTimes.push(lapTime);
    c.lapStart = this.t;
    if (lapTime < this.bestLap) {
      this.bestLap = lapTime;
      if (c.lap > 1) this.event('fastest-lap', [c.idx], lapTime);
    }
    if (c.lap >= this.setup.laps) {
      c.finished = true;
      c.finishTime = this.t - this.startTime;
      c.passSide = 0;
      this.ghost(c);
      if (!c.jokerDone) {
        c.penalty += this.k.jokerMissPenalty;
        this.event('penalty', [c.idx], this.k.jokerMissPenalty, 'joker not taken');
      }
      this.event('finish', [c.idx], this.positionOf(c.idx) + 1);
    } else {
      c.lap++;
      c.lapFactor = this.newLapFactor(c);
      if (c === this.cars[this.order[0]]) this.event('lap', [c.idx], c.lap);
    }
  }

  private newLapFactor(c: Car): number {
    const r = c.entry.driver.ratings;
    const sigma = this.k.lapVariation * (0.5 + (1 - r.consistency / 100) * 1.5);
    // About normal: the sum of 12 uniforms (Irwin-Hall), no log or cos needed.
    let n = -6;
    for (let k = 0; k < 12; k++) n += this.rng();
    return 1 + Math.max(-3, Math.min(3, n)) * sigma;
  }

  // --- Bookkeeping -----------------------------------------------------------------

  /** The grid's own road joins the lap well after the line, so the first lap starts where it joins. */
  private get joinsPastLine(): boolean {
    const s = this.ctx.track.startJoin.mainS;
    return s > 20 && s < this.lapLen / 2;
  }

  private updateProgress(c: Car) {
    const track = this.ctx.track;
    const path = this.pathOf(c);
    let along: number;
    if (c.path === 'start') along = this.joinsPastLine ? c.s - path.length + track.startJoin.mainS : c.s - path.length - (this.lapLen - track.startJoin.mainS);
    else if (c.path === 'joker') along = track.jokerOut.mainS + (c.s / path.length) * track.jokerBypassedLength;
    else along = c.lap === 0 ? c.s - this.lapLen : c.s;
    c.progress = c.lap === 0 ? along : (c.lap - 1) * this.lapLen + along;
    if (c.finished) c.progress = Math.max(c.progress, this.setup.laps * this.lapLen);
    while (c.progress >= c.nextSplit * SPLIT_STEP && c.nextSplit < this.firstReach.length) {
      this.firstReach[c.nextSplit] = Math.min(this.firstReach[c.nextSplit], this.t);
      c.nextSplit++;
    }
  }

  private rank(c: Car): number {
    // Finished cars rank by finishing time, retired cars last; everyone else by distance.
    if (c.finished) return 1e9 - c.finishTime;
    if (c.state === 'retired') return -1e6 + c.progress;
    return c.progress;
  }

  /**
   * In, just out of, or lining up for the joker: position changes now come
   * from the route, not from racing, so they are not overtakes.
   */
  private jokerish(c: Car): boolean {
    if (c.path === 'joker' || this.t - c.jokerChangeT < 4) return true;
    if (c.path !== 'main' || c.jokerDone || c.jokerLap !== c.lap) return false;
    const toSplit = this.ctx.track.jokerOut.mainS - c.s;
    return toSplit >= 0 && toSplit < 40;
  }

  private updateOrder() {
    const prev = this.order;
    const next = [...prev].sort((a, b) => this.rank(this.cars[b]) - this.rank(this.cars[a]) || a - b);
    if (this.t > this.startTime + 3) {
      for (let pos = 0; pos < next.length; pos++) {
        const a = next[pos];
        const prevPos = prev.indexOf(a);
        if (prevPos <= pos) continue;
        // a moved up: everyone it moved past.
        for (let q = pos; q < prevPos; q++) {
          const b = prev[q];
          if (next.indexOf(b) <= pos) continue;
          const A = this.cars[a];
          const B = this.cars[b];
          if (!this.racing(A) || !this.racing(B)) continue;
          if (Math.abs(A.progress - B.progress) > 25) continue;
          if (this.pendingPasses.some((p) => p.a === a && p.b === b)) continue;
          this.pendingPasses.push({ a, b, t: this.t, joker: this.jokerish(A) || this.jokerish(B) });
        }
      }
    }
    this.order = next;
    // Confirm passes that held, with daylight between the cars; a pair only
    // produces another overtake when the confirmed order flips again.
    this.pendingPasses = this.pendingPasses.filter((p) => {
      const stillAhead = this.order.indexOf(p.a) < this.order.indexOf(p.b);
      if (!stillAhead) return false;
      const A = this.cars[p.a];
      const B = this.cars[p.b];
      if (this.t - p.t < 2.5 || A.progress - B.progress < CAR_LENGTH + 1) return this.t - p.t < 8;
      const lo = Math.min(p.a, p.b);
      const key = lo * 64 + Math.max(p.a, p.b);
      // Entry order is grid order, so at the start the lower index is ahead.
      const loAheadNow = p.a === lo;
      const loAheadBefore = this.pairAhead.get(key) ?? true;
      this.pairAhead.set(key, loAheadNow);
      if (loAheadBefore === loAheadNow) return false;
      // Order changed by the joker: remember the new order without an overtake.
      if (p.joker || this.jokerish(A) || this.jokerish(B)) return false;
      this.events.push({ t: p.t, type: 'overtake', cars: [p.a, p.b], value: this.order.indexOf(p.a) + 1 });
      return false;
    });

    // Leader changes that hold for 1.5 s.
    const lead = this.order[0];
    if (this.t > this.startTime + 2 && !this.cars[this.leaderIdx].finished) {
      if (lead !== this.leaderIdx) {
        if (lead !== this.leadCandidate) {
          this.leadCandidate = lead;
          this.leadSince = this.t;
        } else if (this.t - this.leadSince >= 1.5) {
          const A = this.cars[lead];
          const B = this.cars[this.leaderIdx];
          const viaJoker = Math.abs(A.jokerChangeT - this.leadSince) < 5 || Math.abs(B.jokerChangeT - this.leadSince) < 5 || A.path === 'joker' || B.path === 'joker';
          this.events.push({ t: this.leadSince, type: 'lead', cars: [lead, this.leaderIdx], value: A.lap, note: viaJoker ? 'joker' : undefined });
          this.leaderIdx = lead;
        }
      } else this.leadCandidate = lead;
    } else if (this.t <= this.startTime + 2) {
      this.leaderIdx = lead;
      this.leadCandidate = lead;
    }
  }

  private positionOf(idx: number): number {
    return this.order.indexOf(idx);
  }

  private event(type: RaceEvent['type'], cars: number[], value?: number, note?: string) {
    this.events.push({ t: this.t, type, cars, value, note });
  }

  private record(dt = SIM_DT * FRAME_EVERY) {
    for (const c of this.cars) {
      this.visuals(c, dt);
      const spinning = c.state === 'spin' || c.state === 'recover';
      const yaw = spinning || c.state === 'retired' ? c.yaw : c.yaw + c.slide;
      let flags = 0;
      if (c.path === 'joker') flags |= FLAG.onJoker;
      if (c.jokerDone) flags |= FLAG.jokerDone;
      if (c.finished) flags |= FLAG.finished;
      if (c.mistakeTimer > 0) flags |= FLAG.mistake;
      if (c.air) flags |= FLAG.airborne;
      if (c.puncture) flags |= FLAG.puncture;
      if (spinning) flags |= FLAG.spinning;
      if (c.state === 'retired') flags |= FLAG.retired;
      // No dust off ice or out of water: white spray, which the tyre smoke's puffs stand in for.
      const wet = this.inWater(c);
      const dirt = this.isDirt(c) && !this.isIce(c) && !wet;
      if (dirt) flags |= FLAG.dirt;
      const sp = D.hypot(c.vx, c.vz);
      const slide = c.state === 'drive' ? c.drift + c.slide : c.slide;
      if ((c.wheelspinT > 0 && this.t > this.startTime && sp > 0.2) || (!dirt && sp > 6 && (Math.abs(slide) > 0.12 || wet || c.state === 'spin'))) flags |= FLAG.tyreSmoke;
      if (c.scrapeT > 0) flags |= FLAG.scrape;
      if (c.landedT > 0) flags |= FLAG.landed;
      let smoke = c.damage > 2 ? Math.min(0.6, (c.damage - 2) / 8) : 0;
      if (c.engine) smoke = Math.max(smoke, 0.85);
      // Same order as F.
      this.frames.push(c.x, c.y - c.comp * 0.5, c.z, yaw, sp, c.steer, spinning ? 0 : slide, c.progress, c.lap, flags, c.pitch, c.roll, smoke);
    }
  }

  private timeline(endTime: number): RaceTimeline {
    const results: CarResult[] = this.cars.map((c) => ({
      car: c.idx,
      position: 0,
      finishTime: c.finished ? c.finishTime : null,
      penalty: c.penalty,
      totalTime: c.finished ? c.finishTime + c.penalty : null,
      lapTimes: c.lapTimes,
      bestLap: c.lapTimes.length ? Math.min(...c.lapTimes) : null,
      jokerLap: c.jokerTakenLap,
      gridPosition: c.idx + 1,
      status: c.finished ? 'finished' : 'dnf',
      note: c.state === 'retired' ? 'retired' : undefined,
    }));
    results.sort((a, b) => {
      if (a.totalTime !== null && b.totalTime !== null) return a.totalTime - b.totalTime || a.car - b.car;
      if (a.totalTime !== null) return -1;
      if (b.totalTime !== null) return 1;
      return this.cars[b.car].progress - this.cars[a.car].progress;
    });
    results.forEach((r, i) => (r.position = i + 1));
    for (const e of this.events) {
      if (e.type === 'contact' && e.value! >= HARD_HIT) (results.find((r) => r.car === e.cars[0])!.hits ??= []).push({ car: e.cars[1], speed: Math.round(e.value! * 10) / 10 });
    }
    this.events.sort((a, b) => a.t - b.t);
    const firstReach = Float32Array.from(this.firstReach.map((v) => (Number.isFinite(v) ? v : -1)));
    return {
      trackId: this.ctx.track.def.id,
      seed: this.setup.seed,
      laps: this.setup.laps,
      weather: this.setup.weather ?? 'dry',
      carCount: this.cars.length,
      frameDt: SIM_DT * FRAME_EVERY,
      frameCount: this.frames.length / (this.cars.length * FRAME_STRIDE),
      frames: Float32Array.from(this.frames),
      events: this.events,
      results,
      startTime: this.startTime,
      endTime,
      splitStep: SPLIT_STEP,
      firstReach,
    };
  }
}
