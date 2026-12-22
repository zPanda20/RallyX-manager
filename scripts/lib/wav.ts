/** WAV files and simple measurements of a sound. */

/** 16-bit stereo WAV. */
export function wav(left: Float32Array, right: Float32Array, sampleRate: number): Buffer {
  const n = left.length;
  const b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * 4, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(2, 22);
  b.writeUInt32LE(sampleRate, 24);
  b.writeUInt32LE(sampleRate * 4, 28);
  b.writeUInt16LE(4, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, left[i])) * 32767), 44 + i * 4);
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, right[i])) * 32767), 46 + i * 4);
  }
  return b;
}

export interface Measured {
  /** Average loudness (dB below full scale). */
  db: number;
  peak: number;
  /** Peak over average: high for separate taps, low for a steady hiss. */
  crest: number;
  /** The middle of the spectrum (Hz): how bright it is. */
  centre: number;
}

export function measure(x: Float32Array, sampleRate: number): Measured {
  let power = 0;
  let slope = 0;
  let peak = 0;
  for (let i = 1; i < x.length; i++) {
    power += x[i] * x[i];
    slope += (x[i] - x[i - 1]) ** 2;
    peak = Math.max(peak, Math.abs(x[i]));
  }
  const rms = Math.sqrt(power / x.length) || 1e-9;
  // A sound's steepness against its size gives its (power-weighted) mean frequency.
  const centre = (Math.asin(Math.min(1, Math.sqrt(slope / (power || 1)) / 2)) * sampleRate) / Math.PI;
  return { db: 20 * Math.log10(rms), peak, crest: peak / rms, centre };
}
