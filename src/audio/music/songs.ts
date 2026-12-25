/** The soundtracks: which song a track has, and what its parts are for. No browser code. */
import songs from '../../../assets/music/songs.json';

/** Bars from the first up to, not including, the second. */
export type Bars = [number, number];

/** Starts at `from`, plays on to the end of `loop` and then goes round in it. */
export interface Loop {
  from: number;
  loop: Bars;
}

export interface Song {
  title: string;
  /** In assets/music/. */
  file: string;
  bpm: number;
  /** Where bar 0 starts in the file (s). */
  firstBeat: number;
  /** Louder or quieter than the other songs, so they all sit the same in the mix. */
  gainDb: number;
  /** On the grid. Its end lands on lights out. */
  grid: Bars;
  /** For the laps before the last one, calm to intense. Short races leave some out. */
  levels: Loop[];
  /** Its end lands on the leader starting the last lap. With little time left it starts at a later `enterAt`. */
  build: { bars: Bars; enterAt: number[] };
  /** The last lap. */
  last: Loop;
  /** Once the winner is home. */
  end: Bars;
  /** Which level goes under the top moments after the race. */
  reel: number;
}

export function songFor(trackId: string): Song | null {
  return (songs as unknown as Record<string, Song | undefined>)[trackId] ?? null;
}

/** Length of a bar (s). Every song is in 4/4. */
export const barSeconds = (song: Song) => 240 / song.bpm;
