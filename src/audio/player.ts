/** Plays the mixer in the browser: starts it when the browser allows sound, and keeps the volumes. */
import processorUrl from './synth/processor.ts?worker&url';
import deepEngineUrl from '../../assets/sounds/deep-engine.wav?url';
import type { MixerMessage } from './synth/protocol';
import { readRecording } from './synth/recorded';

const STORE = 'rallyx-volumes';

/** The player's sliders, 0..1. Effects is every race sound but the engines: tyres, crashes, crowd and rain. */
export interface Volumes {
  engines: number;
  effects: number;
  music: number;
}
/** The mix the game is balanced for. */
export const STANDARD: Readonly<Volumes> = { engines: 1, effects: 1, music: 0.5 };
/** Loudness of everything together. */
const MASTER = 0.784;

/** Leaves sound below 0.85 alone and rounds off what is above it, so music at full can't crackle over a loud race. */
function safety(ctx: AudioContext): WaveShaperNode {
  const knee = 0.85;
  const curve = new Float32Array(8193);
  for (let i = 0; i < curve.length; i++) {
    // The node takes -1..1, which stands for -3..3 here.
    const x = (i / 4096 - 1) * 3;
    const over = Math.abs(x) - knee;
    curve[i] = over <= 0 ? x : Math.sign(x) * (knee + (1 - knee) * Math.tanh(over / (1 - knee)));
  }
  const node = ctx.createWaveShaper();
  node.curve = curve;
  return node;
}

export class SoundPlayer {
  readonly volumes: Volumes = { ...STANDARD };
  muted = false;
  /** Something the page shows has changed. */
  onChange: () => void = () => {};
  /** Also gets every message, for recording a race's sound. */
  tap: ((m: MixerMessage) => void) | null = null;

  private ctx: AudioContext | null = null;
  private node: AudioWorkletNode | null = null;
  private out: GainNode | null = null;
  private music: GainNode | null = null;
  /** Where the music slider was before the music was switched off. */
  private musicWas = STANDARD.music;
  /** Where the music goes, with its slider and mute already on it. Waits for the sound to be set up. */
  readonly output: Promise<GainNode>;
  private ready!: (out: GainNode) => void;
  /** The last grid: the mixer needs it if it starts after the race did. */
  private grid: MixerMessage | null = null;

  constructor() {
    this.output = new Promise((done) => (this.ready = done));
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? '{}') as Partial<Volumes> & { muted?: boolean };
      for (const k of Object.keys(STANDARD) as (keyof Volumes)[]) {
        const v = saved[k];
        if (typeof v === 'number' && v >= 0 && v <= 1) this.volumes[k] = v;
      }
      this.muted = saved.muted === true;
    } catch {
      // No storage, or something else in it: the defaults will do.
    }
    // A race without sound is still a race.
    void this.start().catch((err: unknown) => console.warn('no sound:', err));
  }

  /** The browser is waiting for a click before it plays anything. */
  get blocked(): boolean {
    return this.node !== null && this.ctx?.state === 'suspended' && !document.hidden;
  }

  send(m: MixerMessage) {
    this.tap?.(m);
    if (m.type === 'grid') this.grid = m;
    // While the audio thread sleeps, messages would only pile up.
    else if (this.ctx?.state !== 'running') return;
    this.node?.port.postMessage(m);
  }

  setVolume(which: keyof Volumes, v: number) {
    this.volumes[which] = v;
    // Moving a slider means wanting to hear it.
    this.muted = false;
    this.apply();
  }

  /** Back to the mix the game is balanced for. */
  reset() {
    Object.assign(this.volumes, STANDARD);
    this.muted = false;
    this.apply();
  }

  toggleMute() {
    this.muted = !this.muted;
    this.apply();
  }

  toggleMusic() {
    const { music } = this.volumes;
    if (music > 0) this.musicWas = music;
    this.volumes.music = music > 0 ? 0 : this.musicWas;
    this.apply();
  }

  private async start() {
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    this.ctx = ctx;
    await ctx.audioWorklet.addModule(processorUrl);
    this.node = new AudioWorkletNode(ctx, 'race-sound', { numberOfInputs: 0, outputChannelCount: [2] });
    this.out = ctx.createGain();
    this.music = ctx.createGain();
    // Silent until apply() below, so nothing blares at full before the saved volumes are on.
    this.out.gain.value = 0;
    this.music.gain.value = 0;
    const scale = ctx.createGain();
    scale.gain.value = 1 / 3;
    this.node.connect(this.out);
    this.music.connect(this.out);
    this.out.connect(scale).connect(safety(ctx)).connect(ctx.destination);
    this.ready(this.music);
    // The race doesn't wait for it: until it is here, that engine is made in code.
    void fetch(deepEngineUrl)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`deep engine: ${r.status}`))))
      .then((file) => this.node?.port.postMessage({ type: 'recording', recording: readRecording(file) } satisfies MixerMessage))
      .catch((err: unknown) => console.warn('no recorded engine:', err));
    if (this.grid) this.node.port.postMessage(this.grid);
    ctx.onstatechange = () => this.onChange();
    for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => this.wake());
    // A hidden tab stops the picture, so stop the sound with it.
    document.addEventListener('visibilitychange', () => (document.hidden ? void ctx.suspend() : this.wake()));
    this.apply();
    this.wake();
  }

  private wake() {
    if (this.ctx?.state === 'suspended' && !document.hidden) void this.ctx.resume();
  }

  private apply() {
    const { engines, effects, music } = this.volumes;
    // Squared: the slider feels even to the ear.
    this.node?.port.postMessage({ type: 'volume', engines: engines ** 2, effects: effects ** 2 } satisfies MixerMessage);
    if (this.out && this.music && this.ctx) {
      this.out.gain.setTargetAtTime(this.muted ? 0 : MASTER, this.ctx.currentTime, 0.03);
      // Not squared: the standard is halfway, and four times that would drown the race.
      this.music.gain.setTargetAtTime(music, this.ctx.currentTime, 0.03);
    }
    try {
      localStorage.setItem(STORE, JSON.stringify({ ...this.volumes, muted: this.muted }));
    } catch {
      // Not saved, still applied.
    }
    this.onChange();
  }
}
