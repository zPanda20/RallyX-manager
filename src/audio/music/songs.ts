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
  /** Where the recording slips off its own beat: from `bar` on, everything is `late` seconds later. The game cuts the slip out. */
  slips?: { bar: number; late: number }[];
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

/** Where a place in the song (bars, not always whole) is in the file (s). */
export function placeInFile(song: Song, bar: number): number {
  const late = (song.slips ?? []).reduce((sum, s) => (bar >= s.bar ? sum + s.late : sum), 0);
  return song.firstBeat + late + bar * barSeconds(song);
}

/** The recording runs straight on from the bar before into this one. */
export const runsOn = (song: Song, bar: number) => !song.slips?.some((s) => s.bar === bar);
