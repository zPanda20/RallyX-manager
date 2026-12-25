/**
 * Everything you hear in a race, mixed to two channels. Runs in the browser's
 * audio thread (processor.ts), and in Node for scripts/sound.ts.
 */
import { Crowd } from './crowd';
import { clamp, soft, Svf } from './dsp';
import { ENGINES, EngineVoice, type EngineTarget } from './engineVoice';
import { ImpactBank } from './impacts';
import type { Recording } from './recorded';
import { C, CAR_STRIDE, type MixerMessage } from './protocol';
import { Rain } from './rain';
import { TyreVoice, type TyreTarget } from './tyreVoice';

export const MIX = {
  engine: 0.42,
  tyres: 0.62,
  impacts: 1.7,
  rain: 0.12,
  /** A big crash pushes the engines down by up to this share for a moment, so it cuts through. */
  duck: 0.5,
  /** How many cars' worth of tyre noise there can be at once: a pack isn't ten times as loud as one car. */
  tyreCars: 1.3,
  /** Room sound: how much comes back off the stands and the hills. */
  echo: 0.16,
  /** Cars quieter than this at the camera aren't worked out at all. */
  silent: 0.004,
};

/** The page updates 60 times a second. Without news for this long (s), fade out rather than drone on. */
const STALE = 0.35;

/** Two channels of one group of sounds. */
class Bus {
  left = new Float32Array(128);
  right = new Float32Array(128);

  clear(n: number) {
    if (this.left.length < n) {
      this.left = new Float32Array(n);
      this.right = new Float32Array(n);
    }
    this.left.fill(0, 0, n);
    this.right.fill(0, 0, n);
  }
}

class CarVoice {
  readonly engine: EngineVoice;
  readonly tyres: TyreVoice;
  /** Distance muffles both, each on its own way to the listener. */
  readonly engineAir: Svf;
  readonly tyreAir: Svf;
  gain = 0;
  pan = 0;
  cutoff = 16000;
  pitch = 1;
  gear = 0;

  constructor(sr: number, engine: number, i: number) {
    // Cars of a team share an engine, but no two are quite in tune.
    this.engine = new EngineVoice(sr, engine, i, 1 + (((i * 5) % 11) - 5) * 0.0065);
    this.tyres = new TyreVoice(sr, i);
    this.engineAir = new Svf(sr, 16000, 0.6);
    this.tyreAir = new Svf(sr, 16000, 0.6);
  }
}

interface Shot {
  data: Float32Array;
  at: number;
  rate: number;
  left: number;
  right: number;
  air: Svf;
}

interface EchoLine {
  line: Float32Array;
  at: number;
  low: number;
}

export class RaceMixer {
  private cars: CarVoice[] = [];
  private frame: Float32Array = new Float32Array(0);
  private readonly shots: Shot[] = [];
  private readonly impacts: ImpactBank;
  private readonly crowd: Crowd;
  private readonly rain: Rain;
  private recording: Recording | null = null;
  private raining = 0;
  private pace = 1;
  private crowdNear = 0;
  private crowdPan = 0;
  private since = Infinity;
  private open = 0;
  private tyreShare = 1;
  private squeeze = 1;
  /** How far the engines are pushed down right now, 0..1, and where that is heading. */
  private ducked = 0;
  private duckTo = 0;
  private engineMono: Float32Array = new Float32Array(128);
  private tyreMono: Float32Array = new Float32Array(128);
  private readonly engines = new Bus();
  private readonly effects = new Bus();
  /** The player's sliders (gains), and where they are heading. */
  private engineVolume = 1;
  private effectsVolume = 1;
  private engineVolumeTo = 1;
  private effectsVolumeTo = 1;
  private readonly engineEcho: EchoLine[];
  private readonly effectsEcho: EchoLine[];
  private readonly engineTo = {} as EngineTarget;
  private readonly tyreTo = {} as TyreTarget;

  constructor(private readonly sr: number) {
    this.impacts = new ImpactBank(sr);
    this.crowd = new Crowd(sr);
    this.rain = new Rain(sr);
    const echo = () => [0.0531, 0.0677, 0.0793, 0.0971].map((s) => ({ line: new Float32Array(Math.floor(s * sr)), at: 0, low: 0 }));
    this.engineEcho = echo();
    this.effectsEcho = echo();
  }

  message(m: MixerMessage) {
    if (m.type === 'grid') {
      this.cars = m.engines.map((e, i) => new CarVoice(this.sr, e % ENGINES.length, i));
      if (this.recording) for (const car of this.cars) car.engine.record(this.recording);
      this.frame = new Float32Array(m.engines.length * CAR_STRIDE);
      this.shots.length = 0;
      this.since = Infinity;
    } else if (m.type === 'recording') {
      this.recording = m.recording;
      for (const car of this.cars) car.engine.record(m.recording);
    } else if (m.type === 'frame') {
      if (m.cars.length !== this.frame.length) return;
      this.frame = m.cars;
      this.crowdNear = m.crowd;
      this.crowdPan = m.crowdPan;
      this.raining = m.rain;
      this.pace = m.pace;
      this.since = 0;
      this.cars.forEach((car, i) => {
        const gear = m.cars[i * CAR_STRIDE + C.gear];
        if (gear !== car.gear && car.gear > 0 && gear > 0) car.engine.shift(gear > car.gear);
        car.gear = gear;
      });
    } else if (m.type === 'hit') {
      const pan = clamp(m.pan, -1, 1);
      const gain = m.gain * MIX.impacts;
      if (gain < MIX.silent) return;
      if (m.kind === 'crash') this.duckTo = Math.max(this.duckTo, clamp(gain * (0.4 + 0.6 * m.force), 0, 1));
      // Plenty of overlapping crashes is a wall of noise: drop the oldest.
      if (this.shots.length >= 10) this.shots.shift();
      this.shots.push({
        data: this.impacts.pick(m.kind, m.force),
        at: 0,
        rate: m.pitch,
        left: Math.cos(((pan + 1) * Math.PI) / 4) * gain,
        right: Math.sin(((pan + 1) * Math.PI) / 4) * gain,
        air: new Svf(this.sr, m.cutoff, 0.6),
      });
    } else if (m.type === 'volume') {
      this.engineVolumeTo = m.engines;
      this.effectsVolumeTo = m.effects;
    } else if (m.type === 'cheer') this.crowd.cheer(m.amount);
    else this.since = Infinity;
  }

  /** Fill `n` samples of both channels. */
  process(left: Float32Array, right: Float32Array, n: number) {
    const dt = n / this.sr;
    const slide = 1 - Math.exp(-dt / 0.03);
    const engines0 = this.engineVolume;
    const effects0 = this.effectsVolume;
    this.engineVolume += (this.engineVolumeTo - this.engineVolume) * slide;
    this.effectsVolume += (this.effectsVolumeTo - this.effectsVolume) * slide;
    this.since += dt;
    const live = this.since < STALE;
    // Nothing on and nothing fading: silence costs nothing.
    if (!live && this.open < 0.0005) {
      this.open = 0;
      this.shots.length = 0;
      left.fill(0, 0, n);
      right.fill(0, 0, n);
      return;
    }
    if (this.engineMono.length < n) {
      this.engineMono = new Float32Array(n);
      this.tyreMono = new Float32Array(n);
    }
    const { engines, effects } = this;
    engines.clear(n);
    effects.clear(n);
    let rolling = 0;
    for (const car of this.cars) rolling += car.gain ** 2;
    this.tyreShare = Math.sqrt(MIX.tyreCars / Math.max(MIX.tyreCars, rolling));
    this.duckTo *= Math.exp(-dt / 0.22);
    this.ducked += (this.duckTo - this.ducked) * (1 - Math.exp(-dt / 0.012));
    this.cars.forEach((car, i) => this.car(car, i * CAR_STRIDE, n));
    this.playShots(effects.left, effects.right, n);
    this.crowd.render(effects.left, effects.right, n, this.crowdNear, this.crowdPan);
    this.echo(this.engineEcho, engines, n);
    this.echo(this.effectsEcho, effects, n);

    // After the echo: rain is everywhere already.
    this.rain.render(effects.left, effects.right, n, this.raining * MIX.rain, this.pace);

    const open0 = this.open;
    this.open += ((live ? 1 : 0) - this.open) * (1 - Math.exp(-dt / 0.05));
    // Turn loud passages down gently, then round off whatever still sticks out.
    // Measured before the player's sliders: turning the engines down must not turn the effects up.
    let peak = 0;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(engines.left[i] + effects.left[i]), Math.abs(engines.right[i] + effects.right[i]));
    const want = peak > 0.62 ? 0.62 / peak : 1;
    const squeeze0 = this.squeeze;
    this.squeeze += (want - this.squeeze) * (1 - Math.exp(-dt / (want < this.squeeze ? 0.006 : 0.35)));
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const g = (squeeze0 + (this.squeeze - squeeze0) * u) * (open0 + (this.open - open0) * u);
      const a = engines0 + (this.engineVolume - engines0) * u;
      const b = effects0 + (this.effectsVolume - effects0) * u;
      left[i] = soft((engines.left[i] * a + effects.left[i] * b) * g * 1.15);
      right[i] = soft((engines.right[i] * a + effects.right[i] * b) * g * 1.15);
    }
  }

  private car(car: CarVoice, o: number, n: number) {
    const { frame: f, engineMono, tyreMono, engines, effects } = this;
    const ease = 1 - Math.exp(-n / this.sr / 0.02);
    const gain0 = car.gain;
    const pan0 = car.pan;
    car.gain += (f[o + C.gain] * (1 - MIX.duck * this.ducked * this.effectsVolume) - car.gain) * ease;
    if (car.gain < MIX.silent && gain0 < MIX.silent) {
      car.pan = f[o + C.pan];
      car.pitch = f[o + C.pitch];
      car.cutoff = f[o + C.cutoff];
      return;
    }
    car.pan += (f[o + C.pan] - car.pan) * ease;
    car.pitch += (f[o + C.pitch] - car.pitch) * ease;
    car.cutoff += (f[o + C.cutoff] - car.cutoff) * ease;

    const e = this.engineTo;
    e.rpm = f[o + C.rpm];
    e.load = f[o + C.load];
    e.ignition = f[o + C.ignition];
    e.limiter = f[o + C.limiter];
    e.misfire = f[o + C.misfire];
    e.speed = f[o + C.speed];
    e.behind = f[o + C.behind];
    const t = this.tyreTo;
    t.material = f[o + C.material];
    t.speed = f[o + C.speed];
    t.slip = f[o + C.slip];
    t.scrape = f[o + C.scrape];
    t.puncture = f[o + C.puncture];

    engineMono.fill(0, 0, n);
    tyreMono.fill(0, 0, n);
    car.tyres.render(tyreMono, n, t, car.pitch);
    car.engine.render(engineMono, n, e, car.pitch);
    const mix = (MIX.tyres / MIX.engine) * this.tyreShare;

    car.engineAir.set(car.cutoff, 0.6);
    car.tyreAir.set(car.cutoff, 0.6);
    const g0 = gain0 * MIX.engine;
    const g1 = car.gain * MIX.engine;
    // Equal-power panning, eased across the block.
    const l0 = Math.cos(((pan0 + 1) * Math.PI) / 4) * g0;
    const r0 = Math.sin(((pan0 + 1) * Math.PI) / 4) * g0;
    const l1 = Math.cos(((car.pan + 1) * Math.PI) / 4) * g1;
    const r1 = Math.sin(((car.pan + 1) * Math.PI) / 4) * g1;
    for (let i = 0; i < n; i++) {
      const u = i / n;
      car.engineAir.run(engineMono[i]);
      car.tyreAir.run(tyreMono[i] * mix);
      const l = l0 + (l1 - l0) * u;
      const r = r0 + (r1 - r0) * u;
      engines.left[i] += car.engineAir.low * l;
      engines.right[i] += car.engineAir.low * r;
      effects.left[i] += car.tyreAir.low * l;
      effects.right[i] += car.tyreAir.low * r;
    }
  }

  private playShots(left: Float32Array, right: Float32Array, n: number) {
    for (let k = this.shots.length - 1; k >= 0; k--) {
      const s = this.shots[k];
      for (let i = 0; i < n; i++) {
        const j = Math.floor(s.at);
        if (j + 1 >= s.data.length) {
          this.shots.splice(k, 1);
          break;
        }
        s.air.run(s.data[j] + (s.data[j + 1] - s.data[j]) * (s.at - j));
        left[i] += s.air.low * s.left;
        right[i] += s.air.low * s.right;
        s.at += s.rate;
      }
    }
  }

  /** Four crossed delays: a short, soft outdoor echo. */
  private echo([a, b, c, d]: EchoLine[], { left, right }: Bus, n: number) {
    for (let i = 0; i < n; i++) {
      const x = (left[i] + right[i]) * 0.5;
      const va = a.line[a.at];
      const vb = b.line[b.at];
      const vc = c.line[c.at];
      const vd = d.line[d.at];
      const half = (va + vb + vc + vd) * 0.5;
      const feed = (e: typeof a, v: number) => {
        // Every bounce loses some treble.
        e.low += (x + (v - half) * 0.62 - e.low) * 0.3;
        e.line[e.at] = e.low;
        if (++e.at >= e.line.length) e.at = 0;
      };
      feed(a, va);
      feed(b, vb);
      feed(c, vc);
      feed(d, vd);
      left[i] += (va + vc) * MIX.echo;
      right[i] += (vb + vd) * MIX.echo;
    }
  }
}
