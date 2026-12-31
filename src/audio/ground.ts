/** What the loose part of each track is made of, and so how it sounds. */
import { fordsOf, iceOf, type Stretches } from '../broadcast/wetSpots';
import { FLAG } from '../sim/types';
import type { Weather } from '../sim/types';
import type { CarSample } from '../sim/timelineReader';
import type { Track } from '../track/track';
import type { TrackDef } from '../track/trackTypes';
import { MATERIALS, type Material } from './synth/protocol';

type Loose = 'gravel' | 'sand' | 'dirt';

/** By theme, following how docs/tracks.md describes each track. */
const THEME_LOOSE: Record<string, Loose> = {
  highland: 'dirt',
  mediterranean: 'gravel',
  nordic: 'gravel',
  ardennes: 'gravel',
  cape: 'sand',
  anatolia: 'dirt',
  laurentian: 'dirt',
  pampa: 'dirt',
  harbourfront: 'sand',
  yas: 'sand',
  alpine: 'gravel',
  luanda: 'dirt',
  outback: 'dirt',
  rajasthan: 'sand',
  iceland: 'gravel',
  mexico: 'dirt',
  brazil: 'dirt',
  silverstone: 'gravel',
  breton: 'gravel',
  jakarta: 'dirt',
  japan: 'gravel',
  puertorico: 'sand',
  colombia: 'dirt',
  namib: 'sand',
  normandy: 'sand',
  smoky: 'dirt',
  pikes: 'gravel',
};

/** Angola runs from red earth down onto the beach: below this height (m) it is sand. */
const BEACH: Record<string, number> = { luanda: 1.2 };

const themeOf = (def: TrackDef) => def.scenery.find((t) => t.type === 'theme');

/** A track can say so itself with `loose` on its theme tag. */
export function looseOf(def: TrackDef): Loose {
  const theme = themeOf(def);
  const own = theme?.loose;
  if (own === 'gravel' || own === 'sand' || own === 'dirt') return own;
  return THEME_LOOSE[String(theme?.name)] ?? 'gravel';
}

export class Ground {
  private readonly fords: Stretches;
  private readonly ice: Stretches;
  private readonly loose: Loose;
  private readonly beach: number;

  constructor(track: Track) {
    this.fords = fordsOf(track);
    this.ice = iceOf(track);
    this.loose = looseOf(track.def);
    this.beach = BEACH[String(themeOf(track.def)?.name)] ?? -Infinity;
  }

  /** Index into MATERIALS under a car, or -1 in the air. */
  under(s: CarSample, weather: Weather): number {
    if (s.flags & FLAG.airborne) return -1;
    let m: Material = weather === 'dry' ? 'asphalt' : weather;
    if (this.fords.has(s.x, s.z)) m = 'water';
    else if (this.ice.has(s.x, s.z)) m = 'ice';
    else if (s.flags & FLAG.dirt) m = weather === 'wet' ? 'mud' : s.y < this.beach ? 'sand' : this.loose;
    return MATERIALS.indexOf(m);
  }
}
