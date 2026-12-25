/** Plays the mixer in the browser: starts it when the browser allows sound, and keeps the volume. */
import processorUrl from './synth/processor.ts?worker&url';
import deepEngineUrl from '../../assets/sounds/deep-engine.wav?url';
import type { MixerMessage } from './synth/protocol';
import { readRecording } from './synth/recorded';

const STORE = 'rallyx-sound';

export class SoundPlayer {
  volume = 0.7;
  muted = false;
  /** Something the page shows has changed. */
  onChange: () => void = () => {};
  /** Also gets every message, for recording a race's sound. */
  tap: ((m: MixerMessage) => void) | null = null;

  private ctx: AudioContext | null = null;
  private node: AudioWorkletNode | null = null;
  private out: GainNode | null = null;
  /** Where everything that follows this player's volume goes. Waits for the sound to be set up. */
  readonly output: Promise<GainNode>;
  private ready!: (out: GainNode) => void;
  /** The last grid: the mixer needs it if it starts after the race did. */
  private grid: MixerMessage | null = null;

  constructor() {
    this.output = new Promise((done) => (this.ready = done));
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? '{}') as { volume?: number; muted?: boolean };
      if (typeof saved.volume === 'number' && saved.volume >= 0 && saved.volume <= 1) this.volume = saved.volume;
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

  setVolume(v: number) {
    this.volume = v;
    this.muted = v === 0;
    this.apply();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (!this.muted && this.volume === 0) this.volume = 0.7;
    this.apply();
  }

  private async start() {
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    this.ctx = ctx;
    await ctx.audioWorklet.addModule(processorUrl);
    this.node = new AudioWorkletNode(ctx, 'race-sound', { numberOfInputs: 0, outputChannelCount: [2] });
    this.out = ctx.createGain();
    this.node.connect(this.out).connect(ctx.destination);
    this.ready(this.out);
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
    // Squared: the slider feels even to the ear.
    if (this.out && this.ctx) this.out.gain.setTargetAtTime(this.muted ? 0 : this.volume ** 2 * 1.6, this.ctx.currentTime, 0.03);
    try {
      localStorage.setItem(STORE, JSON.stringify({ volume: this.volume, muted: this.muted }));
    } catch {
      // Not saved, still applied.
    }
    this.onChange();
  }
}
