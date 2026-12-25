/** What the page tells the mixer: one row of numbers per car each frame, plus one-off sounds. */

import type { Recording } from './recorded';

/** What is under a tyre, by how it sounds. Damp and wet are asphalt; mud is any loose ground in the rain. */
export const MATERIALS = ['asphalt', 'gravel', 'sand', 'dirt', 'ice', 'water', 'damp', 'wet', 'mud'] as const;
export type Material = (typeof MATERIALS)[number];

/** Per-car values in a frame. */
export const C = {
  /** Engine speed (rpm). */
  rpm: 0,
  /** Throttle, 0..1. */
  load: 1,
  /** 1 while the engine runs. */
  ignition: 2,
  /** 1 while the rev limiter or launch control cuts in. */
  limiter: 3,
  /** 0 healthy .. 1 badly misfiring. */
  misfire: 4,
  gear: 5,
  /** Road speed (m/s). */
  speed: 6,
  /** How much the tyres slide, 0..1. */
  slip: 7,
  /** Index into MATERIALS, or -1 in the air. */
  material: 8,
  /** 1 while scraping along a wall. */
  scrape: 9,
  /** 1 with a flat tyre. */
  puncture: 10,
  /** How loud the car is where the camera stands. */
  gain: 11,
  /** -1 left .. 1 right. */
  pan: 12,
  /** Highest frequency that reaches the camera (Hz): distance muffles. */
  cutoff: 13,
  /** Pitch factor from the car coming or going, and from slow motion. */
  pitch: 14,
  /** 1 with the camera behind the car (exhaust), -1 in front of it. */
  behind: 15,
} as const;
export const CAR_STRIDE = 16;

export type HitKind = 'crash' | 'landing';

export type MixerMessage =
  /** The recorded engine, once the page has loaded it. */
  | { type: 'recording'; recording: Recording }
  /** A new grid: which engine each car has. */
  | { type: 'grid'; engines: number[] }
  /** `rain` 0..1. `pace` is 1 live, less in slow motion: the drops fall slower. */
  | { type: 'frame'; cars: Float32Array; crowd: number; crowdPan: number; rain: number; pace: number }
  /** `force` 0..1 picks how big the sound is. */
  | { type: 'hit'; kind: HitKind; force: number; gain: number; pan: number; cutoff: number; pitch: number }
  /** The crowd reacts, 0..1. */
  | { type: 'cheer'; amount: number }
  /** The player's sliders, as gains: engines, and every other race sound. */
  | { type: 'volume'; engines: number; effects: number }
  /** Fade everything out: paused, or a jump in time. */
  | { type: 'quiet' };
