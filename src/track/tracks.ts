/**
 * Every track in the game, by id. Static imports so Vite bundles them and the
 * Node scripts (tsx) can use the same list.
 */
import track01 from '../../tracks/track-01.json';
import track02 from '../../tracks/track-02.json';
import track03 from '../../tracks/track-03.json';
import track04 from '../../tracks/track-04.json';
import track05 from '../../tracks/track-05.json';
import track06 from '../../tracks/track-06.json';
import track07 from '../../tracks/track-07.json';
import track08 from '../../tracks/track-08.json';
import track09 from '../../tracks/track-09.json';
import track10 from '../../tracks/track-10.json';
import track11 from '../../tracks/track-11.json';
import track12 from '../../tracks/track-12.json';
import track13 from '../../tracks/track-13.json';
import track14 from '../../tracks/track-14.json';
import track15 from '../../tracks/track-15.json';
import track16 from '../../tracks/track-16.json';
import track17 from '../../tracks/track-17.json';
import track18 from '../../tracks/track-18.json';
import track19 from '../../tracks/track-19.json';
import track20 from '../../tracks/track-20.json';
import track21 from '../../tracks/track-21.json';
import track22 from '../../tracks/track-22.json';
import track23 from '../../tracks/track-23.json';
import track24 from '../../tracks/track-24.json';
import track25 from '../../tracks/track-25.json';
import track26 from '../../tracks/track-26.json';
import track27 from '../../tracks/track-27.json';
import track28 from '../../tracks/track-28.json';
import type { TrackDef } from './trackTypes';

export const TRACKS: TrackDef[] = [track01, track02, track03, track04, track05, track06, track07, track08, track09, track10, track11, track12, track13, track14, track15, track16, track17, track18, track19, track20, track21, track22, track23, track24, track25, track26, track27, track28] as unknown as TrackDef[];

export function trackDef(id: string | null | undefined): TrackDef {
  return TRACKS.find((t) => t.id === id) ?? TRACKS[0];
}

/** The display name without the "(placeholder name)" note. */
export function trackName(def: TrackDef): string {
  return def.name.replace(/\s*\(placeholder name\)\s*$/, '');
}
