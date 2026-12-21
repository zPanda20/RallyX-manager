/**
 * The race simulation (scripted layer). Fixed 60 Hz steps, deterministic from
 * the seed and the entries: the only randomness is the seeded RNG, drawn in
 * a fixed order. It writes a RaceTimeline; the renderer only plays that back.
 *
 * Each car lives on a route (start spur, main lap or joker) at centreline
 * distance s and lateral offset d (m, right of the centreline). It follows the
 * racing line at a speed from the line's speed cap, its driver's ratings and
 * a per-lap variation, and leaves the line to follow, pass, defend, take the
 * joker or after a mistake. Contact here is a simple no-overlap rule with a
 * speed loss; the physics layer (milestone 3) replaces it.
 */
import { ROAD_LIFT, type Track } from '../track/track';
import type { TrackPath } from '../track/trackPath';
import type { PathId } from '../track/trackTypes';
import { BRAKE, V_MAX, buildRacingLine, type RacingLine } from './racingLine';
import { createRng } from './rng';
import {
  F,
  FLAG,
  FRAME_STRIDE,
  type CarResult,
  type DramaKnobs,
  type Entry,
  type RaceEvent,
  type RaceSetup,
  type RaceTimeline,
} from './types';

export const SIM_DT = 1 / 60;
const FRAME_EVERY = 2; // 30 Hz frames
const CAR_LENGTH = 4.25;
const CAR_WIDTH = 1.95;
const WHEELBASE = 2.55;
const SPLIT_STEP = 10;

interface Car {
  idx: number;
  entry: Entry;
  path: PathId;
  s: number;
  d: number;
  dDot: number;
  v: number;
  lap: number;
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
  reaction: number;
  launch: number;
  pace: { asphalt: number; dirt: number };
  lapFactor: number;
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
  /** This step's targets, set by decide(), used by integrate(). */
  vT: number;
  dT: number;
  slide: number;
  steer: number;
  // Cached each step.
  x: number;
  z: number;
  tx: number;
  tz: number;
  progress: number;
  nextSplit: number;
}

export interface SimContext {
  track: Track;
  lines: Record<PathId, RacingLine>;
}

/** Racing lines are the slow part of setup; build them once per track and reuse. */
export function createSimContext(track: Track): SimContext {
  return {
    track,
    lines: {
      main: buildRacingLine(track, 'main'),
      joker: buildRacingLine(track, 'joker'),
      start: buildRacingLine(track, 'start'),
    },
  };
}

export function simulateRace(ctx: SimContext, setup: RaceSetup, knobs: DramaKnobs): RaceTimeline {
  const sim = new RaceSim(ctx, setup, knobs);
  return sim.run();
}

export class RaceSim {
  readonly ctx: SimContext;
  readonly setup: RaceSetup;
  readonly k: DramaKnobs;
  private rng: () => number;
  private cars: Car[] = [];
  private t = 0;
  private step = 0;
  private readonly startTime: number;
  private events: RaceEvent[] = [];
  private frames: number[] = [];
  private firstReach: number[] = [];
  private bestLap = Infinity;
  private order: number[] = [];
  private pendingPasses: { a: number; b: number; t: number }[] = [];
  /** Confirmed order per pair (key lo*64+hi): true if the lower index is ahead. */
  private pairAhead = new Map<number, boolean>();
  private contactCooldown = new Map<number, number>();
  private readonly lapLen: number;

  constructor(ctx: SimContext, setup: RaceSetup, knobs: DramaKnobs) {
    this.ctx = ctx;
    this.setup = setup;
    this.k = knobs;
    this.rng = createRng(setup.seed);
    this.startTime = knobs.startHold;
    this.lapLen = ctx.track.paths.main.length;
    const slots = ctx.track.gridSlots();
    const spur = ctx.track.paths.start;
    setup.entries.forEach((entry, idx) => {
      const slot = slots[idx];
      if (!slot) throw new Error(`no grid slot for car ${idx}`);
      const p = spur.project(slot.x, slot.z);
      const r = entry.driver.ratings;
      const skill = (surface: number) => (1 - knobs.surfaceSkillWeight) * r.pace + knobs.surfaceSkillWeight * surface;
      const paceOf = (surface: number) => 1 + knobs.paceSpread * ((skill(surface) - 75) / 25);
      const car: Car = {
        idx,
        entry,
        path: 'start',
        s: p.s,
        d: p.lateral,
        dDot: 0,
        v: 0,
        lap: 0,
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
        reaction: knobs.reactionBase + (1 - r.starts / 100) * knobs.reactionSpread + this.rng() * knobs.reactionSpread * 0.6,
        launch: 1 - knobs.launchSpread * (1 - r.starts / 100) - this.rng() * knobs.launchSpread * 0.5,
        pace: { asphalt: paceOf(r.tarmac), dirt: paceOf(r.gravel) },
        lapFactor: 1,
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
        vT: 0,
        dT: 0,
        slide: 0,
        steer: 0,
        x: 0,
        z: 0,
        tx: 1,
        tz: 0,
        progress: 0,
        nextSplit: 0,
      };
      car.lapFactor = this.newLapFactor(car);
      this.cars.push(car);
    });
    this.order = this.cars.map((c) => c.idx);
    const marks = Math.ceil((setup.laps * this.lapLen) / SPLIT_STEP) + 2;
    this.firstReach = new Array(marks).fill(Infinity);
  }

  run(): RaceTimeline {
    const maxT = this.startTime + this.setup.laps * 120 + 60;
    let doneAt = -1;
    this.updateCaches();
    this.record();
    while (this.t < maxT) {
      this.tick();
      if (doneAt < 0 && this.cars.every((c) => c.finished)) doneAt = this.t;
      if (doneAt >= 0 && this.t > doneAt + 4) break;
    }
    return this.timeline(doneAt >= 0 ? doneAt : this.t);
  }

  // --- One fixed step --------------------------------------------------------------

  private tick() {
    const dt = SIM_DT;
    this.t += dt;
    this.step++;
    if (this.step === Math.round(this.startTime / dt)) this.event('lights-out', []);

    for (const c of this.cars) this.decide(c, dt);
    for (const c of this.cars) this.integrate(c, dt);
    this.updateCaches();
    this.resolveContacts();
    this.updateCaches();
    this.updateOrder();
    if (this.step % FRAME_EVERY === 0) this.record();
  }

  private line(c: Car): RacingLine {
    return this.ctx.lines[c.path];
  }

  private pathOf(c: Car): TrackPath {
    return this.ctx.track.paths[c.path];
  }

  /** Free-running target speed at the car's place: the line's cap and the driver's pace. */
  private baseSpeed(c: Car): number {
    const line = this.line(c);
    const i = this.pathOf(c).indexAt(c.s);
    const dirt = line.dirt[i] === 1;
    let v = line.vCap[i] * (dirt ? c.pace.dirt : c.pace.asphalt) * c.lapFactor;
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

    // Default lateral target: the line a little ahead.
    const look = path.indexAt(c.s + Math.max(4, c.v * 0.35));
    let dTarget = line.d[look];

    // Joker: decide on the approach, keep left before the split.
    const track = this.ctx.track;
    if (c.path === 'main' && !c.jokerDone && !c.finished && c.lap >= 1) {
      const toSplit = (((track.jokerOut.mainS - c.s) % this.lapLen) + this.lapLen) % this.lapLen;
      if (toSplit < 160 && c.jokerDecidedLap !== c.lap) {
        c.jokerDecidedLap = c.lap;
        c.jokerLap = this.wantsJoker(c) ? c.lap : null;
      }
      if (c.jokerLap === c.lap && toSplit < 90) dTarget = -2.5;
    }

    // Car ahead in my lane.
    let ahead: Car | null = null;
    let aheadAlong = Infinity;
    let aheadAcross = 0;
    let behindClose: Car | null = null;
    let rightLimit = Infinity;
    let leftLimit = -Infinity;
    for (const o of this.cars) {
      if (o === c || o.finished || c.finished) continue;
      const rx = o.x - c.x;
      const rz = o.z - c.z;
      if (rx * rx + rz * rz > 45 * 45) continue;
      const along = rx * c.tx + rz * c.tz;
      const across = rx * -c.tz + rz * c.tx;
      if (along > 0 && along < aheadAlong && Math.abs(across) < CAR_WIDTH + 0.25) {
        ahead = o;
        aheadAlong = along;
        aheadAcross = across;
      }
      if (along < 0 && along > -12 && Math.abs(across) < 3 && o.passSide !== 0 && o.passTarget === c.idx) behindClose = o;
      // Alongside: don't steer into them.
      if (Math.abs(along) < CAR_LENGTH + 1.2 && Math.abs(across) >= CAR_WIDTH - 0.2 && Math.abs(across) < 5) {
        if (across > 0) rightLimit = Math.min(rightLimit, c.d + across - CAR_WIDTH - 0.3);
        else leftLimit = Math.max(leftLimit, c.d + across + CAR_WIDTH + 0.3);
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
      if (along < -CAR_LENGTH - 1 || along > 40 || c.passTimer <= 0 || tgt.finished) {
        c.passSide = 0;
        c.passTarget = -1;
      } else {
        const want = c.d + across + c.passSide * 2.7;
        if (Math.abs(want) > hw + 0.2) {
          // Squeezed out (the other car covered that side): give up for now.
          c.passSide = 0;
          c.passTarget = -1;
        } else dTarget = Math.max(-hw, Math.min(hw, want));
      }
    } else if (ahead && aheadAlong < 20 && !c.finished && this.t > this.startTime + 1.5) {
      const r = c.entry.driver.ratings;
      const faster = vT > ahead.v + 0.4 || aheadAlong < 8;
      const p = this.k.overtakeAttemptPerSecond * dt * (0.4 + r.racecraft / 100) * (0.5 + r.aggression / 100);
      if (faster && this.rng() < p) {
        const side = this.chooseSide(c, ahead, aheadAcross, hw);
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
      dTarget = Math.max(-hw, Math.min(hw, line.d[look] + c.defendSide * 2.4));
    } else if (behindClose && c.defendCooldown <= 0) {
      c.defendCooldown = 4;
      const r = c.entry.driver.ratings;
      if (this.rng() < this.k.defendChance * (0.5 + r.racecraft / 100)) {
        c.defendSide = behindClose.passSide;
        c.defendTimer = 1.6;
      }
    }

    // Mistake: runs wide.
    if (c.mistakeTimer > 0) {
      c.mistakeTimer -= dt;
      dTarget = Math.max(-hw, Math.min(hw, dTarget + c.mistakeDir * 3.5));
      vT *= 1 - c.mistakeLoss;
    }

    // Following and slipstream.
    if (ahead) {
      const inLane = Math.abs(aheadAcross) < CAR_WIDTH + 0.1;
      const straight = Math.abs(line.k[path.indexAt(c.s)]) < 1 / 200;
      if (straight && aheadAlong < 22 && aheadAlong > 4) vT *= 1 + this.k.slipstream;
      if (inLane && c.passSide === 0) {
        const gap = 4.8 + 0.12 * c.v;
        vT = Math.min(vT, ahead.v + 0.7 * (aheadAlong - gap));
        c.stuckTimer = aheadAlong < 18 ? c.stuckTimer + dt : 0;
      } else if (inLane) {
        // Moving across to pass: don't drive into the back of them meanwhile.
        vT = Math.min(vT, ahead.v + 0.9 * (aheadAlong - CAR_LENGTH - 0.8));
      }
    } else c.stuckTimer = Math.max(0, c.stuckTimer - dt);

    if (leftLimit <= rightLimit) dTarget = Math.max(leftLimit, Math.min(rightLimit, dTarget));
    c.vT = Math.max(0, vT);
    c.dT = dTarget;
  }

  private chooseSide(c: Car, ahead: Car, across: number, hw: number): number {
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
    void ahead;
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
    const behindClear = !this.cars.some((o) => o !== c && !o.finished && c.progress - o.progress > 0 && c.progress - o.progress < 60);
    return c.stuckTimer > 6 || (behindClear && this.rng() < 0.5);
  }

  private integrate(c: Car, dt: number) {
    const { vT, dT } = c;
    const path = this.pathOf(c);
    const line = this.line(c);
    const i = path.indexAt(c.s);
    const dirt = line.dirt[i] === 1;

    // Longitudinal.
    if (this.t < this.startTime + c.reaction) {
      c.v = 0;
    } else if (c.v < vT) {
      const top = V_MAX * (dirt ? c.pace.dirt : c.pace.asphalt);
      let a = 8.2 * (1 - Math.min(1, (c.v / top) ** 2)) * (dirt ? 0.82 : 1);
      if (this.t < this.startTime + 4) a *= c.launch;
      c.v = Math.min(vT, c.v + a * dt);
    } else {
      c.v = Math.max(vT, c.v - (dirt ? BRAKE.dirt : BRAKE.asphalt) * 1.15 * dt);
    }

    // Lateral.
    const hw = path.width / 2 - 1.0;
    const maxLat = Math.min(3.4, 0.13 * c.v + 0.2);
    const want = Math.max(-maxLat, Math.min(maxLat, (dT - c.d) * 1.6));
    const dd = want - c.dDot;
    c.dDot += Math.max(-7 * dt, Math.min(7 * dt, dd));
    c.d = Math.max(-hw, Math.min(hw, c.d + c.dDot * dt));

    // Along the route (an offset inside a corner is a shorter way round).
    const kc = path.ks[i];
    const ds = (c.v * dt) / Math.max(0.35, 1 - kc * c.d);
    this.advance(c, ds);

    // Visuals: slide into corners (more on dirt), steering with countersteer.
    const kl = line.k[path.indexAt(c.s)];
    const latAcc = c.v * c.v * Math.abs(kl);
    let slideT = Math.max(0, Math.min(1, (latAcc - 5) / 8)) * (dirt ? 0.3 : 0.1) * Math.sign(kl);
    if (c.mistakeTimer > 0) slideT += c.mistakeDir * -0.25;
    c.slide += (slideT - c.slide) * Math.min(1, dt / 0.3);
    const yawRate = Math.atan2(c.dDot, Math.max(2, c.v));
    c.steer = Math.max(-0.55, Math.min(0.55, -Math.atan(WHEELBASE * kl) - yawRate * 0.6 + c.slide * 1.1));
  }

  /** Move a car along its route, handling the start spur, laps and the joker. */
  private advance(c: Car, ds: number) {
    const track = this.ctx.track;
    const prev = c.s;
    c.s += ds;
    if (c.path === 'start') {
      const spur = track.paths.start;
      if (c.s >= spur.length) {
        c.path = 'main';
        c.s = track.startJoin.mainS + (c.s - spur.length);
        if (c.s >= this.lapLen) {
          c.s -= this.lapLen;
          this.crossLine(c);
        }
      }
      return;
    }
    if (c.path === 'joker') {
      const joker = track.paths.joker;
      if (c.s >= joker.length) {
        c.path = 'main';
        c.s = track.jokerIn.mainS + (c.s - joker.length);
        c.jokerDone = true;
        c.jokerChangeT = this.t;
        this.event('joker-out', [c.idx], this.positionOf(c.idx) + 1);
      }
      return;
    }
    // Main lap.
    if (c.s >= this.lapLen) {
      c.s -= this.lapLen;
      this.crossLine(c);
    }
    const out = track.jokerOut.mainS;
    if (!c.finished && !c.jokerDone && c.jokerLap === c.lap && prev < out && c.s >= out) {
      c.path = 'joker';
      c.s = c.s - out;
      c.jokerTakenLap = c.lap;
      c.jokerChangeT = this.t;
      this.event('joker-in', [c.idx], c.lap);
    }
    // Corner entries: chance of a mistake.
    if (c.s > prev) {
      const main = this.ctx.lines.main;
      for (const nc of main.corners) {
        if (prev < nc.entry && c.s >= nc.entry) {
          this.maybeMistake(c, nc.dir, main.dirt[track.paths.main.indexAt(nc.entry)] === 1);
          break;
        }
      }
    }
  }

  private maybeMistake(c: Car, dir: number, dirt: boolean) {
    if (c.finished || c.lap < 1) return;
    const r = c.entry.driver.ratings;
    const p =
      this.k.mistakeRate * (1.5 - r.consistency / 100) * (dirt ? 1.3 : 1) * (0.7 + (r.aggression / 100) * 0.6) * (c.passSide !== 0 ? 1.5 : 1);
    if (this.rng() < p) {
      c.mistakeLoss = this.k.mistakeSpeedLoss * (0.5 + this.rng() * 0.5);
      c.mistakeTimer = 1.8;
      c.mistakeDir = -dir;
      c.passSide = 0;
      this.event('mistake', [c.idx], c.lap, dirt ? 'wide on the dirt' : 'wide');
    }
  }

  private crossLine(c: Car) {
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
      if (!c.jokerDone) {
        c.penalty += this.k.jokerMissPenalty;
        this.event('penalty', [c.idx], this.k.jokerMissPenalty, 'joker not taken');
      }
      this.event('finish', [c.idx], this.positionOf(c.idx) + 1);
    } else {
      c.lap++;
      c.lapFactor = this.newLapFactor(c);
      if (c === this.leader()) this.event('lap', [c.idx], c.lap);
    }
  }

  private newLapFactor(c: Car): number {
    const r = c.entry.driver.ratings;
    const sigma = this.k.lapVariation * (0.5 + (1 - r.consistency / 100) * 1.5);
    // Box-Muller from the seeded stream.
    const u = Math.max(1e-9, this.rng());
    const v = this.rng();
    const n = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    return 1 + Math.max(-3, Math.min(3, n)) * sigma;
  }

  // --- Contact (simple no-overlap rule until the physics layer) --------------------

  private resolveContacts() {
    const n = this.cars.length;
    for (let a = 0; a < n; a++) {
      for (let b = a + 1; b < n; b++) {
        const A = this.cars[a];
        const B = this.cars[b];
        if (A.finished || B.finished) continue;
        const rx = B.x - A.x;
        const rz = B.z - A.z;
        if (rx * rx + rz * rz > 36) continue;
        const along = rx * A.tx + rz * A.tz;
        const across = rx * -A.tz + rz * A.tx;
        if (Math.abs(along) >= CAR_LENGTH || Math.abs(across) >= CAR_WIDTH) continue;
        const key = a * 64 + b;
        const cool = (this.contactCooldown.get(key) ?? -9) + 1.5 < this.t;
        if (Math.abs(along) < CAR_LENGTH * 0.7) {
          // Side by side: lean on each other.
          const overlap = CAR_WIDTH - Math.abs(across);
          const side = Math.sign(across) || 1;
          const nDot = A.tx * B.tx + A.tz * B.tz >= 0 ? 1 : -1;
          A.d -= side * overlap * 0.5;
          B.d += side * nDot * overlap * 0.5;
          const closing = Math.abs(A.dDot - B.dDot * nDot);
          if (closing > 1.2 && cool) {
            this.contactCooldown.set(key, this.t);
            A.v *= 0.97;
            B.v *= 0.97;
            A.dDot *= 0.3;
            B.dDot *= 0.3;
            this.event('contact', along >= 0 ? [a, b] : [b, a], closing, 'side');
          }
        } else {
          // Nose to tail.
          const [rear, front] = along > 0 ? [A, B] : [B, A];
          const closing = rear.v - front.v;
          if (closing > this.k.contactMinClosing && cool) {
            this.contactCooldown.set(key, this.t);
            rear.v = front.v * (1 - this.k.contactSpeedLoss);
            front.v *= 1 - this.k.contactSpeedLoss * 0.3;
            front.slide += (this.rng() - 0.5) * 0.5;
            rear.passSide = 0;
            this.event('contact', [rear.idx, front.idx], closing, 'rear');
          } else rear.v = Math.min(rear.v, front.v);
          if (rear.path === front.path) {
            const push = CAR_LENGTH - Math.abs(along);
            rear.s = this.pathOf(rear).wrap(rear.s - push);
          }
        }
        const hwA = this.pathOf(A).width / 2 - 1.0;
        const hwB = this.pathOf(B).width / 2 - 1.0;
        A.d = Math.max(-hwA, Math.min(hwA, A.d));
        B.d = Math.max(-hwB, Math.min(hwB, B.d));
      }
    }
  }

  // --- Bookkeeping -----------------------------------------------------------------

  private updateCaches() {
    const track = this.ctx.track;
    for (const c of this.cars) {
      const path = this.pathOf(c);
      const p = path.sample(c.s);
      c.tx = p.tx;
      c.tz = p.tz;
      c.x = p.x - p.tz * c.d;
      c.z = p.z + p.tx * c.d;
      // Race distance.
      let along: number;
      if (c.path === 'start') along = c.s - path.length - (this.lapLen - track.startJoin.mainS);
      else if (c.path === 'joker') along = track.jokerOut.mainS + (c.s / path.length) * track.jokerBypassedLength;
      else along = c.lap === 0 ? c.s - this.lapLen : c.s;
      c.progress = c.lap === 0 ? along : (c.lap - 1) * this.lapLen + along;
      if (c.finished) c.progress = Math.max(c.progress, this.setup.laps * this.lapLen);
      while (c.progress >= c.nextSplit * SPLIT_STEP && c.nextSplit < this.firstReach.length) {
        this.firstReach[c.nextSplit] = Math.min(this.firstReach[c.nextSplit], this.t);
        c.nextSplit++;
      }
    }
  }

  private rank(c: Car): number {
    // Finished cars rank by finishing time; everyone else by distance.
    return c.finished ? 1e9 - c.finishTime : c.progress;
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
          if (A.finished || B.finished) continue;
          const jokerish = A.path === 'joker' || B.path === 'joker' || this.t - A.jokerChangeT < 4 || this.t - B.jokerChangeT < 4;
          if (jokerish || Math.abs(A.progress - B.progress) > 25) continue;
          if (this.pendingPasses.some((p) => p.a === a && p.b === b)) continue;
          this.pendingPasses.push({ a, b, t: this.t });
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
      this.events.push({ t: p.t, type: 'overtake', cars: [p.a, p.b], value: this.order.indexOf(p.a) + 1 });
      return false;
    });
  }

  private positionOf(idx: number): number {
    return this.order.indexOf(idx);
  }

  private leader(): Car {
    return this.cars[this.order[0]];
  }

  private event(type: RaceEvent['type'], cars: number[], value?: number, note?: string) {
    this.events.push({ t: this.t, type, cars, value, note });
  }

  private record() {
    const track = this.ctx.track;
    for (const c of this.cars) {
      const y = track.heightAt(c.x, c.z) + ROAD_LIFT[c.path];
      const yawOff = Math.atan2(c.dDot, Math.max(2, c.v)) + c.slide;
      const cs = Math.cos(yawOff);
      const sn = Math.sin(yawOff);
      // Rotate the tangent towards the right by yawOff.
      const fx = c.tx * cs - c.tz * sn;
      const fz = c.tz * cs + c.tx * sn;
      let flags = 0;
      if (c.path === 'joker') flags |= FLAG.onJoker;
      if (c.jokerDone) flags |= FLAG.jokerDone;
      if (c.finished) flags |= FLAG.finished;
      if (c.mistakeTimer > 0) flags |= FLAG.mistake;
      const row = new Array<number>(FRAME_STRIDE);
      row[F.x] = c.x;
      row[F.y] = y;
      row[F.z] = c.z;
      row[F.yaw] = Math.atan2(fx, fz);
      row[F.speed] = c.v;
      row[F.steer] = c.steer;
      row[F.slide] = c.slide;
      row[F.progress] = c.progress;
      row[F.lap] = c.lap;
      row[F.flags] = flags;
      for (const v of row) this.frames.push(v);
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
    }));
    results.sort((a, b) => {
      if (a.totalTime !== null && b.totalTime !== null) return a.totalTime - b.totalTime || a.car - b.car;
      if (a.totalTime !== null) return -1;
      if (b.totalTime !== null) return 1;
      return this.cars[b.car].progress - this.cars[a.car].progress;
    });
    results.forEach((r, i) => (r.position = i + 1));
    this.events.sort((a, b) => a.t - b.t);
    const firstReach = Float32Array.from(this.firstReach.map((v) => (Number.isFinite(v) ? v : -1)));
    return {
      trackId: this.ctx.track.def.id,
      seed: this.setup.seed,
      laps: this.setup.laps,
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
