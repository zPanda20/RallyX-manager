/**
 * Scenery tags from a track's JSON, read into typed pieces, plus the colour
 * themes they pick. Render-only: nothing here touches the race sim.
 *
 *   { "type": "theme", "name": "highland" | "mediterranean" }
 *   { "type": "paddock", "x0": .., "z0": .., "x1": .., "z1": .. }      flat service area with team trucks
 *   { "type": "grandstand", "path": "main", "from": 45, "to": 125,
 *     "side": "left" | "right", "tiers": 7 }                           covered stand with crowd
 */
import type { PathId, TrackDef } from './trackTypes';

export interface Theme {
  sky: string;
  /** Hemisphere light ground colour. */
  bounce: string;
  dirt: string;
  dirtLine: string;
  verge: string;
  runoff: string;
  grassA: string;
  grassB: string;
  heather: string;
  heatherDark: string;
  paddock: string;
  trees: string[];
  /** Share of trees drawn as round crowns (umbrella pines, holm oaks) instead of cones. */
  roundTrees: number;
  treeDensity: number;
  scrub: string[];
  farHills: string[];
  /** Scale on the scenery hills around the track. */
  hills: number;
}

export const THEMES: Record<string, Theme> = {
  // Damp upland: heather, conifers, green-grey hills (track 1).
  highland: {
    sky: '#c6d3dc',
    bounce: '#7a6c4e',
    dirt: '#c2a47a',
    dirtLine: '#ad8f66',
    verge: '#cdb892',
    runoff: '#c6b38c',
    grassA: '#7f8448',
    grassB: '#727540',
    heather: '#7a6a45',
    heatherDark: '#5f5a38',
    paddock: '#8f8d88',
    trees: ['#3d5733', '#46613a', '#34502f', '#516b3d'],
    roundTrees: 0,
    treeDensity: 1,
    scrub: ['#6f6a3c', '#7d7444', '#5d6236', '#86784a'],
    farHills: ['#71806a', '#7a876f', '#6a7764'],
    hills: 1,
  },
  // Hot and dry: straw grass, ochre earth, pines and olives, hazy blue mountains (track 2).
  mediterranean: {
    sky: '#c9dbe8',
    bounce: '#8f7a55',
    dirt: '#c79a6a',
    dirtLine: '#b3865a',
    verge: '#d8c39a',
    runoff: '#d2bb8c',
    grassA: '#9d9b5b',
    grassB: '#8e8f53',
    heather: '#a39060',
    heatherDark: '#7c7745',
    paddock: '#9a9893',
    trees: ['#4b6436', '#3f5a31', '#5b7040', '#6a7a46'],
    roundTrees: 0.65,
    treeDensity: 0.9,
    scrub: ['#8a8550', '#7c7a46', '#9a8d58', '#6f7445'],
    farHills: ['#8d9cab', '#8394a5', '#97a5b2'],
    hills: 0.45,
  },
};

export interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export interface Grandstand {
  path: PathId;
  from: number;
  to: number;
  side: 'left' | 'right';
  tiers: number;
}

export interface Scenery {
  theme: Theme;
  paddock: Rect | null;
  grandstands: Grandstand[];
}

export function readScenery(def: TrackDef): Scenery {
  const tags = def.scenery ?? [];
  const theme = tags.find((t) => t.type === 'theme') as { name?: string } | undefined;
  const paddock = tags.find((t) => t.type === 'paddock') as unknown as Rect | undefined;
  return {
    theme: THEMES[theme?.name ?? 'highland'] ?? THEMES.highland,
    paddock: paddock ? { x0: paddock.x0, z0: paddock.z0, x1: paddock.x1, z1: paddock.z1 } : null,
    grandstands: tags.filter((t) => t.type === 'grandstand') as unknown as Grandstand[],
  };
}
