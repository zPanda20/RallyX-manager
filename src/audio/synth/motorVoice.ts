/**
 * An electric racing car: no cylinders, no gears, no turbo. The note follows the
 * wheels, so it climbs in one long sweep and never drops for a gear change.
 *
 * Three things make it: the motor and its reduction gear, a set of tones tied to
 * how fast the rotor turns; the inverter, which steps up through fixed notes as
 * the car pulls away, like a metro train; and the brake the motor turns into
 * when the driver lifts. All of it is roughened, or it becomes a flute.
 */
import { clamp, type Noise, soft, Svf } from './dsp';
import type { EngineTarget } from './engineVoice';

/** Rotor turns a second for each metre a second the car does: a single 10 to 1 gear. */
const ROTOR = 4.9;
/** The rotor's tones: how many times a turn, and how strong under power and off it. */
const TONES: [order: number, power: number, lift: number][] = [
  [2, 0.62, 0.3],
  [4, 0.5, 0.2],
  [6, 0.1, 0.42],
  [8.06, 0.3, 0.12],
  [13.2, 0.13, 0.1],
];
/** The inverter's notes as the car pulls away (Hz), one for every STEP metres a second. */
const NOTES = [294, 330, 370, 415, 466, 523, 587];
const STEP = 1.9;
/** What makes one motor different from another. */
export interface MotorStyle {
  /** Rotor speed against ROTOR: less is lower. */
  gear: number;
  tones: [order: number, power: number, lift: number][];
  /** How loud the inverter's stepping notes are. */
  steps: number;
  /** How rough the whole sound is. */
  rough: number;
  /** Nothing much is heard above this (Hz), off the throttle. */
  top: number;
  /** How loud it is next to a car with nothing but a motor; 1 if left out. */
  level?: number;
  /** Rotor turns a second while the car stands still; 6 if left out. */
  idle?: number;
}
const USUAL: MotorStyle = { gear: 1, tones: TONES, steps: 1, rough: 1, top: 1500 };
const TAU = 2 * Math.PI;

export class MotorVoice {
  private speed = 0;
  private load = 0;
  private on = 0;
  private readonly phases = TONES.map(() => 0);
  private notePhase = 0;
  private note = NOTES[0];
  private rotorPhase = 0;
  private rough = 0;
  private readonly air: Svf;
  private readonly tone: Svf;

  constructor(
    private readonly sr: number,
    private readonly noise: Noise,
    private readonly tune: number,
    private readonly style: MotorStyle = USUAL,
  ) {
    this.air = new Svf(sr, 240, 0.8);
    this.tone = new Svf(sr, 2400, 0.6);
  }

  /** Add `n` samples into `out`, `share` of the usual loudness. */
  render(out: Float32Array, n: number, to: EngineTarget, pitch: number, share = 1) {
    const { sr, noise, style } = this;
    const { tones } = style;
    const dt = n / sr;
    this.speed += (to.speed - this.speed) * (1 - Math.exp(-dt / 0.05));
    this.load += (to.load - this.load) * (1 - Math.exp(-dt / 0.045));
    this.on += ((to.ignition > 0.5 ? 1 : 0) - this.on) * (1 - Math.exp(-dt / 0.12));
    const { speed, load, on } = this;
    const going = clamp(speed / 9, 0, 1);
    const rotor = ((style.idle ?? 6) + speed * ROTOR * style.gear) * pitch * this.tune;
    // A damaged motor stutters instead of missing a beat.
    const sick = 1 - 0.7 * to.misfire * (noise.unit() < 0.3 ? 1 : 0);
    const level = on * sick * (0.3 + 0.7 * going) * (0.5 + 0.5 * load);
    const pulling = on * clamp(1 - (speed - 9) / 5, 0, 1) * (0.12 + 0.88 * load) * 0.4 * style.steps;
    const note = NOTES[Math.min(NOTES.length - 1, Math.floor(speed / STEP))];
    const rear = (0.8 + 0.2 * to.behind) * (style.level ?? 1) * share;
    this.tone.set(style.top + 1700 * load, 0.6);
    this.air.set(150 + speed * 7, 0.8);
    const inc = tones.map(([order]) => (TAU * order * rotor) / sr);
    const amp = tones.map(([, power, lift]) => lift + (power - lift) * load);

    for (let i = 0; i < n; i++) {
      const w = noise.next();
      this.rough += (w - this.rough) * 0.06;
      this.rotorPhase = (this.rotorPhase + (TAU * rotor) / sr) % TAU;
      let y = 0;
      for (let k = 0; k < tones.length; k++) {
        this.phases[k] = (this.phases[k] + inc[k]) % TAU;
        const a = this.phases[k];
        // The second harmonic gives the tones an edge.
        y += (Math.sin(a) + 0.35 * Math.sin(2 * a + 0.6)) * amp[k];
      }
      // The rotor is never quite in balance, and the gear teeth grind.
      y *= (1 + 0.28 * style.rough * Math.sin(this.rotorPhase)) * (1 + 1.5 * style.rough * this.rough);
      this.note += (note - this.note) * 0.004;
      this.notePhase = (this.notePhase + (TAU * this.note * pitch * this.tune) / sr) % TAU;
      const step = Math.sin(this.notePhase) + 0.5 * Math.sin(2 * this.notePhase) + 0.3 * Math.sin(3 * this.notePhase);
      this.air.run(w);
      this.tone.run(soft((y * level + step * pulling * (1 + this.rough)) * 1.25) + this.air.band * 0.3 * going * on);
      out[i] += this.tone.low * 0.92 * rear;
    }
  }
}
