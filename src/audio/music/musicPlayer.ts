/** Plays a track's song in the browser, a bar at a time, as the conductor says. */
import type { RaceTimeline } from '../../sim/types';
import type { SoundPlayer } from '../player';
import { Conductor, raceMoments, type Cue } from './conductor';
import { barSeconds, songFor, type Song } from './songs';

const FILES = import.meta.glob<string>('../../../assets/music/*.ogg', { query: '?url', import: 'default', eager: true });
const STORE = 'rallyx-music';
/** Loudness against the race sound with the music slider at the top. */
const LEVEL = 0.9;
/** Bars are chosen this long (s) before they start. */
const AHEAD = 0.15;
/** Cuts between parts (s): in just before the beat, out just after it. */
const CUT_IN = 0.008;
const CUT_OUT = 0.04;

export interface MusicMoment {
  /** Race time. */
  t: number;
  /** Race seconds per real second: 0 while the race waits for a replay. */
  rate: number;
  /** 'hold' keeps its place in the song, 'off' forgets it. */
  mode: 'race' | 'reel' | 'hold' | 'off';
}

interface Voice {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

export class MusicPlayer {
  readonly song: Song | null;
  volume = 0.6;
  muted = false;
  /** Something the page shows has changed. */
  onChange: () => void = () => {};
  /** Every part change, for tests. */
  tap: ((part: string, cue: Cue, at: number) => void) | null = null;

  private buffer: AudioBuffer | null = null;
  /** The song with the race's own ups and downs, then the viewer's volume. */
  private bus: GainNode | null = null;
  private slider: GainNode | null = null;
  private conductor: Conductor | null = null;
  private voice: Voice | null = null;
  /** The bar that is playing, and when the next one starts (audio clock). */
  private bar: number | null = null;
  private nextAt = 0;
  private lastT = 0;

  constructor(
    trackId: string,
    private readonly speaker: SoundPlayer,
  ) {
    this.song = songFor(trackId);
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? '{}') as { volume?: number; muted?: boolean };
      if (typeof saved.volume === 'number' && saved.volume >= 0 && saved.volume <= 1) this.volume = saved.volume;
      this.muted = saved.muted === true;
    } catch {
      // No storage, or something else in it: the defaults will do.
    }
    if (this.song) void this.load(this.song).catch((err: unknown) => console.warn('no music:', err));
  }

  setRace(tl: RaceTimeline) {
    if (this.song) this.conductor = new Conductor(this.song, raceMoments(tl));
    this.stop(0.3);
    this.bar = null;
  }

  setVolume(v: number) {
    this.volume = v;
    this.muted = v === 0;
    this.apply();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (!this.muted && this.volume === 0) this.volume = 0.6;
    this.apply();
  }

  /** Call every frame. */
  update({ t, rate, mode }: MusicMoment) {
    const { song, conductor, bus } = this;
    const ctx = bus?.context;
    if (!song || !conductor || !bus || !ctx || !this.buffer || ctx.state !== 'running') return;
    if (mode === 'hold' || mode === 'off') {
      this.stop(mode === 'hold' ? 0.15 : 1.5);
      if (mode === 'off') {
        this.bar = null;
        conductor.part = '';
      }
      return;
    }
    // Back to the grid: come in afresh, so lights out is on the beat again.
    if (t < this.lastT - 1 && t < conductor.race.lights) this.stop(0.15);
    this.lastT = t;
    const now = ctx.currentTime;
    const length = barSeconds(song);
    if (!this.voice) {
      const start = now + 0.03;
      if (start < this.nextAt) return;
      const pickup = mode === 'race' ? conductor.pickup(t, rate) : null;
      if (pickup !== null) {
        this.bar = Math.floor(pickup);
        this.play(pickup, start, 0.03);
        this.nextAt = start + (this.bar + 1 - pickup) * length;
        this.tap?.(conductor.part, { bar: this.bar, gainDb: 0 }, start);
        return;
      }
      this.nextAt = start;
    }
    // The page stood still for a while and the song played on.
    while (this.voice && this.bar !== null && this.nextAt + length < now) {
      this.bar++;
      this.nextAt += length;
    }
    if (this.nextAt - now > AHEAD) return;

    const at = Math.max(now, this.nextAt);
    const cue = conductor.next(this.bar, t + (at - now) * rate, rate, mode === 'reel');
    this.tap?.(conductor.part, cue, at);
    if (cue.bar === null) this.stop(0.5);
    else if (!this.voice || this.bar === null || cue.bar !== this.bar + 1) {
      this.stop(CUT_OUT, at);
      this.play(cue.bar, at, CUT_IN);
    }
    bus.gain.setTargetAtTime(this.loudness(cue.gainDb), at, 0.2);
    this.bar = cue.bar;
    this.nextAt = at + length;
  }

  private async load(song: Song) {
    const url = FILES[`../../../assets/music/${song.file}`];
    if (!url) throw new Error(`${song.file} is not in assets/music`);
    const out = await this.speaker.output;
    const file = await fetch(url);
    if (!file.ok) throw new Error(`${song.file}: ${file.status}`);
    this.buffer = await out.context.decodeAudioData(await file.arrayBuffer());
    this.bus = out.context.createGain();
    this.bus.gain.value = this.loudness(0);
    this.slider = out.context.createGain();
    this.bus.connect(this.slider).connect(out);
    this.apply();
  }

  private loudness(db: number): number {
    return LEVEL * 10 ** ((db + (this.song?.gainDb ?? 0)) / 20);
  }

  /** From a place in the song (bars) at a time, fading in up to it. */
  private play(bar: number, at: number, fade: number) {
    const { song, bus, buffer } = this;
    if (!song || !bus || !buffer) return;
    const ctx = bus.context;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.connect(gain).connect(bus);
    source.onended = () => gain.disconnect();
    const from = Math.max(ctx.currentTime, at - fade);
    gain.gain.setValueAtTime(0, from);
    gain.gain.linearRampToValueAtTime(1, from + fade);
    source.start(from, Math.max(0, song.firstBeat + bar * barSeconds(song) - (at - from)));
    this.voice = { source, gain };
  }

  private stop(fade: number, at = this.bus?.context.currentTime ?? 0) {
    if (!this.voice) return;
    const { source, gain } = this.voice;
    gain.gain.setValueAtTime(1, at);
    gain.gain.linearRampToValueAtTime(0, at + fade);
    source.stop(at + fade);
    this.voice = null;
    this.nextAt = 0;
  }

  private apply() {
    // Squared: the slider feels even to the ear.
    this.slider?.gain.setTargetAtTime(this.muted ? 0 : this.volume ** 2, this.slider.context.currentTime, 0.03);
    try {
      localStorage.setItem(STORE, JSON.stringify({ volume: this.volume, muted: this.muted }));
    } catch {
      // Not saved, still applied.
    }
    this.onChange();
  }
}
