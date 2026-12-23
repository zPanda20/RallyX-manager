/**
 * An engine played from a real recording, cut into single engine cycles (two
 * turns of the crank) that all have the same length and are lined up with each
 * other. Picking cycles at random and fading from one group to the next follows
 * any revs without the loop being heard.
 */
import type { Noise } from './dsp';

/** Samples per cycle in the file. */
const CYCLE = 1200;
/** The file holds this many cycles at idle; the rest are at higher revs. */
const IDLE_CYCLES = 26;
/** Cycles played in one go, half of them faded into the next group. */
const GROUP = 6;

export interface Recording {
  idle: Float32Array;
  rev: Float32Array;
}

/** From a 16-bit mono WAV file with a plain 44-byte header. */
export function readRecording(file: ArrayBuffer): Recording {
  const pcm = new Int16Array(file, 44, (file.byteLength - 44) >> 1);
  const all = Float32Array.from(pcm, (v) => v / 32768);
  return { idle: all.slice(0, IDLE_CYCLES * CYCLE), rev: all.slice(IDLE_CYCLES * CYCLE) };
}

/** Plays one of the two tables. */
export class CyclePlayer {
  /** First cycle and place (in cycles) of the two groups that overlap. */
  private readonly from = [0, 0];
  private readonly at = [0, GROUP / 2];
  private readonly starts: number;

  constructor(
    private readonly data: Float32Array,
    private readonly noise: Noise,
  ) {
    this.starts = Math.floor(data.length / CYCLE) - GROUP;
    for (let k = 0; k < 2; k++) this.from[k] = this.pick();
  }

  private pick(): number {
    return Math.min(this.starts - 1, Math.floor(this.noise.unit() * this.starts));
  }

  /** Move on by `step` cycles and give the sample there. */
  next(step: number): number {
    let y = 0;
    for (let k = 0; k < 2; k++) {
      this.at[k] += step;
      if (this.at[k] >= GROUP) {
        this.at[k] -= GROUP;
        this.from[k] = this.pick();
      }
      const p = (this.from[k] + this.at[k]) * CYCLE;
      const i = Math.floor(p);
      const a = this.data[i];
      // Up and down in a soft curve: the two groups always add up to one.
      const t = 1 - Math.abs((2 * this.at[k]) / GROUP - 1);
      y += (a + (this.data[i + 1] - a) * (p - i)) * t * t * (3 - 2 * t);
    }
    return y;
  }
}
