/**
 * What the weather does to a race. The numbers are in config/drama.json under
 * `weather`; everything follows from one table: how much grip each tyre finds
 * on each surface, as a share of what dry tyres have on a dry track. Less grip
 * means slower corners, longer braking, bigger slides and more mistakes.
 */
import type { Track } from '../track/track';
import type { SurfaceType } from '../track/trackTypes';
import { DRAMA } from './knobs';
import type { RaceSetup, TyreCall, Weather } from './types';

/** Share of the dry grip, per surface. */
export type SurfaceGrip = Record<SurfaceType, number>;

export const DRY_GRIP: SurfaceGrip = { asphalt: 1, dirt: 1, ice: 1 };

export interface Conditions {
  grip: Record<TyreCall, SurfaceGrip>;
  /** How much of a driver's asphalt skill comes from their feel for a loose surface instead (0..1). */
  gravelFeel: number;
  /** What stiff suspension does on asphalt: 1 gains as in the dry, -1 loses as much. */
  stiffness: number;
  slip: SlipFactors;
}

/** How strongly lost grip counts: each chance is multiplied by 1 + factor x (share of grip lost). */
export interface SlipFactors {
  mistakes: number;
  spins: number;
  wheelspin: number;
  /** Slide angle in fast corners. */
  drift: SurfaceGrip;
  /** Chance per corner that the tail steps out and has to be caught, for a car with no grip left. 0: never. */
  snaps: number;
}

const config = DRAMA.weather as { conditions: Record<Weather, Conditions> };

export const conditionsFor = (setup: RaceSetup): Conditions => config.conditions[setup.weather ?? 'dry'];

/** 1 with full grip, more as grip goes. */
export const slip = (factor: number, grip: number): number => 1 + factor * (1 - grip);

/** Share of the lap that isn't asphalt (0..1). */
export function dirtShare(track: Track): number {
  const n = Math.floor(track.lapLength);
  let loose = 0;
  for (let s = 0; s < n; s++) if (track.surfaceAt('main', s) !== 'asphalt') loose++;
  return loose / n;
}

/** On a damp track, wet tyres are quicker where more of the lap than this is dirt. */
export const DAMP_WET_TYRES_FROM: number = (DRAMA.weather as { dampWetTyresFrom: number }).dampWetTyresFrom;

/** The tyres most engineers would fit. On a damp track it depends on how much of the lap is dirt. */
export function usualTyres(weather: Weather, dirt: number): TyreCall {
  if (weather === 'damp') return dirt > DAMP_WET_TYRES_FROM ? 'wet' : 'dry';
  return weather;
}

/** What the teams know when they pick tyres. */
export interface TrackConditions {
  weather: Weather;
  /** See dirtShare(). */
  dirt: number;
}
