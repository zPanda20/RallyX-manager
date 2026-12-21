/** Race simulation types. No rendering code anywhere under src/sim. */

export interface DriverRatings {
  pace: number;
  racecraft: number;
  aggression: number;
  consistency: number;
  starts: number;
  gravel: number;
  tarmac: number;
  jumps: number;
}

export interface DriverDef {
  id: string;
  team: string;
  name: string;
  /** Three-letter code for the timing tower. */
  code: string;
  number: number;
  ratings: DriverRatings;
}

export interface TeamDef {
  id: string;
  name: string;
  short: string;
  colours: [string, string];
}

export type JokerPlan = 'early' | 'mid' | 'late' | 'reactive';

/** Pre-race calls. Only the joker plan matters in milestone 2; the rest arrive with the physics layer. */
export interface RaceCalls {
  joker: JokerPlan;
}

export interface Entry {
  driver: DriverDef;
  calls: RaceCalls;
}

export interface RaceSetup {
  seed: number;
  laps: number;
  /** Entries in grid order (pole first). */
  entries: Entry[];
}

export interface DramaKnobs {
  paceSpread: number;
  surfaceSkillWeight: number;
  lapVariation: number;
  mistakeRate: number;
  mistakeSpeedLoss: number;
  overtakeAttemptPerSecond: number;
  defendChance: number;
  slipstream: number;
  offLinePenaltyInside: number;
  offLinePenaltyOutside: number;
  outsideDirtBonus: number;
  contactSpeedLoss: number;
  contactMinClosing: number;
  reactionBase: number;
  reactionSpread: number;
  launchSpread: number;
  jokerMissPenalty: number;
  startHold: number;
}

export type RaceEventType =
  | 'lights-out'
  | 'lap'
  | 'overtake'
  | 'joker-in'
  | 'joker-out'
  | 'mistake'
  | 'contact'
  | 'fastest-lap'
  | 'finish'
  | 'penalty';

export interface RaceEvent {
  t: number;
  type: RaceEventType;
  /** Car indices (entry order). For an overtake: [passer, passed]. For contact: [hitter, hit]. */
  cars: number[];
  /** Lap number, lap time, position, penalty seconds... depending on the type. */
  value?: number;
  note?: string;
}

export interface CarResult {
  car: number;
  position: number;
  finishTime: number | null;
  penalty: number;
  totalTime: number | null;
  lapTimes: number[];
  bestLap: number | null;
  jokerLap: number | null;
  gridPosition: number;
}

/**
 * The recorded race. The renderer only ever plays this back.
 *
 * `frames` holds `frameCount` frames of `carCount * FRAME_STRIDE` floats,
 * sampled every `frameDt` seconds from t = 0.
 */
export interface RaceTimeline {
  trackId: string;
  seed: number;
  laps: number;
  carCount: number;
  frameDt: number;
  frameCount: number;
  frames: Float32Array;
  events: RaceEvent[];
  results: CarResult[];
  /** Time of lights out. */
  startTime: number;
  /** Time the last car finished. */
  endTime: number;
  /** Progress marks (m of race distance) and, per mark, the first time any car reached it. For gaps. */
  splitStep: number;
  firstReach: Float32Array;
}

/** Per-car values in a frame. */
export const F = {
  x: 0,
  y: 1,
  z: 2,
  /** Facing, three.js style: atan2(fx, fz). */
  yaw: 3,
  speed: 4,
  /** Front-wheel steer (rad, positive = left, the car's +X). */
  steer: 5,
  /** Visual slide angle (rad). */
  slide: 6,
  /** Race distance covered (m). For ordering and gaps. */
  progress: 7,
  /** Laps started (0 on the grid, 1 after crossing the line the first time...). */
  lap: 8,
  flags: 9,
} as const;
export const FRAME_STRIDE = 10;

export const FLAG = {
  onJoker: 1,
  jokerDone: 2,
  finished: 4,
  mistake: 8,
} as const;
