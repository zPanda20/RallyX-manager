/** What the teams know about a race before they pick tyres. */
import type { Weather } from '../sim/types';
import { dirtShare, type TrackConditions } from '../sim/weather';
import { Track } from '../track/track';
import { trackDef } from '../track/tracks';

const dirt = new Map<string, number>();

export function conditionsAt(trackId: string, weather: Weather): TrackConditions {
  let share = dirt.get(trackId);
  if (share === undefined) dirt.set(trackId, (share = dirtShare(new Track(trackDef(trackId)))));
  return { weather, dirt: share };
}
