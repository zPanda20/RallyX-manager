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
  /** Their own, for good: it never has a team in it. */
  id: string;
  team: string;
  /** Which of the team's cars they drive, from 1. The car's livery goes with it (liveries.json). */
  seat: number;
  name: string;
  /** The country, as shown on screen. */
  nationality: string;
  /** In years, at the start of a first season. Seasons saved before 24 December 2026 don't have it. */
  age?: number;
  /** Three-letter code for the timing tower. */
  code: string;
  /** The race number as painted on the car. Text when it starts with a 0 ("035"). */
  number: number | string;
  ratings: DriverRatings;
}

/** A driver without a team, for the driver market. Nobody races from this list until a team signs them. */
export interface FreeAgentDef extends Omit<DriverDef, 'team' | 'seat'> {
  /** Where they are from in the game: an id from config/regions.json. */
  region: string;
}

export interface TeamDef {
  id: string;
  name: string;
  short: string;
  colours: [string, string];
  /** The car the team runs: an id from data/cars.json. */
  car: string;
}

export type JokerPlan = 'early' | 'mid' | 'late' | 'reactive';

export type AggressionCall = 'clean' | 'balanced' | 'elbows';
export type StartCall = 'safe' | 'normal' | 'big';
export type TyreCall = 'dry' | 'wet';

/** Damp: the rain has stopped and the track is drying. Wet: it is raining. The same for the whole race. */
export type Weather = 'dry' | 'damp' | 'wet';

export interface SetupCall {
  /** -1 = full gravel bias, +1 = full tarmac bias. */
  surfaceBias: number;
  /** -1 = soft (jumps), +1 = stiff (tarmac). */
  suspension: number;
}

/** Pre-race calls (management mode sets these for your drivers; the AI picks its own). */
export interface RaceCalls {
  joker: JokerPlan;
  aggression: AggressionCall;
  start: StartCall;
  setup: SetupCall;
  tyres: TyreCall;
}

export interface Entry {
  driver: DriverDef;
  calls: RaceCalls;
  /** Multiplies the chance that the engine or the car fails, and leaves punctures alone. Default 1. The oil partner sets it (docs/series.md). */
  engineRisk?: number;
  /** A one-off livery id for this race. Leave out for the usual livery. The sim ignores it. */
  livery?: string;
  /** A car id from data/cars.json, for a team that has changed manufacturer. Leave out for the team's usual car. The sim ignores it. */
  car?: string;
}

export interface RaceSetup {
  seed: number;
  laps: number;
  /** Entries in grid order (pole first). */
  entries: Entry[];
  /** Default dry. */
  weather?: Weather;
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
  /** Chance a hard hit to the rear quarter spins the car (scaled by impact and aggression). */
  spinChance: number;
  /** Share of mistakes on the dirt that become a spin. */
  mistakeSpinShare: number;
  /** Chance a hard hit gives a puncture. */
  contactPunctureChance: number;
  /** Per car per race chance of a mechanical failure, before damage and aggression. */
  failureRate: number;
  /** Failure chance added per point of damage. */
  damageFailureFactor: number;
  jumpStartChance: number;
  jumpStartPenalty: number;
  stallChance: number;
  wheelspinChance: number;
  /** Chance of a bad landing off a big jump, before the jumps rating and suspension. */
  badLandingChance: number;
  /** Drift angle in fast corners on dirt (radians at the limit). */
  dirtSlide: number;
  /** Drift angle through tight corners and hairpins, on either surface (radians). */
  hairpinDrift: number;
}

export type RaceEventType =
  | 'lights-out'
  | 'lap'
  | 'overtake'
  /** note: 'forced' when the car was pushed into the joker, 'again' when it had already done its joker. */
  | 'joker-in'
  | 'joker-out'
  | 'mistake'
  | 'contact'
  | 'fastest-lap'
  | 'finish'
  | 'penalty'
  /** Leader change: [new leader, old leader]. note 'joker' when the joker did it. */
  | 'lead'
  /** [spinner, caused by] (caused by is missing for a solo spin). */
  | 'spin'
  /** note: 'puncture' | 'engine' | 'retired'. */
  | 'failure'
  /** Airtime over a jump; value = seconds in the air. */
  | 'jump'
  /** A bad landing; value = speed lost (m/s). */
  | 'landing'
  | 'jump-start'
  | 'stall';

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
  /** 'dnf' after a retirement. */
  status: 'finished' | 'dnf';
  note?: string;
  /** Hard contacts this car caused: the other car, and the closing speed (m/s). Missing without any. */
  hits?: { car: number; speed: number }[];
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
  weather: Weather;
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
  /** Slide angle: facing minus direction of travel (rad, + = nose left). Already included in yaw. */
  slide: 6,
  /** Race distance covered (m). For ordering and gaps. */
  progress: 7,
  /** Laps started (0 on the grid, 1 after crossing the line the first time...). */
  lap: 8,
  flags: 9,
  /** Body pitch, nose up positive (rad). Includes ground slope, airtime and landing bounce. */
  pitch: 10,
  /** Body roll, left side up positive (rad). */
  roll: 11,
  /** Smoke amount 0..1 (damage, engine failure). */
  smoke: 12,
} as const;
export const FRAME_STRIDE = 13;

export const FLAG = {
  onJoker: 1,
  jokerDone: 2,
  finished: 4,
  mistake: 8,
  airborne: 16,
  puncture: 32,
  spinning: 64,
  retired: 128,
  /** Wheelspin or a big slide on tarmac: tyre smoke (or spray, on a wet track). */
  tyreSmoke: 256,
  /** On a dirt surface: dust (or mud, on a wet track). */
  dirt: 512,
  /** Scraping a wall or barrier: sparks. */
  scrape: 1024,
  /** Just landed hard: dust or sparks burst. */
  landed: 2048,
} as const;
