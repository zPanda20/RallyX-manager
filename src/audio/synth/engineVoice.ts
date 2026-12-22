/**
 * One rally engine, built the way the real sound is: every cylinder that fires
 * sends a pulse down an exhaust that rings at its own pitches. On top come the
 * turbo's whistle and flutter, the straight-cut gears, and the bangs of the
 * anti-lag and the rev limiter.
 */
import { clamp, decay, Noise, soft, Svf } from './dsp';

interface EngineKind {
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
}

/** Three characters, so a pack is a mix of voices. Teams share one. */
export const ENGINES: EngineKind[] = [
  // Straight four: hard, even bark.
  { fires: [0, 0.25, 0.5, 0.75], amps: [1, 0.78, 1.1, 0.86], pipe: 5.4, manifold: 1.25, body: 640, rasp: 2300 },
  // Straight five: the old Group B warble.
  { fires: [0, 0.2, 0.4, 0.6, 0.8], amps: [1, 0.74, 1.05, 0.82, 0.93], pipe: 6.3, manifold: 1.5, body: 520, rasp: 1950 },
  // Flat four with uneven pipes: an off-beat burble.
  { fires: [0, 0.275, 0.5, 0.775], amps: [1.08, 0.6, 1, 0.66], pipe: 7.1, manifold: 1.75, body: 430, rasp: 1700 },
];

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
  private flutter = 0;
  private flutterPhase = 0;
  private whistle = 0;
  private gearPhase = 0;
  private shaftPhase = 0;
  private limitPhase = 0;
  /** Seconds left of the ignition cut of an upshift. */
  private cut = 0;
  private bangNext = false;
  private dc = 0;

  private readonly bodyF: Svf;
  private readonly raspF: Svf;
  private readonly intakeF: Svf;
  private readonly flutterF: Svf;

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
    this.slowK = decay(0.0017, sr);
    this.fastK = decay(0.0002, sr);
    this.bangK = decay(0.011, sr);
    this.crackK = decay(0.0022, sr);
    this.bodyF = new Svf(sr, this.kind.body * tune, 1.6);
    this.raspF = new Svf(sr, this.kind.rasp * tune, 1.3);
    this.intakeF = new Svf(sr, 900, 1.1);
    this.flutterF = new Svf(sr, 2100, 1.4);
    this.phase = this.noise.unit();
    this.next = this.kind.fires.findIndex((f) => f > this.phase);
    if (this.next < 0) this.next = 0;
  }

  /** Up or down a gear: the ignition cuts for a moment, then the fuel left in the pipe goes off. */
  shift(up: boolean) {
    if (up) this.cut = 0.055;
    else this.bangNext = this.noise.unit() < 0.5;
  }

  /** Add `n` samples into `out`. */
  render(out: Float32Array, n: number, to: EngineTarget, pitch: number) {
    const { sr, noise, kind, pipe, mask } = this;
    const dt = n / sr;
    // Revs and throttle glide, so 60 updates a second don't step.
    const rpm0 = this.rpm;
    this.rpm += (to.rpm - this.rpm) * (1 - Math.exp(-dt / 0.022));
    const load0 = this.load;
    this.load += (to.load - this.load) * (1 - Math.exp(-dt / 0.03));
    // Lifting off with the turbo spinning: the flutter.
    if (to.load < 0.25 && this.load > 0.25 && this.spool > 0.55 && this.flutter < 0.05) this.flutter = this.spool;
    this.spool += (clamp((this.rpm - 2600) / 3800, 0, 1) * (0.25 + 0.75 * to.load) * to.ignition - this.spool) * (1 - Math.exp(-dt / (to.load > 0.5 ? 0.28 : 0.5)));

    const running = to.ignition > 0.5;
    const off = this.load < 0.2 && this.rpm > 3800;
    const drive = 1.3 + 2.4 * this.load;
    const level = 0.42 + 0.58 * this.load;
    const rear = 0.5 + 0.5 * to.behind;
    const raspMix = (0.25 + 0.6 * this.load) * (0.7 + 0.6 * rear);
    const cycle = 1 / (120 * sr);
    const whistleInc = ((3100 + 5600 * this.spool) * pitch * 2 * Math.PI) / sr;
    const whistleAmp = 0.016 * this.spool * this.spool * (0.45 + 0.55 * this.load) * (1.3 - 0.6 * rear);
    const gearInc = ((to.speed / (2 * Math.PI * 0.33)) * 41 * pitch * 2 * Math.PI) / sr;
    const shaftInc = ((this.rpm / 60) * 19 * pitch * 2 * Math.PI) / sr;
    const gearAmp = 0.022 * clamp(to.speed / 25, 0, 1) * (0.35 + 0.65 * this.load);
    const flutterK = decay(0.17, sr);
    this.intakeF.set(500 + this.rpm * 0.11, 1.1);

    for (let i = 0; i < n; i++) {
      const u = i / n;
      const load = load0 + (this.load - load0) * u;
      const step = (rpm0 + (this.rpm - rpm0) * u) * cycle * pitch * this.tune;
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
          } else {
            let a = kind.amps[cyl] * (0.42 + 0.58 * load) * (1 + 0.07 * noise.next());
            if (off && noise.unit() < 0.1) this.bangNext = true;
            if (this.bangNext) {
              // ...and goes off with a bang.
              this.bangNext = false;
              const force = 0.35 + 0.65 * noise.unit() ** 1.5;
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
      let y = soft((s * 0.55 + this.bodyF.band * 0.9 + this.raspF.band * raspMix * 1.8) * drive) * level;
      y += soft(this.crack * w * 2.4) * 0.6;

      // Air going in, the turbo and the gears.
      this.intakeF.run(w * this.slow);
      y += this.intakeF.band * 0.3 * load * (1.2 - 0.6 * rear);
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
      if (this.flutter > 0.02) {
        this.flutter *= flutterK;
        this.flutterPhase += (13 + 13 * this.flutter) / sr;
        if (this.flutterPhase >= 1) this.flutterPhase -= 1;
        this.flutterF.run(w);
        y += this.flutterF.band * this.flutter * 0.55 * (1 - this.flutterPhase) ** 2;
      }
      out[i] += y;
    }
  }
}
