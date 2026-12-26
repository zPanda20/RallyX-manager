/** A track's outline and picture for the calendar and the round's header. */
import { Track } from '../../track/track';
import type { TrackDef } from '../../track/trackTypes';
import { h } from './dom';

const pictures = import.meta.glob('./art/track-*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const trackPicture = (def: TrackDef): string | undefined => pictures[`./art/${def.id}.webp`];

const drawn = new Map<string, { svg: string; facts: string }>();

function draw(def: TrackDef) {
  let made = drawn.get(def.id);
  if (made) return made;
  const track = new Track(def);
  const { main, joker } = track.paths;
  const [x0, z0, x1, z1] = [Math.min(...main.xs, ...joker.xs), Math.min(...main.zs, ...joker.zs), Math.max(...main.xs, ...joker.xs), Math.max(...main.zs, ...joker.zs)];
  const size = Math.max(x1 - x0, (z1 - z0) * 1.6);
  const w = size / 34;
  const point = (p: typeof main, i: number) => `${p.xs[i].toFixed(1)} ${p.zs[i].toFixed(1)}`;
  const line = (p: typeof main) => {
    let d = '';
    for (let i = 0; i < p.count; i += 3) d += `${d ? 'L' : 'M'}${point(p, i)}`;
    return p.closed ? `${d}Z` : `${d}L${point(p, p.count - 1)}`;
  };
  // The loose stretches of the lap, drawn over the tarmac.
  let dirt = '';
  let metres = 0;
  const steps = Math.floor(track.lapLength);
  let on = false;
  for (let s = 0; s < steps; s++) {
    const loose = track.surfaceAt('main', s) === 'dirt';
    if (loose) metres++;
    if (loose && (s % 3 === 0 || !on)) {
      const p = main.sample(s);
      dirt += `${on ? 'L' : 'M'}${p.x.toFixed(1)} ${p.z.toFixed(1)}`;
    }
    on = loose;
  }
  const [a, b] = [main.pointAt(0, -main.width), main.pointAt(0, main.width)];
  const jumps = def.jumps.length;
  made = {
    svg: `<svg viewBox="${x0 - w * 1.5} ${z0 - w * 1.5} ${x1 - x0 + 3 * w} ${z1 - z0 + 3 * w}" aria-hidden="true"><g fill="none" stroke-linejoin="round" stroke-linecap="round">
      <path class="edge" d="${line(main)}" stroke-width="${w * 1.6}"/><path class="joker" d="${line(joker)}" stroke-width="${w * 0.5}" stroke-dasharray="${w * 0.9} ${w * 0.9}"/>
      <path class="road" d="${line(main)}" stroke-width="${w * 0.75}"/><path class="dirt" d="${dirt}" stroke-width="${w * 0.75}"/>
      <path class="line" d="M${a[0]} ${a[1]}L${b[0]} ${b[1]}" stroke-width="${w * 0.6}"/></g></svg>`,
    facts: `${Math.round(track.lapLength)} m lap · ${Math.round((metres / steps) * 100)}% gravel · ${jumps} jump${jumps === 1 ? '' : 's'}`,
  };
  drawn.set(def.id, made);
  return made;
}

/** The lap with its gravel in another colour, and the joker dashed. */
export function trackOutline(def: TrackDef): HTMLElement {
  const el = h('span', { class: 'outline' });
  el.innerHTML = draw(def).svg;
  return el;
}

/** "980 m lap · 38% gravel · 1 jump": what the setup calls depend on. */
export const trackFacts = (def: TrackDef): string => draw(def).facts;
