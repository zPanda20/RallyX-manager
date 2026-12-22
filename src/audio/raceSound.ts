/**
 * Turns a moment of the race, seen from the broadcast camera, into what the
 * mixer needs: how every engine runs, what is under each car, and how loud,
 * how far left or right and how muffled it is from here. No browser code.
 */
import { sampleCar, type CarSample } from '../sim/timelineReader';
import { FLAG, type Entry, type RaceEvent, type RaceTimeline } from '../sim/types';
import type { Track } from '../track/track';
import { DriveTrace, type EngineState } from './driveTrace';
import { Ground } from './ground';
import { C, CAR_STRIDE, type MixerMessage } from './synth/protocol';

export interface Listener {
  x: number;
  y: number;
  z: number;
  /** The way the camera looks (unit vector). */
  fx: number;
  fy: number;
  fz: number;
  /** Vertical field of view (degrees): a long lens brings the sound closer too. */
  fov: number;
}

const SOUND_SPEED = 343;
/** Cars this close (m) are at full volume. */
const NEAR = 7;
/** Cars fade a little slower than in real life, so a pack behind the leader is still there. */
const FALLOFF = 1.35;
/** Everyone but the car in the picture is turned down to this. */
const OTHERS = 0.62;
/** The camera moved further than this in one frame (m/s): it cut, it didn't fly. */
const CUT_SPEED = 150;
/** Passing cars bend their pitch a bit more than real. */
const DOPPLER = 1.35;

export class RaceSound {
  private readonly ground: Ground;
  private readonly stands: { x: number; z: number; size: number }[] = [];
  private tl: RaceTimeline | null = null;
  private drive: DriveTrace | null = null;
  private readonly s = {} as CarSample;
  private readonly e = {} as EngineState;
  private readonly ear: Listener = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 1, fov: 50 };
  private vx = 0;
  private vy = 0;
  private vz = 0;

  constructor(
    track: Track,
    private readonly send: (m: MixerMessage) => void,
  ) {
    this.ground = new Ground(track);
    // Stands and crowd banks, a spot about every 20 m along them.
    for (const tag of track.def.scenery) {
      if (tag.type !== 'grandstand' && tag.type !== 'crowd') continue;
      const path = track.paths[tag.path as keyof Track['paths']];
      if (!path) continue;
      const { from, to } = tag as unknown as { from: number; to: number };
      const n = Math.max(1, Math.round((to - from) / 20));
      for (let i = 0; i < n; i++) {
        const p = path.sample(from + ((i + 0.5) * (to - from)) / n);
        this.stands.push({ x: p.x, z: p.z, size: tag.type === 'grandstand' ? 1 : 0.7 });
      }
    }
  }

  setRace(tl: RaceTimeline, entries: Entry[]) {
    this.tl = tl;
    this.drive = new DriveTrace(tl);
    this.send({ type: 'grid', engines: entries.map((e) => engineOf(e.driver.team)) });
  }

  quiet() {
    this.send({ type: 'quiet' });
  }

  /**
   * One frame.
   * @param passed race seconds since the last frame; sounds of events in them are played
   * @param dt real seconds since the last frame
   * @param rate how fast the race plays (slow motion is below 1)
   */
  update(t: number, passed: number, dt: number, rate: number, car: number, ear: Listener) {
    const { tl, drive } = this;
    if (!tl || !drive) return;
    this.move(ear, dt);
    // Slow motion sounds deep, but not so deep that nothing is left.
    const slow = rate < 1 ? rate ** 0.5 : 1;
    const cars = new Float32Array(tl.carCount * CAR_STRIDE);
    // The mix follows the picture: a far-off camera listens harder.
    const on = sampleCar(tl, t, car, this.s);
    const near = Math.max(NEAR, this.distance(on.x, on.y, on.z) * this.lens() * 0.75);
    for (let i = 0; i < tl.carCount; i++) {
      const o = i * CAR_STRIDE;
      const s = sampleCar(tl, t, i, this.s);
      const e = drive.at(t, i, this.e);
      const h = this.hear(s.x, s.y, s.z, near);
      const course = s.yaw - s.slide;
      const away = (Math.sin(course) * s.speed - this.vx) * h.dx + (Math.cos(course) * s.speed - this.vz) * h.dz - this.vy * h.dy;
      cars[o + C.rpm] = e.rpm;
      cars[o + C.load] = e.load;
      cars[o + C.ignition] = e.ignition;
      cars[o + C.limiter] = e.limiter;
      cars[o + C.misfire] = e.misfire;
      cars[o + C.gear] = e.gear;
      cars[o + C.speed] = s.speed;
      cars[o + C.slip] = Math.min(1, Math.abs(s.slide) * 1.9 + (s.flags & FLAG.tyreSmoke ? 0.15 : 0) + (s.flags & FLAG.spinning ? 0.4 : 0));
      cars[o + C.material] = this.ground.under(s, tl.weather);
      cars[o + C.scrape] = s.flags & FLAG.scrape ? 1 : 0;
      cars[o + C.puncture] = s.flags & FLAG.puncture ? 1 : 0;
      cars[o + C.gain] = h.gain * (i === car ? 1 : OTHERS);
      cars[o + C.pan] = h.pan;
      cars[o + C.cutoff] = h.cutoff;
      cars[o + C.pitch] = slow / Math.max(0.6, Math.min(1.5, 1 + (away * DOPPLER) / SOUND_SPEED));
      // Facing the same way as we look at it: we see its tailpipe.
      cars[o + C.behind] = Math.sin(s.yaw) * h.dx + Math.cos(s.yaw) * h.dz;
    }
    let crowd = 0;
    let pan = 0;
    for (const p of this.stands) {
      const h = this.hear(p.x, 2, p.z, 22);
      const g = h.gain * p.size;
      pan += h.pan * g;
      crowd += g;
    }
    this.send({ type: 'frame', cars, crowd: Math.min(1, 0.12 + crowd * 0.35), crowdPan: crowd > 0 ? pan / crowd : 0, rain: tl.weather === 'wet' ? 1 : 0, pace: Math.min(1, rate) });
    if (passed > 0) for (const ev of tl.events) if (ev.t > t - passed && ev.t <= t) this.event(ev, t, near, slow);
  }

  private event(ev: RaceEvent, t: number, near: number, pitch: number) {
    const car = ev.cars[0];
    if (car === undefined && ev.type !== 'lights-out') return;
    const v = ev.value ?? 0;
    const hit = (kind: 'crash' | 'landing', force: number, loud: number) => {
      const s = sampleCar(this.tl!, t, car, this.s);
      const h = this.hear(s.x, s.y, s.z, near);
      this.send({ type: 'hit', kind, force, gain: h.gain * loud, pan: h.pan, cutoff: h.cutoff, pitch });
    };
    if (ev.type === 'contact') {
      // Closing speeds run from 1.2 m/s (a rub) to about 7 (a big one).
      const force = Math.max(0, Math.min(1, (v - 1) / 5.5)) ** 0.7;
      hit('crash', force, 0.5 + 0.7 * force);
      if (force > 0.45) this.cheer(0.35 + 0.4 * force);
    } else if (ev.type === 'jump') hit('landing', Math.min(0.45, v * 0.45), 0.13 + 0.2 * v);
    else if (ev.type === 'landing') {
      hit('landing', 0.6 + Math.min(0.4, v / 15), 0.7);
      this.cheer(0.45);
    } else if (ev.type === 'spin') this.cheer(0.7);
    else if (ev.type === 'lead') this.cheer(0.7);
    else if (ev.type === 'overtake') this.cheer(v <= 3 ? 0.4 : 0.2);
    else if (ev.type === 'lights-out') this.cheer(0.8);
    else if (ev.type === 'finish' && v <= 3) this.cheer(v === 1 ? 1 : 0.6);
  }

  private cheer(amount: number) {
    this.send({ type: 'cheer', amount });
  }

  private move(ear: Listener, dt: number) {
    const e = this.ear;
    if (dt > 0) {
      const vx = (ear.x - e.x) / dt;
      const vy = (ear.y - e.y) / dt;
      const vz = (ear.z - e.z) / dt;
      const cut = Math.hypot(vx, vy, vz) > CUT_SPEED;
      const k = 1 - Math.exp(-dt / 0.08);
      this.vx = cut ? 0 : this.vx + (vx - this.vx) * k;
      this.vy = cut ? 0 : this.vy + (vy - this.vy) * k;
      this.vz = cut ? 0 : this.vz + (vz - this.vz) * k;
    }
    Object.assign(e, ear);
  }

  private distance(x: number, y: number, z: number) {
    return Math.hypot(x - this.ear.x, y - this.ear.y, z - this.ear.z);
  }

  private lens() {
    return Math.max(0.35, Math.min(1, Math.tan((this.ear.fov * Math.PI) / 360) / Math.tan((50 * Math.PI) / 360)));
  }

  /** How something at (x, y, z) reaches the camera. (dx, dy, dz) points from the camera to it. */
  private hear(x: number, y: number, z: number, near: number) {
    const { ear } = this;
    const d = Math.max(0.5, this.distance(x, y, z));
    const dx = (x - ear.x) / d;
    const dy = (y - ear.y) / d;
    const dz = (z - ear.z) / d;
    const heard = d * this.lens();
    const gain = 1 / (1 + Math.max(0, heard / near - 0.75) ** FALLOFF * 1.6);
    // Right of the picture, a bit narrower than it looks so nothing sits in one ear only.
    const flat = Math.hypot(ear.fx, ear.fz) || 1;
    const right = (dx * -ear.fz + dz * ear.fx) / flat;
    const pan = Math.max(-0.8, Math.min(0.8, (right * d) / (d + 5)));
    return { dx, dy, dz, gain, pan, cutoff: 15000 / (1 + heard / 90) };
  }
}

/** Every team has one kind of engine, the same one every race. */
function engineOf(team: string): number {
  let h = 7;
  for (let i = 0; i < team.length; i++) h = (Math.imul(h, 31) + team.charCodeAt(i)) >>> 0;
  // Three teams in four have the straight five, the rest the flat four.
  return (h >>> 3) % 4 === 0 ? 1 : 0;
}
