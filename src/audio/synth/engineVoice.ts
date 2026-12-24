/**
 * One rally engine, built the way the real sound is: every cylinder that fires
 * sends a pulse down an exhaust that rings at its own pitches. On top come the
 * turbo's whistle and its pews when the driver lifts, a little gear whine, and the bangs of the
 * anti-lag and the rev limiter.
 */
import { clamp, decay, Noise, soft, Svf } from './dsp';
import { Flutter, TURBOS } from './flutter';
import { type MotorStyle, MotorVoice } from './motorVoice';
import { CyclePlayer, type Recording } from './recorded';

interface EngineKind {
  name: string;
  /** When each cylinder fires, as a share of the two turns a cycle takes. */
  fires: number[];
  /** How strong each cylinder's pulse is at the tailpipe. */
  amps: number[];
  /** Ringing time of the long pipe and of the manifold (ms). */
  pipe: number;
  manifold: number;
  /** Where the body of the sound and its rasp sit (Hz). */
  body: number;
  rasp: number;
  /** How loud its supercharger whines, for an engine that has one. */
  charger?: number;
  /** How much turbo there is, 0..1: whistle, and the air on every lift. 1 if left out. */
  turbo?: number;
  /** How much longer than normal its turbo takes to wake up. */
  lag?: number;
  /** Revs against the other engines. */
  revs?: number;
  /** How loud the air going in is. */
  intake?: number;
  /** How many Hz more of the top end comes through. */
  bright?: number;
  /** Chance of a pop from each cylinder off the throttle. */
  pops?: number;
  /** How unevenly it idles (0..1): some of its puffs come out weak, in a limping pattern. */
  limp?: number;
  /** How big those pops are: 1 is a bang, less is a crackle. */
  popForce?: number;
  /** Real anti-lag: off the throttle it fires volleys of separate, heavy bangs, and the turbo keeps spinning. */
  volley?: {
    /** Bangs in a volley: at least, at most. */
    hits: [number, number];
    /** Seconds between two bangs, and between two volleys. */
    gap: number;
    rest: number;
    /** How hard they are, and how long each lasts (ms). */
    force: number;
    long: number;
  };
  /** A deep ring for a big engine (Hz), and how strong it is. */
  boom?: [freq: number, amp: number];
  /** How strong it stays with the throttle shut (0..1). */
  shut?: number;
  /** The steady note underneath, as a share of the firing rate. */
  under?: number;
  /** How long a pulse lasts (ms): a big cylinder pushes longer. */
  pulse?: number;
  /** Nothing much is heard above this (Hz): off the throttle, and what full throttle adds. */
  top?: [off: number, throttle: number];
  /** A big engine turns slower: its revs at idle and at the shift point. */
  crankRevs?: [idle: number, shift: number];
  /** Played from the real recording, with the made engine filling in around it. */
  recorded?: boolean;
  /** Level next to the others. */
  level?: number;
  /** Above these revs (rpm) a second, wilder set of cams takes over: louder and brighter at once. */
  cams?: number;
  /** A second engine of this kind at the back of the car, never quite in step with the first. */
  second?: string;
  /** Seconds the throttle takes to follow the pedal. */
  pedal?: number;
  /** No engine at all: motorVoice.ts plays instead, and the rest here is not used. */
  electric?: boolean | MotorStyle;
  /** An electric motor that works with the engine. The engine sleeps until the car does `wakes` (metres a second), and drops out again under `sleeps`. */
  hybrid?: { motor: MotorStyle; wakes: number; sleeps: number };
}

/** What the drive trace calls idle and the shift point (rpm). */
const TRACE_IDLE = 1400;
const TRACE_SHIFT = 6900;

/** One character for each make of car. */
export const ENGINES: EngineKind[] = [
  // Straight five: the old Group B warble. Uneven cylinders put a growl under the note.
  { name: 'straight-five', fires: [0, 0.2, 0.4, 0.6, 0.8], amps: [1.1, 0.62, 1, 0.7, 0.9], pipe: 7.6, manifold: 2.1, body: 420, rasp: 1150 },
  // Flat four with uneven pipes: an off-beat burble.
  { name: 'flat-four', fires: [0, 0.275, 0.5, 0.775], amps: [1.15, 0.55, 1.05, 0.62], pipe: 8.6, manifold: 2.4, body: 350, rasp: 980 },
  // A supercharged straight four, no turbo: even and hard, with a whine that rises with the revs.
  { name: 'supercharged-four', fires: [0, 0.25, 0.5, 0.75], amps: [1.1, 0.82, 1, 0.76], pipe: 7, manifold: 1.9, body: 455, rasp: 1220, charger: 0.26, turbo: 0 },
  // A big turbo on a straight four: deep and lazy, then it all arrives at once.
  { name: 'big-turbo-four', fires: [0, 0.25, 0.5, 0.75], amps: [1.3, 0.55, 1.1, 0.6], pipe: 9.3, manifold: 2.6, body: 330, rasp: 900, lag: 2.2 },
  // A straight four with no turbo that revs far higher than the rest, with its open throttles roaring.
  { name: 'high-rev-four', fires: [0, 0.25, 0.5, 0.75], amps: [1.05, 0.9, 1, 0.86], pipe: 5.9, manifold: 1.7, body: 540, rasp: 1450, turbo: 0, revs: 1.3, intake: 2.2, bright: 700 },
  // A small turbo four: raspy, eager, and it pops on every lift.
  { name: 'raspy-four', fires: [0, 0.25, 0.5, 0.75], amps: [1.15, 0.6, 0.95, 0.72], pipe: 6.5, manifold: 1.9, body: 490, rasp: 1380, revs: 1.08, bright: 250, pops: 0.24 },
  // A turbo four kept on the boil with fuel in the exhaust: hollow, gruff, and it bangs away off the throttle.
  { name: 'bang-bang-four', fires: [0, 0.235, 0.5, 0.735], amps: [1.2, 0.95, 0.6, 0.85], pipe: 8, manifold: 2.9, body: 375, rasp: 1060, lag: 0.6, revs: 0.95, pops: 0.42 },
  // A turbo four with one good and one rough pair of cylinders: a low, coarse snarl with a loud gulp of air.
  { name: 'gritty-four', fires: [0, 0.225, 0.5, 0.725], amps: [1.25, 0.8, 0.5, 1.05], pipe: 8.9, manifold: 1.6, body: 300, rasp: 1650, lag: 1.3, revs: 0.88, intake: 1.8, bright: 350, pops: 0.06, pulse: 2.9 },
  // The simplest engine of all: an old pushrod four with no turbo and a long pipe. Low, lumpy and honest.
  { name: 'rough-four', fires: [0, 0.26, 0.5, 0.74], amps: [1.3, 0.62, 1.05, 0.9], pipe: 10.4, manifold: 3.4, body: 255, rasp: 830, turbo: 0, revs: 0.82, intake: 1.4, pops: 0.15, shut: 0.55, pulse: 3.2 },
  // A race-tuned turbo four: hard, even and high, with its anti-lag rattling off a fast crackle on every lift.
  { name: 'crackle-four', fires: [0, 0.25, 0.5, 0.75], amps: [1.12, 0.94, 1.06, 0.88], pipe: 5.6, manifold: 1.4, body: 620, rasp: 1640, lag: 0.45, revs: 1.36, bright: 450, pops: 0.85, popForce: 0.5 },
  // A big straight six with no turbo: a deep, hard-edged note with real weight under it, that climbs to a howl.
  {
    name: 'howling-six',
    fires: [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6],
    amps: [1.25, 0.86, 1.12, 0.92, 1.2, 0.84],
    pipe: 7.4,
    manifold: 1.8,
    body: 440,
    rasp: 1250,
    turbo: 0,
    intake: 2.4,
    bright: 450,
    pops: 0.08,
    boom: [150, 0.8],
    shut: 0.52,
    pulse: 2.3,
    level: 1.05,
  },
  // Big V8. The two banks take turns unevenly (left right left left right left right right), and one
  // pipe is nearer: that is the burble. The real recording plays on top (recorded.ts). No turbo.
  {
    name: 'big-v8',
    fires: [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875],
    amps: [1.1, 0.72, 1.02, 1.08, 0.66, 1.05, 0.7, 0.64],
    pipe: 11,
    manifold: 3.1,
    body: 135,
    rasp: 760,
    boom: [112, 1.9],
    shut: 0.8,
    under: 1,
    pulse: 3.6,
    top: [1100, 3000],
    crankRevs: [1200, 4200],
    recorded: true,
    turbo: 0,
  },
  // Two turbo fours, one at each end of the car. They drift in and out of step, so the note throbs, and
  // the back one answers every lift a moment later.
  { name: 'twin-fours', fires: [0, 0.25, 0.5, 0.75], amps: [1.2, 0.74, 1.08, 0.7], pipe: 7.8, manifold: 2.2, body: 400, rasp: 1180, lag: 0.9, revs: 1.02, bright: 150, pops: 0.18, boom: [140, 0.6], level: 0.72, second: 'twin-fours-back' },
  // The one at the back: a longer pipe, so it sits lower. No car has it alone.
  { name: 'twin-fours-back', fires: [0, 0.25, 0.5, 0.75], amps: [1.1, 0.85, 0.72, 1.05], pipe: 9.4, manifold: 2.7, body: 325, rasp: 940, lag: 1.4, revs: 1.02, pops: 0.26, boom: [120, 0.6], level: 0.68, pedal: 0.13 },
  // A small four with no turbo that revs highest of all. It is polite until the second set of cams takes over, then it screams.
  { name: 'cam-switch-four', fires: [0, 0.25, 0.5, 0.75], amps: [1.06, 0.94, 1.02, 0.9], pipe: 5.3, manifold: 1.5, body: 560, rasp: 1520, turbo: 0, revs: 1.5, intake: 1.6, bright: 250, pops: 0.05, boom: [185, 0.6], shut: 0.4, pulse: 2.1, cams: 5900 },
  // A turbo three: one beat short of a four, so it thrums and growls instead of singing.
  { name: 'thrum-three', fires: [0, 0.32, 0.66], amps: [1.35, 0.78, 1.1], pipe: 8.4, manifold: 2.3, body: 345, rasp: 1290, lag: 0.8, revs: 1.12, intake: 1.5, bright: 200, pops: 0.2, popForce: 0.7, boom: [125, 0.7], pulse: 2.8, level: 1.02 },
  // A big, soft turbo four that never hurries: low and smooth, all whistle and whoosh.
  { name: 'lazy-four', fires: [0, 0.25, 0.5, 0.75], amps: [1.15, 0.9, 1.05, 0.95], pipe: 10.2, manifold: 3, body: 285, rasp: 720, turbo: 2.4, lag: 3, revs: 0.86, intake: 2, pops: 0.03, boom: [118, 0.9], shut: 0.5, pulse: 3.4, level: 1 },
  // A straight six with two turbos. Each turbo is fed by three cylinders, and the two groups take turns:
  // that puts a growl an octave under the usual six's note, with both whistles over it.
  { name: 'twin-turbo-six', fires: [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6], amps: [1.42, 0.62, 1.32, 0.66, 1.38, 0.6], pipe: 9.6, manifold: 2.9, body: 310, rasp: 900, turbo: 2.4, lag: 1.3, revs: 1.06, intake: 2, pops: 0.1, popForce: 0.8, boom: [130, 0.7], shut: 0.45, pulse: 2.6, level: 0.93 },
  // An electric motor: one long sweep, no gears.
  { name: 'electric', fires: [0], amps: [0], pipe: 6, manifold: 2, body: 400, rasp: 1000, turbo: 0, electric: true },
  // A bigger, calmer motor: lower and rounder, with hardly any of the metro-train steps.
  { name: 'electric-low', fires: [0], amps: [0], pipe: 6, manifold: 2, body: 400, rasp: 1000, turbo: 0, electric: { gear: 0.56, tones: [[2, 0.85, 0.42], [4, 0.36, 0.2], [6, 0.1, 0.22], [8.06, 0.12, 0.06], [13.2, 0.05, 0.04]], steps: 0.3, rough: 0.55, top: 1300 } },
  // A rally turbo four with anti-lag: a tight, hard bark that pulls early, then volleys of gunshots on every lift.
  {
    name: 'anti-lag-four',
    fires: [0, 0.25, 0.5, 0.75],
    amps: [1.22, 0.8, 1.12, 0.7],
    pipe: 7.1,
    manifold: 1.6,
    body: 510,
    rasp: 1320,
    turbo: 1.3,
    lag: 0.4,
    revs: 1.04,
    intake: 1.5,
    bright: 300,
    pops: 0.02,
    volley: { hits: [3, 6], gap: 0.075, rest: 0.24, force: 2.6, long: 21 },
    boom: [132, 0.7],
    shut: 0.3,
  },
  // A rotary: no valves and no pistons, just quick, even puffs straight into a short open pipe. It buzzes and
  // screams higher than anything else, idles in uneven lumps, and spits a run of dry pops on a lift.
  {
    name: 'screaming-rotary',
    fires: [0, 0.245, 0.5, 0.745],
    amps: [1.24, 0.86, 1.1, 0.8],
    pipe: 4.4,
    manifold: 1.15,
    body: 860,
    rasp: 2300,
    turbo: 0,
    revs: 1.62,
    intake: 1.3,
    top: [2700, 3700],
    pops: 0.34,
    popForce: 0.55,
    boom: [230, 0.3],
    shut: 0.4,
    under: 0.7,
    pulse: 1.45,
    level: 1.12,
    limp: 0.85,
  },
  // A big, heavy V8 with a hard edge: the uneven burble of a big V8 low down, a deep bellow at full throttle, and
  // fat bangs on a lift. It turns faster and barks harder than the other big V8. No turbo.
  {
    name: 'heavy-v8',
    fires: [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875],
    amps: [1.3, 0.62, 1.05, 1.2, 0.58, 1.15, 0.66, 0.74],
    pipe: 12.5,
    manifold: 3.6,
    body: 175,
    rasp: 560,
    turbo: 0,
    intake: 1.4,
    pops: 0.2,
    popForce: 1.3,
    boom: [88, 2.2],
    shut: 0.62,
    under: 1,
    pulse: 4.2,
    top: [1000, 1800],
    crankRevs: [1000, 4900],
    level: 0.88,
  },
  // A V6 with no turbo that sings: smooth and rich low down, then a clear, rising tenor with its air intakes joining in.
  {
    name: 'singing-v6',
    fires: [0, 0.155, 1 / 3, 0.488, 2 / 3, 0.822],
    amps: [1.12, 0.9, 1.06, 0.94, 1.1, 0.88],
    pipe: 5.4,
    manifold: 2.4,
    body: 690,
    rasp: 1540,
    turbo: 0,
    revs: 1.2,
    intake: 3.2,
    bright: 500,
    pops: 0.16,
    popForce: 0.45,
    boom: [205, 0.75],
    shut: 0.4,
    under: 1,
    pulse: 1.8,
  },
  // A hybrid: the electric motor pulls away alone, then a tiny three-cylinder engine wakes up and buzzes to the top.
  {
    name: 'hybrid-three',
    fires: [0, 1 / 3, 2 / 3],
    amps: [1.2, 0.95, 1.08],
    pipe: 4.9,
    manifold: 1.4,
    body: 600,
    rasp: 1750,
    turbo: 0,
    revs: 1.72,
    intake: 1.5,
    bright: 300,
    pops: 0.08,
    popForce: 0.5,
    boom: [215, 0.6],
    shut: 0.3,
    pulse: 1.9,
    hybrid: {
      motor: { gear: 1.15, idle: 24, tones: [[2, 0.8, 0.45], [4, 0.5, 0.26], [6, 0.12, 0.3], [8.06, 0.3, 0.1], [13.2, 0.14, 0.06]], steps: 0, rough: 0.8, top: 1500, level: 0.85 },
      wakes: 10,
      sleeps: 5,
    },
  },
];

/** The limp of an engine that idles badly: how much each puff in a row loses. Bra-ap, bra-ap. */
const LIMP = [0, 0, 1, 0.9, 0, 1, 1];

/** The place of an engine in ENGINES. */
export function engineIndex(name: string): number {
  const i = ENGINES.findIndex((e) => e.name === name);
  if (i < 0) throw new Error(`no engine called ${name}`);
  return i;
}

/** Level of the recorded engine next to the made ones. */
const TAPE = 1.15;

/** Values the voice glides towards. */
export interface EngineTarget {
  rpm: number;
  load: number;
  ignition: number;
  limiter: number;
  misfire: number;
  speed: number;
  behind: number;
}

export class EngineVoice {
  private readonly noise: Noise;
  private readonly kind: EngineKind;
  private readonly pipe: Float32Array;
  private readonly mask: number;
  private at = 0;
  private readonly pipeLen: number;
  private readonly manifoldLen: number;
  private pipeLow = 0;
  private manifoldLow = 0;

  private phase = 0;
  private next = 0;
  /** The pulse now in the pipe: slow minus fast decay, and the bang of unburnt fuel. */
  private slow = 0;
  private fast = 0;
  private bang = 0;
  private crack = 0;
  private readonly slowK: number;
  private readonly fastK: number;
  private readonly bangK: number;
  private readonly crackK: number;

  private rpm = 1500;
  private load = 0;
  private spool = 0;
  private idleTape: CyclePlayer | null = null;
  private revTape: CyclePlayer | null = null;
  private readonly shutF: Svf;
  private readonly madeF: Svf;
  private readonly nowK: number;
  private readonly usualK: number;
  private nowLoud = 0;
  private madeLoud = 0;
  private usualLoud = 0;
  /** How far a hole is lifted, and how much of the made engine fills it. */
  private lift = 1;
  private fill = 0;
  /** 1 while the cylinders fire, less on the limiter or with a misfire. */
  private fired = 0;
  private firing = 1;
  private subPhase = 0;
  private smooth = 0;
  private whistle = 0;
  private gearPhase = 0;
  private shaftPhase = 0;
  private chargerPhase = 0;
  private limitPhase = 0;
  /** Seconds left of the ignition cut of an upshift. */
  private cut = 0;
  private bangNext = false;
  /** Puffs since the start, for the limp at idle. */
  private puffs = 0;
  /** Bangs left in this volley, and seconds until the next one. */
  private volleyLeft = 0;
  private volleyIn = 0;
  private dc = 0;

  /** 0 on the mild cams, 1 on the wild ones. */
  private cam = 0;
  private readonly other?: EngineVoice;
  private drift = 0;
  private readonly motor?: MotorVoice;
  /** A hybrid's engine is running. */
  private awake = false;
  /** 0 while it sleeps, 1 once it is up to speed. */
  private wake = 0;
  private readonly bodyF: Svf;
  private readonly raspF: Svf;
  private readonly intakeF: Svf;
  private readonly flutter: Flutter;
  private readonly chestF: Svf;
  private readonly boomF: Svf;
  private readonly toneF: Svf;
  /** The gunshot of a volley: its loudness now, and the flame's low thump. */
  private shot = 0;
  private readonly shotK: number;
  private readonly shotF: Svf;

  /** @param tune small pitch difference between cars, around 1 */
  constructor(
    private readonly sr: number,
    kind: number,
    seed: number,
    private readonly tune: number,
  ) {
    this.noise = new Noise(seed * 7919 + 13);
    this.kind = ENGINES[kind % ENGINES.length];
    this.pipe = new Float32Array(1024);
    this.mask = 1023;
    this.pipeLen = Math.min(1000, Math.round((this.kind.pipe / tune / 1000) * sr));
    this.manifoldLen = Math.round((this.kind.manifold / tune / 1000) * sr);
    this.slowK = decay((this.kind.pulse ?? 2.4) / 1000, sr);
    this.fastK = decay(0.0004, sr);
    this.bangK = decay(0.011, sr);
    this.crackK = decay(0.0022, sr);
    this.bodyF = new Svf(sr, this.kind.body * tune, 0.9);
    this.raspF = new Svf(sr, this.kind.rasp * tune, 1.3);
    this.intakeF = new Svf(sr, 900, 1.1);
    this.flutter = new Flutter(sr, this.noise, TURBOS[this.kind.name]);
    this.chestF = new Svf(sr, 165, 0.8);
    this.boomF = new Svf(sr, (this.kind.boom?.[0] ?? 165) * tune, 1.1);
    this.toneF = new Svf(sr, 2600, 0.6);
    this.shotK = decay((this.kind.volley?.long ?? 20) / 1000, sr);
    this.shotF = new Svf(sr, 430, 0.9);
    this.shutF = new Svf(sr, 520, 0.7);
    this.madeF = new Svf(sr, 280, 0.7);
    this.nowK = 1 / (0.009 * sr);
    this.usualK = 1 / (0.3 * sr);
    if (this.kind.electric) this.motor = new MotorVoice(sr, this.noise, tune, this.kind.electric === true ? undefined : this.kind.electric);
    if (this.kind.hybrid) this.motor = new MotorVoice(sr, this.noise, tune, this.kind.hybrid.motor);
    if (this.kind.second) this.other = new EngineVoice(sr, engineIndex(this.kind.second), seed + 1, tune);
    this.phase = this.noise.unit();
    this.next = this.kind.fires.findIndex((f) => f > this.phase);
    if (this.next < 0) this.next = 0;
  }

  /** One shot of a volley: how hard it is. Sets the time of the next one. */
  private fireVolley({ hits: [least, most], gap, rest, force }: NonNullable<EngineKind['volley']>): number {
    if (this.volleyLeft <= 0) this.volleyLeft = least + Math.floor(this.noise.unit() * (most - least + 1));
    this.volleyLeft--;
    this.volleyIn = (this.volleyLeft > 0 ? gap : rest) * this.noise.range(0.75, 1.35);
    return force * this.noise.range(0.65, 1.1);
  }

  /** Up or down a gear: the ignition cuts for a moment, then the fuel left in the pipe goes off. */
  shift(up: boolean) {
    if (up) this.cut = 0.055;
    else this.bangNext = this.noise.unit() < 0.5;
  }

  /** The recording has arrived. Until then the made engine plays alone. */
  record(r: Recording) {
    if (!this.kind.recorded) return;
    this.idleTape = new CyclePlayer(r.idle, this.noise);
    this.revTape = new CyclePlayer(r.rev, this.noise);
  }

  /**
   * The recording, with the made engine around it: its bangs and rasp on top, and
   * all of it wherever the two together would drop out.
   */
  private tape(made: number, step: number, load: number, firing: number): number {
    const revs = (step * 120 * this.sr) / this.tune;
    const high = clamp((revs - 1350) / 650, 0, 1);
    const rev = high * high * (3 - 2 * high);
    const open = this.revTape!.next(step);
    this.shutF.run(open);
    // Shutting the throttle dulls it, but it keeps its weight.
    const real = this.idleTape!.next(step) * (0.42 * (1 - rev) + 0.12 * rev * (1 - load)) + rev * (open * load * 0.97 + this.shutF.low * (1 - load) * 1.1);
    this.fired += (firing - this.fired) * 0.004;
    this.madeF.run(made);
    const y = (real * 1.75 * this.fired + this.madeF.high * (0.6 + 0.9 * (1 - load))) * TAPE;
    // Two meters: how loud it is now, and how loud it has been.
    this.nowLoud += (y * y - this.nowLoud) * this.nowK;
    this.madeLoud += (made * made - this.madeLoud) * this.nowK;
    this.usualLoud += (this.nowLoud - this.usualLoud) * this.usualK;
    // In a hole, lift what is there, and let the made engine bring the rest.
    const steady = firing > 0.9 && this.fired > 0.9;
    const want = 0.85 * this.usualLoud;
    const lift = steady ? clamp(Math.sqrt(want / (this.nowLoud + 1e-5)), 1, 2.4) : 1;
    const hole = steady ? Math.sqrt(Math.max(0, want - this.nowLoud * lift * lift) / (this.madeLoud + 1e-4)) : 0;
    this.lift += (lift - this.lift) * 0.004;
    this.fill += (Math.min(1.5, hole) - this.fill) * 0.004;
    return y * this.lift + made * this.fill;
  }

  /** Revs of the crank: a big engine turns slower than the trace says. */
  private crank(rpm: number): number {
    const r = this.kind.crankRevs;
    return r ? r[0] + ((r[1] - r[0]) * (rpm - TRACE_IDLE)) / (TRACE_SHIFT - TRACE_IDLE) : rpm;
  }

  /** Add `n` samples into `out`. */
  render(out: Float32Array, n: number, to: EngineTarget, pitch: number) {
    this.motor?.render(out, n, to, pitch, 1 - 0.45 * this.wake);
    if (this.kind.electric) return;
    const { sr, noise, kind, pipe, mask } = this;
    const dt = n / sr;
    if (this.other) {
      // Nothing but the road ties the two together: the back one runs up to 2.5% faster or slower.
      this.drift += dt;
      const slip = 0.014 * Math.sin(this.drift * 1.7) + 0.011 * Math.sin(this.drift * 0.63 + 1);
      this.other.render(out, n, { ...to, rpm: to.rpm * (1 + slip) }, pitch);
    }
    // Revs and throttle glide, so 60 updates a second don't step.
    const rpm0 = this.rpm;
    this.rpm += (to.rpm - this.rpm) * (1 - Math.exp(-dt / 0.022));
    const load0 = this.load;
    this.load += (to.load - this.load) * (1 - Math.exp(-dt / (kind.pedal ?? 0.03)));
    this.flutter.tick(dt, pitch);
    if (to.load < 0.25 && this.load > 0.25 && this.spool * (kind.turbo ?? 1) > 0.5) this.flutter.lift(this.spool);
    this.spool += (clamp((this.rpm - 2600) / 3800, 0, 1) * (0.25 + 0.75 * to.load) * to.ignition - this.spool) * (1 - Math.exp(-dt / (to.load > 0.5 ? 0.28 * (kind.lag ?? 1) : kind.volley ? 2.5 : 0.5)));

    if (kind.hybrid) {
      this.awake = to.speed > (this.awake ? kind.hybrid.sleeps : kind.hybrid.wakes);
      this.wake += ((this.awake ? 1 : 0) - this.wake) * (1 - Math.exp(-dt / 0.14));
    }
    const running = to.ignition > 0.5 && (!kind.hybrid || this.awake);
    if (kind.cams) {
      const wild = this.rpm > kind.cams - (this.cam > 0.5 ? 300 : 0) && this.load > 0.3 ? 1 : 0;
      this.cam += (wild - this.cam) * (1 - Math.exp(-dt / 0.025));
    }
    const { cam } = this;
    const off = this.load < 0.2 && this.rpm > 3800;
    const pops = kind.pops ?? 0.1;
    if (off) this.volleyIn -= dt;
    else {
      // The first bang comes right after the lift.
      this.volleyLeft = 0;
      this.volleyIn = 0.05;
    }
    const limp = (kind.limp ?? 0) * clamp((3000 - this.rpm) / 900, 0, 1) * (1 - this.load);
    const drive = 1.3 + 2.4 * this.load;
    const shut = kind.shut ?? 0.42;
    const level = (shut + (1 - shut) * this.load) * (kind.level ?? 1) * (kind.cams ? 0.78 + 0.34 * cam : 1) * (kind.hybrid ? this.wake : 1);
    const [topOff, topMore] = kind.top ?? [1700, 1500];
    const boom = kind.boom?.[1] ?? 0;
    // The boom takes over from the chest, which would drag the sound down to a flutter at idle.
    const chest = boom ? 0 : 0.45;
    const rear = 0.5 + 0.5 * to.behind;
    const raspMix = (0.25 + 0.6 * this.load) * (0.7 + 0.6 * rear) * (1 + 0.9 * cam);
    const cycle = (kind.revs ?? 1) / (120 * sr);
    const whistleInc = ((3100 + 5600 * this.spool) * pitch * 2 * Math.PI) / sr;
    const whistleAmp = 0.009 * (kind.turbo ?? 1) * this.spool * this.spool * (0.45 + 0.55 * this.load) * (1.3 - 0.6 * rear);
    const gearInc = ((to.speed / (2 * Math.PI * 0.33)) * 41 * pitch * 2 * Math.PI) / sr;
    const shaftInc = ((this.rpm / 60) * 19 * pitch * 2 * Math.PI) / sr;
    const gearAmp = 0.005 * clamp(to.speed / 25, 0, 1) * (0.35 + 0.65 * this.load);
    // Off the engine's own notes, or it would hide behind them.
    const chargerInc = ((this.rpm / 60) * 11.3 * pitch * 2 * Math.PI) / sr;
    const chargerAmp = (kind.charger ?? 0) * to.ignition * clamp(this.rpm / 3500, 0, 1) * (0.12 + 0.88 * this.load) * (1.25 - 0.5 * rear);
    this.intakeF.set(280 + this.rpm * 0.05, 1.1);
    // Opening the throttle opens the sound; it never gets shrill.
    this.toneF.set(topOff + (kind.bright ?? 0) + topMore * this.load + 1000 * cam, 0.6);

    for (let i = 0; i < n; i++) {
      const u = i / n;
      const load = load0 + (this.load - load0) * u;
      const step = this.crank(rpm0 + (this.rpm - rpm0) * u) * cycle * pitch * this.tune;
      this.phase += step;
      if (this.cut > 0) this.cut -= 1 / sr;
      this.limitPhase += 15 / sr;
      if (this.limitPhase >= 1) this.limitPhase -= 1;

      // Has the next cylinder fired?
      const due = kind.fires[this.next];
      const wrapped = this.phase >= 1;
      if (wrapped || (this.next !== 0 && this.phase >= due)) {
        const cyl = this.next;
        // It fired a little before this sample: that keeps the top of the note clean.
        const late = clamp((wrapped && cyl === 0 ? this.phase - 1 : this.phase - due) / step, 0, 1);
        if (wrapped && cyl === 0) this.phase -= 1;
        this.next = (cyl + 1) % kind.fires.length;
        if (running) {
          const cutOut = this.cut > 0 || (to.limiter > 0.5 && this.limitPhase > 0.45);
          const miss = to.misfire > 0 && noise.unit() < to.misfire * 0.4;
          if (cutOut || miss) {
            // Unburnt fuel goes down the pipe...
            this.bangNext ||= noise.unit() < 0.6;
            // The recording runs on through a gear change, or it leaves a hole; the bang marks it.
            this.firing = this.cut > 0 ? 1 : 0.35;
          } else {
            this.firing = 1;
            let a = kind.amps[cyl] * (shut + (1 - shut) * load) * (1 + 0.07 * noise.next());
            this.puffs = (this.puffs + 1) % LIMP.length;
            a *= 1 - limp * LIMP[this.puffs];
            if (off && noise.unit() < pops) this.bangNext = true;
            const shot = kind.volley && off && this.volleyIn <= 0 ? this.fireVolley(kind.volley) : 0;
            if (this.bangNext || shot) {
              // ...and goes off with a bang.
              this.bangNext = false;
              const force = shot || (0.35 + 0.65 * noise.unit() ** 1.5) * (kind.popForce ?? 1);
              this.shot += shot;
              this.bang += force;
              this.crack += force;
              a *= 1.5;
            }
            this.slow += a * (1 - late * (1 - this.slowK));
            this.fast += a * (1 - late * (1 - this.fastK));
          }
        }
      }

      const w = noise.next();
      this.slow *= this.slowK;
      this.fast *= this.fastK;
      this.bang *= this.bangK;
      this.crack *= this.crackK;
      const pulse = this.slow - this.fast;
      const x = pulse * (1 + 0.2 * w * (0.4 + load)) + this.bang * w * 1.5 + this.bang * 0.5;

      // The exhaust: a long pipe closed at the engine, and the manifold's short ring.
      const back = pipe[(this.at - this.pipeLen) & mask];
      const near = pipe[(this.at - this.manifoldLen) & mask];
      this.pipeLow += (back - this.pipeLow) * 0.24;
      this.manifoldLow += (near - this.manifoldLow) * 0.3;
      const p = x - 0.55 * this.pipeLow + 0.2 * this.manifoldLow;
      pipe[this.at & mask] = p;
      this.at = (this.at + 1) & mask;
      this.dc += (p - this.dc) * 0.006;
      const s = p - this.dc;

      this.bodyF.run(s);
      this.raspF.run(s);
      this.chestF.run(s);
      if (boom) this.boomF.run(s);
      // Weight under the note: half the firing rate, and the chest of the exhaust.
      this.subPhase += step * kind.fires.length * (kind.under ?? 0.5);
      if (this.subPhase >= 1) this.subPhase -= 1;
      const sub = Math.sin(6.2831853 * this.subPhase) * this.smooth;
      this.smooth += ((running ? 0.09 + 0.1 * load : 0) - this.smooth) * 0.0008;
      const thick = s * 0.3 + this.chestF.low * chest + this.boomF.band * boom + this.bodyF.band * 1.25 + this.raspF.band * raspMix * 1.5 + sub;
      this.toneF.run(soft(thick * drive) * level + soft(this.crack * w * 2.4) * 0.5);
      let y = this.toneF.low;
      if (this.revTape) y = this.tape(y, step, load, running ? this.firing : 0);

      if (this.shot > 0.001) {
        // Out in the open, not down the pipe: a low thump of burning fuel with a hard edge on it.
        this.shot *= this.shotK;
        this.shotF.run(w * this.shot);
        y += soft(this.shotF.low * 5 + this.shotF.band * 1.5 + w * this.shot * this.shot * 0.22) * 0.62;
      }

      // Air going in, the turbo and the gears.
      this.intakeF.run(w * this.slow);
      y += this.intakeF.band * 0.3 * (kind.intake ?? 1) * (1 + 1.2 * cam) * load * (1.2 - 0.6 * rear);
      this.whistle += whistleInc;
      if (this.whistle > 6.2831853) this.whistle -= 6.2831853;
      y += Math.sin(this.whistle) * whistleAmp * (1 + 0.5 * w);
      if (gearAmp > 0.001) {
        this.gearPhase += gearInc;
        if (this.gearPhase > 6.2831853) this.gearPhase -= 6.2831853;
        this.shaftPhase += shaftInc;
        if (this.shaftPhase > 6.2831853) this.shaftPhase -= 6.2831853;
        y += (Math.sin(this.gearPhase) + 0.6 * Math.sin(this.shaftPhase) + 0.35 * Math.sin(2 * this.gearPhase)) * gearAmp;
      }
      if (chargerAmp > 0.0005) {
        this.chargerPhase += chargerInc;
        if (this.chargerPhase > 6.2831853) this.chargerPhase -= 6.2831853;
        // A little noise in it: lobes chopping air, not a flute.
        y += (Math.sin(this.chargerPhase) + 0.45 * Math.sin(2 * this.chargerPhase) + 0.18 * Math.sin(3 * this.chargerPhase)) * chargerAmp * (0.8 + 0.5 * w);
      }
      if (this.flutter.playing) y += this.flutter.next(w);
      out[i] += y;
    }
  }
}
