/**
 * Scenery tags from a track's JSON, read into typed pieces, plus the colour
 * themes they pick. Render-only: nothing here touches the race sim.
 *
 *   { "type": "theme", "name": "highland" | "mediterranean" | "nordic" | "ardennes" | "cape" | "anatolia" | "laurentian" | "pampa" | "harbourfront" | "yas" | "alpine" | "luanda" | "rajasthan" | "outback" | "iceland" | "mexico" | "brazil" | "silverstone" | "breton" | "jakarta" | "colombia" | "japan" | "namib" | "pikes" }
 *   { "type": "paddock", "x0": .., "z0": .., "x1": .., "z1": .. }      flat service area with team trucks
 *   { "type": "grandstand", "path": "main", "from": 45, "to": 125,
 *     "side": "left" | "right", "tiers": 7, "seats"?: ["#c8262c", "#f1f1ee"] }
 *                                                                     covered stand with crowd (path may be a circuit id)
 *   { "type": "circuit", "id": "f1", "points": [[x, z], ...], "width": 13,
 *     "runoff": 9, "green"?: true, "kerbs"?: true, "walls"?: true }      a decorative race track nobody drives on
 *   { "type": "apron", "x0": .., "z0": .., "x1": .., "z1": .. }        flat paved ground (no trucks)
 *   { "type": "building", "style": "pits" | "tower" | "bridge" | "motorhomes" | "barn" | "house" | "cabin",
 *     "x0": .., "z0": .., "x1": .., "z1": .., "face"?: "north" | "south" }  boxes in the low-poly style
 *   { "type": "crowd", "path": "main", "from": 40, "to": 120, "side": "left", "depth": 12 }
 *                                                                     spectators standing on the bank beside a route
 *   { "type": "landmark", "style": "old-pits" | "modern-pits" | "stand" | "chalet" | ..., "x": .., "z": ..,
 *     "dirX": .., "dirZ": .., "length": 120, "depth"?: 10 }           a building at any angle (landmarks.ts)
 *   { "type": "barrier", "path": "main", "from": 40, "to": 120, "side": "left",
 *     "style": "tyres" | "concrete" | "blocks" | "pitwall" | "shared" | "armco" | "none", "fence"?: true }   replaces the default wall along that stretch
 *   { "type": "kerb", "path": "main", "from": 40, "to": 120, "side": "left", "width": 1.5 }
 *                                                                     painted kerb (red and yellow unless told otherwise)
 *   { "type": "ground", "points": [[x, z], ...], "colour": "#5b5046" }  a patch of ground in its own colour
 *   { "type": "mountain", "bearing": -0.7, "distance": 2700, "width": 2300, "height": 520, "cloud"?: [-0.2, 0.3] }
 *                                                                     Table Mountain on the horizon (backdrop.ts)
 *   { "type": "peaks", "distance": 3100, "height": 1150 }             a ring of snowy peaks on the horizon (backdrop.ts)
 *   { "type": "clouds", "count": 14 }                                 a few clouds in the sky
 *   { "type": "harbour", "shore": [[x, z], ...], "seaward": [0, -1], "level": 1, "farShore"?: [[x, z], ...],
 *     "boats"?: [{ "kind": "ferry" | "junk", "x": .., "z": .., "yaw": .. }] }   open water beyond a shore line (harbour.ts)
 *   { "type": "coast", "shore": [[x, z], ...], "seaward": [-1, 0], "level": -1.6, "surf": [[x, z], ...],
 *     "boats"?: [{ "x": .., "z": .., "yaw": .. }] }                   open sea: low ground shelves into it, high ground drops in as cliffs (coast.ts)
 *   { "type": "pit", "x0": .., "z0": .., "x1": .., "z1": .., "level": -9 }
 *                                                                     a hole in the ground, for a landmark that fills it in (edges on whole 5 m)
 *   { "type": "creek", "points": [[x, z], ...], "width": 24, "level": 0.6, "colour"?: ".." }
 *                                                                     a dry, sandy creek bed cut into the plain (outback.ts)
 *   { "type": "monolith", "outline": [[x, z], ...], "height": 38, "colour"?: "..", "far"?: true }
 *                                                                     a giant bare rock; "far" ones on the horizon are plainer (outback.ts)
 *   { "type": "shelf", "path": "joker", "from": .., "to": .., "level": 27, "foot": 2, "wall": 6, "reach": 40, "fade": 50, "under"?: true }
 *                                                                     land beside a stretch of road at a height of its own: canyon walls, or a drop beside a raised road (usa.ts)
 *   { "type": "glacier", "edge": [[x, z], ...], "foot": 8, "height": 60 }
 *                                                                     ice over everything north of the edge, which runs west to east (iceland.ts)
 *   { "type": "pool", "x": .., "z": .., "rx": 24, "rz": 18, "level": 4, "colour": "..", "shore"?: "..", "bergs"?: 6 }
 *                                                                     a small lake, with ice floating in it if it has `bergs` (iceland.ts)
 *   { "type": "river", "points": [[x, z], ...], "levels": [6, .., 0.2], "width": 11 }
 *                                                                     running water; over a road it is a ford (iceland.ts)
 *   { "type": "falls", "edge": [[x, z], ...], "top": 21.5, "lip": { "x0": .., "x1": .., "z": .., "under": 12 }, "pool": -1.3 }
 *                                                                     a plateau north of the edge, and a waterfall off a rock ledge a road can run under (brazil.ts)
 *   { "type": "steam", "vents": [[x, z, height], ...], "geysers": [[x, z, height], ...] }
 *                                                                     rising steam, and geysers that go up every 13 s (iceland.ts)
 *   { "type": "relief", "x": .., "z": .., "step": 40, "rows": [[..], ...] }  the real ground away from the roads, as a grid of heights (trackScene.ts)
 *   { "type": "skyline", "towers": [{ "x": .., "z": .., "w": .., "d": .., "h": .., "yaw": .., "style": .., "colour": .. }, ...] }
 *                                                                     a city of very light towers, all one mesh (city.ts)
 *   { "type": "paint", "x0": .., "z0": .., "x1": .., "z1": .., "shapes": [...] }
 *                                                                     areas and lines painted flat on the ground (groundPaint.ts)
 *   { "type": "floodlights", "height": 34, "masts": [[x, z], ...] }    tall masts, each lighting the road nearest to it (night themes)
 *   { "type": "lamps", "height": 9, "points": [[x, z], ...] }          street lamps (night themes)
 *   { "type": "palms", "points": [[x, z], ...] }                       date palms
 */
import type { PaintTag } from './groundPaint';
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
  /** Round trees with tall, full crowns down to a short trunk (oaks) instead of flat ones. */
  fullCrowns?: boolean;
  treeDensity: number;
  scrub: string[];
  farHills: string[];
  /** Scale on the scenery hills around the track. */
  hills: number;
  /** Height scale for the conifers (tall spruce in the north). Default 1. */
  treeHeight?: number;
  /** Thick forest: `trees` times as many trees round the track, and `far` big plain ones on the hills out to `reach` m. */
  forest?: { trees: number; far: number; reach: number };
  /** Height scale for the ring of distant hills. Default 1. */
  farHillHeight?: number;
  /** A city: the ground is paved and even, and trees only grow in `planted` ground patches. */
  city?: boolean;
  /** No trees, no scrub and level ground away from the road: only what the tags put there. */
  bare?: boolean;
  /** Ground above these heights (m): patches of old snow from `from`, nearly all white by `full`. No trees grow above `treeline`. */
  snow?: { from: number; full: number; treeline: number };
  /** How much the dirt varies from patch to patch (lightness, default 0.05). Dark dirt needs less. */
  dirtGrain?: number;
  /** Paved road in another colour than asphalt, such as cobbles: [beside the line, on the line]. */
  road?: [string, string];
  /** Bare rock on steep ground (cliffs): the colours of its layers, from the bottom up. */
  rock?: string[];
  /** Raced at night under floodlights (night.ts): the floodlight's colour, what is left in the dark, and the sky. */
  night?: { flood: string; ambient: string; horizon: string; zenith: string };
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
  // Norwegian summer: lush green banks, grey crushed-rock gravel, dense spruce
  // with a few birches, forested hills all round (track 3).
  nordic: {
    sky: '#b3cfe8',
    bounce: '#56683f',
    dirt: '#9b978e',
    dirtLine: '#8b877e',
    verge: '#a8a497',
    runoff: '#a39f92',
    grassA: '#6f9a45',
    grassB: '#64903f',
    heather: '#5f853b',
    heatherDark: '#557a37',
    paddock: '#8e8d89',
    trees: ['#2c4630', '#334f36', '#28402c', '#3b573a', '#2f4a33'],
    roundTrees: 0.14,
    treeDensity: 1.9,
    scrub: ['#4f7436', '#5a7f3b', '#466a33', '#62843f'],
    farHills: ['#4a6248', '#536b4f', '#435a43'],
    hills: 1.35,
    treeHeight: 1.6,
  },
  // The Belgian Ardennes in spring: fresh green verges, golden-brown gravel,
  // dark spruce mixed with pale broadleaf trees, wooded hills (track 4).
  ardennes: {
    sky: '#bccbd8',
    bounce: '#6b7350',
    dirt: '#b48a58',
    dirtLine: '#8d6b45',
    verge: '#93918a',
    runoff: '#8d9474',
    grassA: '#71875a',
    grassB: '#687f52',
    heather: '#74865a',
    heatherDark: '#5f744c',
    paddock: '#8c8b87',
    trees: ['#2b4630', '#72854c', '#35522f', '#808f58', '#3f6035', '#28402c'],
    roundTrees: 0.42,
    treeDensity: 3.6,
    scrub: ['#657a4a', '#6f8452', '#5a6e42', '#808c5c'],
    farHills: ['#4f6a50', '#5b7556', '#46604a'],
    hills: 1.2,
    treeHeight: 1.45,
  },
  // The Asian side of Istanbul in late summer: sun-bleached grass with green
  // patches, golden-brown earth, dark oak woods rolling away to blue hills (track 6).
  anatolia: {
    sky: '#8fbdeb',
    bounce: '#a59a7c',
    dirt: '#b98b58',
    dirtLine: '#94693f',
    verge: '#a3a59a',
    runoff: '#a79a63',
    grassA: '#8d9a4e',
    grassB: '#7d9147',
    heather: '#a5975a',
    heatherDark: '#74873f',
    paddock: '#8d8c88',
    trees: ['#44602f', '#52703a', '#3a5429', '#5f7a3f', '#4b6533'],
    roundTrees: 0.85,
    treeDensity: 2.6,
    scrub: ['#6b7a3d', '#7d8446', '#5c6f36', '#8d8a4c'],
    farHills: ['#6f8894', '#7d95a0', '#647e88'],
    hills: 0.55,
    farHillHeight: 0.3,
  },
  // The Cape Flats: level ground, green grass burnt yellow in places, orange
  // sand, a few low trees and a deep blue sky (track 5).
  cape: {
    sky: '#8fbce4',
    bounce: '#94805a',
    dirt: '#c98a4e',
    dirtLine: '#ad6f3b',
    verge: '#c7a874',
    runoff: '#b9a468',
    grassA: '#8b9a50',
    grassB: '#82954b',
    heather: '#989a55',
    heatherDark: '#7b8f48',
    paddock: '#93918c',
    trees: ['#4a6a35', '#56763b', '#3f5d30', '#647f43'],
    roundTrees: 1,
    treeDensity: 0.35,
    scrub: ['#6f8240', '#8a8f4a', '#5f7638', '#9a9654'],
    farHills: ['#7f9bb8', '#86a1bd', '#7894b2'],
    hills: 0.12,
    farHillHeight: 0.22,
  },
  // Quebec in summer: dark brown dirt, deep green grass and thick forest right up
  // to the circuit, spruce with maples and birches in front (track 7).
  laurentian: {
    sky: '#b7c8d8',
    bounce: '#566240',
    dirt: '#84694f',
    dirtLine: '#6d5641',
    verge: '#8f8470',
    runoff: '#80805f',
    grassA: '#6a8a45',
    grassB: '#5f7f3f',
    heather: '#54733a',
    heatherDark: '#4a6835',
    paddock: '#8a8a88',
    trees: ['#27402b', '#2f4c32', '#355638', '#446b34', '#578040'],
    roundTrees: 0.22,
    treeDensity: 2.4,
    scrub: ['#4a6e33', '#567a38', '#40622f', '#5f8340'],
    farHills: ['#3d5a45', '#456350', '#374f3e'],
    hills: 1.5,
    farHillHeight: 0.42,
    treeHeight: 1.7,
    forest: { trees: 4.5, far: 17000, reach: 1450 },
  },
  // The Argentine pampas in early summer: flat, yellow-green grass, dark brown
  // earth and stands of dark broadleaf trees under a hazy sky (track 8).
  pampa: {
    sky: '#aac6dc',
    bounce: '#75694a',
    dirt: '#6a4c37',
    dirtLine: '#533a2a',
    verge: '#87705a',
    runoff: '#8c8650',
    grassA: '#828f4b',
    grassB: '#738546',
    heather: '#918f50',
    heatherDark: '#64773f',
    paddock: '#918f8a',
    trees: ['#33492a', '#3d5530', '#2d4227', '#4a6235', '#566c3a'],
    roundTrees: 0.88,
    treeDensity: 4.4,
    scrub: ['#66763a', '#7b7f42', '#566a34', '#8b8747'],
    farHills: ['#7d929b', '#879ba3', '#74898f'],
    hills: 0.1,
    farHillHeight: 0.12,
  },
  // The Hong Kong harbourfront on a hazy winter day: pale paving, brown sand laid
  // on the event ground, small patches of park, green hills behind the city (track 9).
  harbourfront: {
    sky: '#b9c8d4',
    bounce: '#8a8a84',
    dirt: '#a98a63',
    dirtLine: '#8f7350',
    verge: '#a39e94',
    runoff: '#9b9890',
    grassA: '#9b9993',
    grassB: '#999791',
    heather: '#97958f',
    heatherDark: '#95938e',
    paddock: '#8f8e8a',
    trees: ['#3f6236', '#4a6f3d', '#37572f', '#557a45'],
    roundTrees: 1,
    treeDensity: 6,
    scrub: ['#55783f', '#4b6d39'],
    farHills: ['#5f7d68', '#6a8772', '#587561'],
    hills: 0,
    farHillHeight: 0.8,
    city: true,
  },
  // Yas Marina after dark: pale sand under white floodlights, a near-black sky
  // with the glow of the city along the horizon (track 10).
  yas: {
    sky: '#0b0d15',
    bounce: '#8d8069',
    dirt: '#c9a068',
    dirtLine: '#b48a55',
    verge: '#a08a68',
    runoff: '#8f7d60',
    grassA: '#9a8563',
    grassB: '#a08a68',
    heather: '#927e5d',
    heatherDark: '#887557',
    paddock: '#8b8984',
    trees: ['#56703a'],
    roundTrees: 1,
    treeDensity: 0,
    scrub: ['#6f7a48'],
    farHills: ['#14151d', '#171821', '#111219'],
    hills: 0,
    farHillHeight: 0.05,
    bare: true,
    night: { flood: '#f1f5ff', ambient: '#1c2030', horizon: '#262b3a', zenith: '#04050a' },
  },
  // The Swiss Alps in early summer: bright green meadows, dark spruce, grey-brown
  // earth, and the last of the snow lying above the summit (track 11).
  alpine: {
    sky: '#94c0ea',
    bounce: '#77805f',
    dirt: '#a08664',
    dirtLine: '#8a7153',
    verge: '#a5a08f',
    runoff: '#8f9a62',
    grassA: '#7b9b55',
    grassB: '#6f904c',
    heather: '#86a05c',
    heatherDark: '#648548',
    paddock: '#8f8f8b',
    trees: ['#24402c', '#2b4a32', '#315437', '#20382a'],
    roundTrees: 0.05,
    treeDensity: 2.1,
    scrub: ['#557f3a', '#648c40', '#8f8f88', '#7f807a'],
    farHills: ['#4d6b52', '#587659', '#44614b'],
    hills: 0.8,
    farHillHeight: 0.6,
    treeHeight: 1.6,
    snow: { from: 62, full: 100, treeline: 88 },
  },
  // The Angolan coast south of Luanda: red laterite, dry straw grass, green
  // scrub, and cliffs in bands of red, ochre and white like the Miradouro da Lua (track 12).
  luanda: {
    sky: '#93c7e8',
    bounce: '#a8704a',
    dirt: '#b9582f',
    dirtLine: '#a04a27',
    verge: '#c7855a',
    runoff: '#bd7447',
    grassA: '#bb8d50',
    grassB: '#b27a48',
    heather: '#ab6540',
    heatherDark: '#8f8748',
    paddock: '#b9a78f',
    trees: ['#5f7a3a', '#6d8742', '#52703a', '#7c8f4a'],
    roundTrees: 1,
    treeDensity: 0.45,
    scrub: ['#7d8a45', '#8f924c', '#6b7d3c', '#a58a4e'],
    farHills: ['#b08a72', '#a8836e', '#b8947a'],
    hills: 0.22,
    farHillHeight: 0.28,
    rock: ['#c9764c', '#b2492e', '#d99a6a', '#a63f2a', '#e6c19a', '#c25a38', '#e3b384', '#b04a2f'],
  },
  // The Thar desert in Rajasthan: golden sand all round, a few thorn trees and
  // dry bushes, and sandstone where the fort's hill is steep (track 14).
  rajasthan: {
    sky: '#a9cfe6',
    bounce: '#c79a5e',
    dirt: '#d9a558',
    dirtLine: '#c48f45',
    verge: '#dcb478',
    runoff: '#e0b56f',
    grassA: '#e3b96f',
    grassB: '#dcb066',
    heather: '#d6a85e',
    heatherDark: '#cc9d56',
    paddock: '#c9ad83',
    trees: ['#7f8a4a', '#8d9352', '#6f7c42'],
    roundTrees: 1,
    treeDensity: 0.22,
    scrub: ['#a39a55', '#b3a05c', '#8f8d4e', '#c2a562'],
    farHills: ['#d9b98c', '#d2b083', '#dfc196'],
    hills: 0.3,
    farHillHeight: 0.3,
    rock: ['#c98f55', '#b97b45', '#d6a068', '#c0854c'],
  },
  // The Great Smoky Mountains in summer: hardwood forest right up to the guard
  // rail, dark red-brown dirt on the logging trail, grey rock in the road cuts
  // and blue ridges fading into haze (track 28).
  smoky: {
    sky: '#b9cfe2',
    bounce: '#566240',
    dirt: '#8a6a4c',
    dirtLine: '#73573f',
    verge: '#8f8670',
    runoff: '#7f845c',
    grassA: '#5f8a40',
    grassB: '#557d3a',
    heather: '#4c7236',
    heatherDark: '#426631',
    paddock: '#8a8a88',
    trees: ['#2f5a2c', '#3a6a32', '#447a38', '#4f8a3e', '#2a4c2e', '#5d9444'],
    roundTrees: 0.82,
    fullCrowns: true,
    treeDensity: 2.6,
    scrub: ['#4a7433', '#568038', '#40682f', '#63893f'],
    farHills: ['#5f86a8', '#6c92b2', '#55799c'],
    hills: 1.6,
    farHillHeight: 0.5,
    treeHeight: 1.5,
    forest: { trees: 4.5, far: 17000, reach: 1450 },
    rock: ['#6f6c66', '#7d7a73', '#646059', '#8a867e'],
  },
  // Namibia's Skeleton Coast: apricot dunes of the Namib, pale sand, cold sea
  // and a hazy sky. Nothing grows but what the tags put there (track 25).
  namib: {
    sky: '#bcd6e6',
    bounce: '#d49a62',
    dirt: '#d2b98a',
    dirtLine: '#bfa576',
    verge: '#dcc79c',
    runoff: '#e0c594',
    grassA: '#e39a58',
    grassB: '#dc8f4e',
    heather: '#e7a765',
    heatherDark: '#d48345',
    paddock: '#a8a39a',
    trees: ['#7f8a4a'],
    roundTrees: 1,
    treeDensity: 0,
    scrub: ['#a39a55'],
    farHills: ['#dda06a', '#d4955f', '#e3ab76'],
    hills: 0,
    farHillHeight: 0.55,
    bare: true,
    dirtGrain: 0.03,
  },
  // The bay of Mont Saint-Michel at low tide: pale grey-gold sand to the horizon,
  // darker where the lap has churned it, under a soft Channel sky. No trees on the
  // flats: the mount's own wood is a landmark (track 26).
  normandy: {
    sky: '#b4cfe2',
    bounce: '#a39a82',
    dirt: '#a8997a',
    dirtLine: '#96876a',
    verge: '#c4b898',
    runoff: '#c9bd9d',
    grassA: '#d2c6a6',
    grassB: '#cbbf9f',
    heather: '#d6cbac',
    heatherDark: '#c2b694',
    paddock: '#9a9890',
    trees: ['#5a7a3e'],
    roundTrees: 1,
    treeDensity: 0,
    scrub: ['#a9a878'],
    farHills: ['#9fb0a4', '#a8b8ab', '#95a79b'],
    hills: 0,
    farHillHeight: 0.08,
    bare: true,
    dirtGrain: 0.03,
    road: ['#8d877c', '#7f796f'],
  },
  // The summit of Pikes Peak: pink-red granite and gravel above the tree line,
  // thin tundra, old snow on top and bare rock where the mountain drops away (track 27).
  pikes: {
    sky: '#6fa8e0',
    bounce: '#b98a6a',
    dirt: '#b5683f',
    dirtLine: '#9c5632',
    verge: '#c69872',
    runoff: '#bf8f6a',
    grassA: '#c49a78',
    grassB: '#b98d6c',
    heather: '#b89a80',
    heatherDark: '#a38670',
    paddock: '#8f8f8b',
    trees: ['#24402c'],
    roundTrees: 0,
    treeDensity: 0,
    scrub: ['#8f8f6a'],
    farHills: ['#6f86a0', '#7c92aa', '#62798f'],
    hills: 0,
    farHillHeight: 0.2,
    bare: true,
    snow: { from: 4, full: 75, treeline: -1000 },
    rock: ['#b0623f', '#c47a50', '#a85a3a', '#d08a60', '#9c5234', '#c9805a'],
  },
  // Australia's red centre: rust-red sand, pale gold spinifex, a few grey-green
  // desert oaks and a hard blue sky (track 13).
  outback: {
    sky: '#6fb0e6',
    bounce: '#b06a42',
    dirt: '#ad5230',
    dirtLine: '#974527',
    verge: '#c27a52',
    runoff: '#bf7449',
    grassA: '#bd7148',
    grassB: '#b86a42',
    heather: '#bd8152',
    heatherDark: '#b2633d',
    paddock: '#b98f70',
    trees: ['#6f7f52', '#7f8c5c', '#617248', '#8a9364'],
    roundTrees: 1,
    treeDensity: 0.28,
    scrub: ['#c9b269', '#b9a75f', '#d3bd78', '#a39a58'],
    farHills: ['#b06a50', '#a8644e', '#b8745a'],
    hills: 0.13,
    farHillHeight: 0.14,
  },
  // Iceland: black volcanic sand, lava with bright green moss on it, rust-red
  // rock where the crater is steep, and a cool pale sky. No trees (track 15).
  iceland: {
    sky: '#b4cad9',
    bounce: '#5c625c',
    dirt: '#34322f',
    dirtLine: '#2a2826',
    dirtGrain: 0.018,
    verge: '#48443f',
    runoff: '#4a4742',
    grassA: '#4d4a45',
    grassB: '#413f3c',
    heather: '#69723f',
    heatherDark: '#3b3936',
    paddock: '#77777a',
    trees: ['#5f7a3a'],
    roundTrees: 1,
    treeDensity: 0,
    scrub: ['#3b3a38', '#45433f', '#7d9440', '#33322f'],
    farHills: ['#5d6a6d', '#66737a', '#556366'],
    hills: 0.4,
    farHillHeight: 0.62,
    rock: ['#6d3a2c', '#54332b', '#84452f', '#47302a', '#763f2e'],
  },
  // Central Mexico in the dry season: warm clay, straw and sage-green ground,
  // jacarandas in purple flower and blue mountains under a clear sky (track 16).
  mexico: {
    sky: '#86c2ea',
    bounce: '#a98a62',
    dirt: '#b57c4e',
    dirtLine: '#9d683e',
    verge: '#cba77c',
    runoff: '#c2a06e',
    grassA: '#b0a262',
    grassB: '#a39a5c',
    heather: '#bda76c',
    heatherDark: '#8f9152',
    paddock: '#c0ab90',
    trees: ['#8d6cc4', '#9b7bd0', '#5f7f43', '#6f8c4b', '#7f60b6'],
    roundTrees: 1,
    treeDensity: 0.5,
    scrub: ['#8a9355', '#a09a58', '#768a4c', '#b3a464'],
    farHills: ['#8fa3a6', '#859a9f', '#98abac'],
    hills: 0.3,
    farHillHeight: 0.4,
  },
  // The American West in late summer: red sandstone, straw-coloured grass, dark
  // junipers and a deep blue sky (track 17).
  usa: {
    sky: '#74b4e8',
    bounce: '#b07a50',
    dirt: '#a85f3a',
    dirtLine: '#93502f',
    verge: '#c08a5c',
    runoff: '#ba8052',
    grassA: '#c4a566',
    grassB: '#b99a5c',
    heather: '#c29a5e',
    heatherDark: '#a8885a',
    paddock: '#b3a08a',
    trees: ['#4f6b45', '#5b7750', '#46603f', '#68804f'],
    roundTrees: 0.7,
    treeDensity: 0.35,
    scrub: ['#8f9a62', '#a39f66', '#7d8a58', '#b5a970'],
    farHills: ['#b47a5e', '#a97158', '#bf8767'],
    hills: 0.25,
    farHillHeight: 0.3,
    rock: ['#a9512f', '#b9623a', '#9a4529', '#c4744a', '#a64d2e', '#d08a5c'],
  },
  // Brazil at night: red-orange earth, dense jungle in deep greens, dark wet
  // rock at the falls, and a warm city glow under a violet sky (track 18).
  brazil: {
    sky: '#120f1f',
    bounce: '#7d6a52',
    dirt: '#b8602f',
    dirtLine: '#9f4f25',
    verge: '#a8774c',
    runoff: '#6f7a3e',
    grassA: '#4f7a34',
    grassB: '#456f30',
    heather: '#3d662c',
    heatherDark: '#335a28',
    paddock: '#95908a',
    trees: ['#2f6b2c', '#3c7d33', '#28592a', '#4f8f3a', '#23502a'],
    roundTrees: 1,
    treeDensity: 3.6,
    scrub: ['#3f7a2f', '#4f8a35', '#326528', '#6a9a3e'],
    farHills: ['#15151f', '#1a1926', '#12121b'],
    hills: 0.35,
    farHillHeight: 0.55,
    rock: ['#5d4a40', '#6d574a', '#53423a', '#7a6353'],
    night: { flood: '#fff4e4', ambient: '#20243a', horizon: '#2f2a45', zenith: '#060714' },
  },
  // An old airfield in the English Midlands in early summer: level, mown green
  // grass, pale stony gravel, hedgerow oaks and a soft cloudy sky (track 19).
  silverstone: {
    sky: '#b2cbe0',
    bounce: '#6f7c50',
    dirt: '#b3976c',
    dirtLine: '#987d56',
    verge: '#a9a184',
    runoff: '#90995f',
    grassA: '#74a04c',
    grassB: '#699645',
    heather: '#7aa450',
    heatherDark: '#659043',
    paddock: '#8f908e',
    trees: ['#3d6330', '#4a7238', '#35582c', '#587f40', '#446a34'],
    roundTrees: 1,
    fullCrowns: true,
    treeDensity: 0.9,
    scrub: ['#5b813c', '#6a9145', '#4f7335', '#7d9a4e'],
    farHills: ['#6f8c70', '#7c987a', '#648267'],
    hills: 0,
    farHillHeight: 0.12,
  },
  // Brittany at the end of summer: soft green meadows, pale golden gravel, oak
  // hedgerows, almost level land and a bright sky with small clouds (track 20).
  breton: {
    sky: '#a9cbe6',
    bounce: '#7f7f5c',
    dirt: '#cfae7c',
    dirtLine: '#b8955f',
    verge: '#cdbd95',
    runoff: '#a5a56a',
    grassA: '#82a04e',
    grassB: '#7b9a4a',
    heather: '#93a558',
    heatherDark: '#6f8d44',
    paddock: '#8f8d88',
    trees: ['#4d6b34', '#58763a', '#446030', '#647f40', '#3f5a30'],
    roundTrees: 0.93,
    treeDensity: 1.1,
    scrub: ['#6b8740', '#7c9048', '#5d7a3a', '#a59a52'],
    farHills: ['#7f9a86', '#8aa390', '#758f7c'],
    hills: 0.12,
    farHillHeight: 0.12,
  },
  // Ebisu, in the mountains of Fukushima: deep green cedar forest, fresh grass, pale
  // sandy earth and a soft spring sky (track 22).
  japan: {
    sky: '#b9d6ea',
    bounce: '#7d8263',
    dirt: '#b89a72',
    dirtLine: '#a1845f',
    verge: '#c8b189',
    runoff: '#b3aa78',
    grassA: '#7fa14c',
    grassB: '#729545',
    heather: '#8aa653',
    heatherDark: '#5f8240',
    paddock: '#8f8d88',
    trees: ['#2f5a3a', '#386641', '#2a4f35', '#437347', '#4d7f45'],
    roundTrees: 0.18,
    treeDensity: 2.6,
    treeHeight: 1.4,
    forest: { trees: 4, far: 12000, reach: 1250 },
    scrub: ['#557f3c', '#6b9246', '#4a7038', '#87a553'],
    farHills: ['#7f9fa3', '#8caab0', '#749499'],
    hills: 0,
    farHillHeight: 0.3,
  },
  // Ancol, on Jakarta Bay: orange-red clay beside grey tarmac and pale sand,
  // bright tropical green and a warm, hazy sky (track 21).
  jakarta: {
    sky: '#a5cfe6',
    bounce: '#a08a68',
    dirt: '#c0622f',
    dirtLine: '#aa5328',
    verge: '#cdb58a',
    runoff: '#cbb68d',
    grassA: '#7fa552',
    grassB: '#76994c',
    heather: '#8ba65a',
    heatherDark: '#6b9146',
    paddock: '#b9b2a5',
    trees: ['#3d7a35', '#4a8a3c', '#326b30', '#5b9a45', '#6aa04a'],
    roundTrees: 1,
    treeDensity: 5,
    scrub: ['#4f8a3c', '#639a46', '#437a36', '#7aa84e'],
    farHills: ['#8fa9ad', '#86a1a7', '#99b0b3'],
    hills: 0,
    farHillHeight: 0.22,
    city: true,
  },
  // The dry south coast of Puerto Rico: pale coral sand, thorn scrub and mangroves,
  // under the hills behind Ponce (track 23).
  puertorico: {
    sky: '#7fc4ea',
    bounce: '#9a8f66',
    dirt: '#c2a27a',
    dirtLine: '#a88a62',
    verge: '#cdb98f',
    runoff: '#bfae86',
    grassA: '#93a058',
    grassB: '#a5a660',
    heather: '#7f9450',
    heatherDark: '#667d43',
    paddock: '#a5a39b',
    trees: ['#4d7a3a', '#5b8a42', '#3f6b38', '#6f9448'],
    roundTrees: 1,
    treeDensity: 0.8,
    scrub: ['#6d8a45', '#84964f', '#587a3e', '#9a9a5a'],
    farHills: ['#6f9180', '#7a9a86', '#658877'],
    hills: 0.06,
    farHillHeight: 0.6,
  },
  // The high plain of Bogotá, 2,600 m up: rich green pasture, red-brown earth,
  // eucalyptus and green Andean ridges all round under a bright sky (track 24).
  colombia: {
    sky: '#9ec8ea',
    bounce: '#71804f',
    dirt: '#a9683f',
    dirtLine: '#91552f',
    verge: '#a3a56c',
    runoff: '#8ba15c',
    grassA: '#7ca351',
    grassB: '#719a4a',
    heather: '#86a857',
    heatherDark: '#668f45',
    paddock: '#918f8a',
    trees: ['#3f6f3a', '#4d7f42', '#35613a', '#5b8a4a', '#6f9a5c'],
    roundTrees: 0.8,
    treeDensity: 0.7,
    scrub: ['#4f8a35', '#619a3d', '#437a31', '#7ba648'],
    farHills: ['#4f7a5c', '#5d8867', '#456d55'],
    hills: 0.22,
    farHillHeight: 0.95,
  },
};

export interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export interface Grandstand {
  /** A route of the track, or the id of a decorative circuit. */
  path: PathId | string;
  from: number;
  to: number;
  side: 'left' | 'right';
  tiers: number;
  /** Seat colours, alternating along the stand (default plain grey tiers). */
  seats?: string[];
}

export interface Circuit {
  id: string;
  points: [number, number][];
  width: number;
  /** Paved run-off beyond the green band on each side (m). */
  runoff: number;
  green: boolean;
  kerbs: boolean;
  walls: boolean;
  /** A public road: white dashes down the middle. */
  dashes: boolean;
}

export interface Building extends Rect {
  style: 'pits' | 'tower' | 'bridge' | 'motorhomes' | 'barn' | 'house' | 'cabin';
  face: 'north' | 'south';
}

/** Spectators standing on the ground beside a route, `depth` m deep. */
export interface CrowdBank {
  path: PathId | string;
  from: number;
  to: number;
  side: 'left' | 'right';
  depth: number;
}

/** Where a landmark stands: one end of its front, and the way the front runs. Its depth goes to the right. */
export interface Frame {
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
}

export interface Landmark extends Frame {
  style: 'old-pits' | 'modern-pits' | 'stand' | 'chalet' | 'farmhouse' | 'restaurant' | 'tents' | 'trucks' | 'bridge' | 'digger' | 'water' | 'bleachers' | 'flags' | 'screen' | 'round-tower' | 'white-hall' | 'mast' | 'istanbul-pits' | 'istanbul-stand' | 'turkiye-hill' | 'rx-gantry' | 'flagpoles' | 'helipad' | 'argentina-flags' | 'marker-posts' | 'ferris-wheel' | 'yas-stand' | 'yas-bridge' | 'yas-hotel' | 'apex-blocks' | 'swiss-chalet' | 'church' | 'swiss-flags' | 'cable-car' | 'cows' | 'jango' | 'baobabs' | 'angola-flags' | 'pit-house' | 'cuca-bar' | 'beach-boats' | 'parasols' | 'stepwell' | 'step-seats' | 'fort-gate' | 'fort-wall' | 'fort-palace' | 'dunes' | 'camels' | 'elephants' | 'shamianas' | 'festival-flags' | 'painted-stand' | 'australia-flags' | 'roadhouse' | 'roadhouse-sign' | 'windmill' | 'road-train' | 'ghost-gums' | 'kangaroos' | 'turf-houses' | 'black-church' | 'iceland-flags' | 'ponies' | 'basalt-columns' | 'geyser' | 'estadio' | 'step-pyramid' | 'papel-picado' | 'mexico-flag' | 'calavera' | 'marigolds' | 'agaves' | 'cardons' | 'volcano' | 'buttes' | 'school-buses' | 'circus-tent' | 'coaster' | 'carousel' | 'fair-stalls' | 'usa-flags' | 'samba-stand' | 'avenue-arch' | 'float-workshop' | 'carnival-floats' | 'painted-houses' | 'painted-steps' | 'white-arches' | 'stone-bridge' | 'light-string' | 'jungle' | 'brazil-flags' | 'grass-bank' | 'breton-flags' | 'crepe-stalls' | 'stone-house' | 'manoir' | 'breton-church' | 'oaks' | 'the-wing' | 'union-flags' | 'stowe-garages' | 'earth-bank' | 'paved-area' | 'clearing' | 'jakarta-stadium' | 'kampung' | 'white-sheds' | 'toll-road' | 'monas' | 'pinisi' | 'ondel-ondel' | 'bajaj' | 'warung' | 'round-hall' | 'indonesia-flags' | 'street-house' | 'white-church' | 'coffee' | 'finca' | 'wax-palms' | 'sombrero' | 'colombia-flags' | 'silletas' | 'greenhouses' | 'road-sign' | 'jeeps' | 'traffic' | 'puertorico-flags' | 'parque-de-bombas' | 'ponce-letters' | 'beach-kiosks' | 'mangroves' | 'breakwater' | 'fuji' | 'castle' | 'pagoda' | 'shrine' | 'great-torii' | 'water-torii' | 'torii-path' | 'red-bridge' | 'tea-house' | 'stone-lanterns' | 'machiya' | 'yatai' | 'festival' | 'koinobori' | 'nobori' | 'sakura' | 'momiji' | 'bamboo' | 'minka' | 'rice-terraces' | 'shinkansen' | 'akabeko' | 'shipwreck' | 'mega-yacht' | 'river-channel' | 'seals' | 'flamingos' | 'oryx' | 'quiver-trees' | 'welwitschias' | 'whale-bones' | 'skeleton-gate' | 'namibia-flags' | 'old-wreck' | 'safari-trucks' | 'dune-fans' | 'car-park' | 'mont-abbey' | 'mont-ramparts' | 'mont-village' | 'mont-woods' | 'kings-gate' | 'mont-chapel' | 'france-flags' | 'salt-sheep' | 'metal-dragon' | 'tree-of-shame' | 'biker-resort' | 'motorbikes' | 'state-line' | 'dragon-arch' | 'road-lines' | 'cloud-sea' | 'summit-house' | 'cog-railway' | 'summit-sign' | 'finish-arch' | 'boulders' | 'marmots' | 'bighorns';
  length: number;
  depth?: number;
  /** Stands and bleachers: rows of seats. */
  tiers?: number;
  /** Rallycross gantry: the place on its board (default Türkiye, with its flag). Road signs: what they say, lines split by |. */
  label?: string;
  /** Istanbul stands: with the long white roof. */
  roof?: boolean;
  /** Bridges: extra legs, metres along. */
  legs?: number[];
  /** Water: its course. Yas stands: their front edge. Marigolds (`length` m across), agaves, cardón cactuses, marker posts, apex blocks, cows, baobabs and ghost gums (`length` m tall), beach boats, parasols, dunes (`length` m across), camels, elephants, kangaroos, ponies, basalt columns (`length` m tall), geysers, buttes and US flags (`length` m tall): where they stand. School buses: the deck's height at each end. Wax palms (`length` m tall), Willys jeeps, carnival floats, painted houses and jungle trees (`length` m tall): where they stand. Fort walls (`length` m tall), painted steps (`length` m wide) and stone bridges (`length` m between the walls): their course. Oaks (`length` m tall): where they stand. Grass banks (`length` m high): the line of the crest. Paved areas: their outline. Clearings: no trees within `length` m of these. Union flags (`length` m tall): where they stand. Earth banks (`length` m tall): their course. */
  points?: [number, number][];
  /** Highway traffic: the ids of the decorative circuits it drives on, each in its own direction. */
  roads?: string[];
  /** Yas stands: the colours of the light under the roof, from one end to the other. */
  colours?: string[];
}

/** A barrier beside a route, in place of the default wall there. */
export interface Barrier {
  path: PathId | string;
  from: number;
  to: number;
  side: 'left' | 'right';
  style: 'tyres' | 'concrete' | 'blocks' | 'pitwall' | 'shared' | 'armco' | 'none';
  /** Distance from the road's edge (m). */
  gap?: number;
  /** Tyres: colours of the stretches (default yellow, red), each `block` m long. Blocks: colours in turn (default red, white). Shared: the footing's stripes (default yellow, red). */
  colours?: string[];
  block?: number;
  /** Concrete: sponsor cloths on both faces. */
  banners?: boolean;
  /** Concrete and blocks: a wire fence for the spectators behind the barrier. */
  fence?: boolean;
}

export interface KerbRun {
  path: PathId | string;
  from: number;
  to: number;
  side: 'left' | 'right';
  width: number;
  colours?: string[];
  /** Length of each stripe (m). */
  stripe?: number;
}

/** Raised kerbstones painted black and white beside a road, just inside its wall (luandaStreet.ts). */
export interface CurbRun {
  /** A route, or the id of a decorative circuit. */
  path: PathId | string;
  /** Default: the whole path. */
  from?: number;
  to?: number;
  /** Default: both sides. */
  side?: 'left' | 'right';
  /** Length of each painted stone (m). */
  block?: number;
  /** Leave out stones closer than this to a drivable road's edge (m). */
  clear?: number;
}

export interface GroundPatch {
  points: [number, number][];
  colour: string;
  /** In a city: a park with trees. */
  planted?: boolean;
}

/** Open water beyond a shore line (harbour.ts). */
export interface HarbourTag {
  /** The shore, as a line of points. */
  shore: [number, number][];
  /** Which way the open water lies (a unit vector). */
  seaward: [number, number];
  /** Height of the water. */
  level: number;
  colour?: string;
  /** The shore on the other side. */
  farShore?: [number, number][];
  boats?: { kind: 'ferry' | 'junk'; x: number; z: number; yaw: number }[];
}

/** Open sea along a natural shore (coast.ts). */
export interface CoastTag {
  /** The shore, as a line of points with the land on its right. */
  shore: [number, number][];
  /** Which way the open sea lies (a unit vector). */
  seaward: [number, number];
  /** Height of the water. */
  level: number;
  colour?: string;
  /** The stretch of shore that is sand, where the surf breaks. */
  surf: [number, number][];
  /** Which way the surf lies from that stretch, if not `seaward`. */
  surfTo?: [number, number];
  /** Colour of the shallow water along the shore (default: as deep as the rest). */
  shallows?: string;
  /** How steeply the beach rises from the water (m per m inland). Default 0.12. */
  shelf?: number;
  boats?: { x: number; z: number; yaw: number; sail?: boolean }[];
}

/** A hole in the ground: the terrain drops to `level` one cell inside its edges, and a landmark builds its sides. */
export interface PitTag extends Rect {
  level: number;
}

/** A dry creek bed (outback.ts). */
export interface CreekTag {
  /** Its course. */
  points: [number, number][];
  width: number;
  /** Height of the sand in the bed. */
  level: number;
  colour?: string;
}

/** A giant bare rock standing on the plain (outback.ts). */
export interface MonolithTag {
  /** Its foot. The middle must see every part of the edge. */
  outline: [number, number][];
  height: number;
  colour?: string;
  /** On the horizon: far fewer triangles. */
  far?: boolean;
}

/** Land beside a stretch of road that has a height of its own (usa.ts). Render only. */
export interface ShelfTag {
  path: PathId | string;
  from: number;
  to: number;
  /** Height of that land. */
  level: number;
  /** Metres from the road's edge to the foot of the wall, across the wall, over the top, and back down to the ordinary land. */
  foot: number;
  wall: number;
  reach: number;
  fade: number;
  /** Take the ground away from under the road too: something else holds it up. */
  under?: boolean;
}

/** A glacier: ice over everything north of its edge (iceland.ts). */
export interface GlacierTag {
  /** The front of the ice, from west to east; each point is further east than the last. */
  edge: [number, number][];
  /** Height of the land at the front. */
  foot: number;
  /** How far the ice rises above that, far in. */
  height: number;
  /** A stretch of road carved through the ice: a tall wall on its outside, a low one on the other side, and arches over it (each at a distance along the route). */
  cut?: { path: PathId | string; from: number; to: number; outside: 'left' | 'right'; arches: number[] };
}

/** A small lake (iceland.ts). */
export interface PoolTag {
  x: number;
  z: number;
  rx: number;
  rz: number;
  level: number;
  colour: string;
  /** Colour of the ground round the edge. */
  shore?: string;
  /** Lumps of ice floating in it. */
  bergs?: number;
  /** How far from a road's edge the lake bed is at its full depth (m, default 7). Small under a bridge, so the water comes up to its walls. */
  bank?: number;
}

/** A river with its own height at every point (iceland.ts). */
export interface RiverTag {
  points: [number, number][];
  levels: number[];
  width: number;
}

/** A plateau that ends in a cliff, and a waterfall off a ledge of rock (brazil.ts). */
export interface FallsTag {
  /** The foot of the cliff, from west to east; the plateau is north of it. */
  edge: [number, number][];
  /** Height of the plateau. */
  top: number;
  /** The ledge the water falls from, between x0 and x1, reaching out to z; `under` is the height of its underside. */
  lip: { x0: number; x1: number; z: number; under: number };
  /** Height of the water it falls into. */
  pool: number;
}

/** Steam vents and geysers: x, z and how high they reach (iceland.ts). */
export interface SteamTag {
  vents?: [number, number, number][];
  geysers?: [number, number, number][];
}

/** One tower of a skyline: a footprint `w` x `d` (m), its height and a shape (city.ts). */
export interface Tower {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  yaw?: number;
  style: 'box' | 'setback' | 'crown' | 'pyramid' | 'facets' | 'gate' | 'round' | 'waist' | 'wings';
  colour: string;
  accent?: string;
}

/** The real ground away from the roads, as a grid of heights (render only). It goes on beyond its edges as it is there. */
export interface ReliefTag {
  x: number;
  z: number;
  /** Between two heights, both ways (m). */
  step: number;
  /** Rows of heights from west to east, the northernmost row first. */
  rows: number[][];
}

export interface SkylineTag {
  towers: Tower[];
}

/** Table Mountain on the horizon. `bearing` is where it stands seen from the track: 0 is up the drawing (north), clockwise, in radians. */
export interface MountainTag {
  bearing: number;
  distance: number;
  width: number;
  height: number;
  colour?: string;
  /** Cloud lying on the top between these shares of the width (-0.5 left .. 0.5 right). */
  cloud?: [number, number];
}

/** Snowy peaks all round the horizon, one of them a tall horn to the north. */
export interface PeaksTag {
  distance: number;
  /** Height of the highest ordinary peaks (m). */
  height: number;
}

export interface CloudsTag {
  count: number;
}

/** Tall floodlight masts, or street lamps. */
export interface LampsTag {
  height: number;
  masts?: [number, number][];
  points?: [number, number][];
}

export interface Scenery {
  theme: Theme;
  paddock: Rect | null;
  aprons: Rect[];
  grandstands: Grandstand[];
  crowds: CrowdBank[];
  circuits: Circuit[];
  buildings: Building[];
  landmarks: Landmark[];
  barriers: Barrier[];
  kerbs: KerbRun[];
  curbs: CurbRun[];
  patches: GroundPatch[];
  mountain: MountainTag | null;
  peaks: PeaksTag | null;
  clouds: CloudsTag | null;
  harbour: HarbourTag | null;
  coast: CoastTag | null;
  relief: ReliefTag | null;
  pit: PitTag | null;
  creek: CreekTag | null;
  monoliths: MonolithTag[];
  shelves: ShelfTag[];
  glacier: GlacierTag | null;
  pools: PoolTag[];
  rivers: RiverTag[];
  falls: FallsTag | null;
  steam: SteamTag[];
  skyline: SkylineTag | null;
  paint: PaintTag | null;
  floodlights: LampsTag[];
  lamps: LampsTag[];
  palms: [number, number][];
}

/** Half the width a circuit takes up, run-off included. */
export const circuitHalfWidth = (c: Circuit) => c.width / 2 + (c.green ? 2 : 0) + c.runoff;

export function readScenery(def: TrackDef): Scenery {
  const tags = def.scenery ?? [];
  const theme = tags.find((t) => t.type === 'theme') as { name?: string } | undefined;
  const paddock = tags.find((t) => t.type === 'paddock') as unknown as Rect | undefined;
  const all = <T>(type: string) => tags.filter((t) => t.type === type) as unknown as T[];
  return {
    theme: THEMES[theme?.name ?? 'highland'] ?? THEMES.highland,
    paddock: paddock ? { x0: paddock.x0, z0: paddock.z0, x1: paddock.x1, z1: paddock.z1 } : null,
    aprons: tags.filter((t) => t.type === 'apron') as unknown as Rect[],
    grandstands: tags.filter((t) => t.type === 'grandstand') as unknown as Grandstand[],
    crowds: tags.filter((t) => t.type === 'crowd') as unknown as CrowdBank[],
    circuits: tags
      .filter((t) => t.type === 'circuit')
      .map((t) => {
        const c = t as unknown as Partial<Circuit>;
        return { id: c.id ?? 'circuit', points: c.points ?? [], width: c.width ?? 12, runoff: c.runoff ?? 0, green: c.green ?? false, kerbs: c.kerbs ?? false, walls: c.walls ?? false, dashes: c.dashes ?? false };
      }),
    buildings: tags
      .filter((t) => t.type === 'building')
      .map((t) => ({ face: 'north', ...(t as object) }) as Building),
    landmarks: all<Landmark>('landmark'),
    barriers: all<Barrier>('barrier'),
    kerbs: all<KerbRun>('kerb'),
    curbs: all<CurbRun>('curb'),
    patches: all<GroundPatch>('ground'),
    mountain: all<MountainTag>('mountain')[0] ?? null,
    peaks: all<PeaksTag>('peaks')[0] ?? null,
    clouds: all<CloudsTag>('clouds')[0] ?? null,
    harbour: all<HarbourTag>('harbour')[0] ?? null,
    coast: all<CoastTag>('coast')[0] ?? null,
    relief: all<ReliefTag>('relief')[0] ?? null,
    pit: all<PitTag>('pit')[0] ?? null,
    creek: all<CreekTag>('creek')[0] ?? null,
    monoliths: all<MonolithTag>('monolith'),
    shelves: all<ShelfTag>('shelf'),
    glacier: all<GlacierTag>('glacier')[0] ?? null,
    pools: all<PoolTag>('pool'),
    rivers: all<RiverTag>('river'),
    falls: all<FallsTag>('falls')[0] ?? null,
    steam: all<SteamTag>('steam'),
    skyline: all<SkylineTag>('skyline')[0] ?? null,
    paint: all<PaintTag>('paint')[0] ?? null,
    floodlights: all<LampsTag>('floodlights'),
    lamps: all<LampsTag>('lamps'),
    palms: all<{ points: [number, number][] }>('palms').flatMap((t) => t.points),
  };
}
