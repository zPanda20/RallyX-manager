/**
 * The look of the manager screens is the "Play" half of Luke's Panda Hub, with its pink, violet and plum
 * swapped for the colours of your team. A team's colours were picked for its cars, so here they are made
 * light enough to read on a dark page.
 */
import type { TeamDef } from '../../sim/types';

/** Lightness, chroma and hue (OKLCH): changing the lightness keeps the colour looking like itself. */
interface Lch { l: number; c: number; h: number }

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

function parse(hex: string): Lch {
  const [r, g, b] = [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, c: Math.hypot(a, bb), h: Math.atan2(bb, a) };
}

function rgb({ l, c, h }: Lch): number[] {
  const [a, b] = [c * Math.cos(h), c * Math.sin(h)];
  const x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z, -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z, -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z];
}

/** As a hex colour. One a screen can't show loses some of its strength, not its hue. */
function hex(colour: Lch): string {
  let { c } = colour;
  let out = rgb(colour);
  while (c > 0 && out.some((v) => v < -0.001 || v > 1.001)) out = rgb({ ...colour, c: (c -= 0.005) });
  return `#${out.map((v) => Math.round(Math.min(1, Math.max(0, toGamma(Math.min(1, Math.max(0, v))))) * 255).toString(16).padStart(2, '0')).join('')}`;
}

const isGrey = (x: Lch) => x.c < 0.035;
const between = (x: Lch, from: number, to: number): Lch => ({ ...x, l: Math.min(to, Math.max(from, x.l)) });

export interface Theme {
  /** Lines, highlights and text on the dark page. */
  accent: string;
  /** The other team colour, for shadows and details. */
  second: string;
  /** Behind the main buttons, and the text on them. */
  fill: string;
  onFill: string;
  /** The page, from top to bottom. */
  bg: string;
  bg2: string;
}

/** The hub's own colours, for screens without a team. */
const HUB: Theme = { accent: '#ff3d7f', second: '#a13dff', fill: '#d81c5e', onFill: '#ffffff', bg: '#1b0a26', bg2: '#3d0b1f' };

export function teamTheme(team: TeamDef | null): Theme {
  if (!team) return HUB;
  const [a, b] = team.colours.map(parse);
  // Black, white and silver teams take their other colour, if that is a real one.
  const main = isGrey(a) && !isGrey(b) ? b : a;
  const other = main === a ? b : a;
  const accent = isGrey(main) ? { ...main, l: 0.9 } : between(main, 0.72, 0.9);
  // A second colour that is too close to black would not show as a shadow.
  const second = between(other, isGrey(other) ? 0.62 : 0.6, 0.92);
  const fill = isGrey(main) ? { ...main, l: 0.9 } : between(main, 0.46, 0.88);
  const page = (x: Lch, l: number, c: number): Lch => ({ l, c: isGrey(x) ? 0.006 : c, h: x.h });
  return {
    accent: hex(accent),
    second: hex(second),
    fill: hex(fill),
    onFill: fill.l > 0.64 ? '#0c0a10' : '#ffffff',
    bg: hex(page(main, 0.19, 0.05)),
    bg2: hex(page(isGrey(other) ? main : other, 0.27, 0.085)),
  };
}

/** Colour the whole page for a team, or in the hub's own colours. */
export function applyTheme(team: TeamDef | null) {
  const t = teamTheme(team);
  const { style } = document.documentElement;
  for (const [name, value] of Object.entries({ accent: t.accent, second: t.second, fill: t.fill, 'on-fill': t.onFill, bg: t.bg, bg2: t.bg2 })) style.setProperty(`--${name}`, value);
}
