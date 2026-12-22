/** The small track map: every car as a dot in its team's colours. */
import { teamOf } from '../sim/field';
import { sampleCar, type CarSample } from '../sim/timelineReader';
import { FLAG, type Entry, type RaceTimeline } from '../sim/types';
import type { Track } from '../track/track';
import type { TrackPath } from '../track/trackPath';
import { $, esc, setClass } from './dom';

export class TrackMap {
  private dots: SVGGElement[] = [];
  private readonly s = {} as CarSample;
  /** Metres per dot radius: dots keep their size on any track. */
  private readonly r: number;

  constructor(track: Track) {
    const [x0, z0, x1, z1] = track.bounds();
    const size = Math.max(x1 - x0, (z1 - z0) * 1.5);
    this.r = size / 48;
    const pad = this.r * 2.2;
    const line = (p: TrackPath) => {
      let d = '';
      for (let i = 0; i < p.count; i += 4) d += `${d ? 'L' : 'M'}${p.xs[i].toFixed(1)} ${p.zs[i].toFixed(1)}`;
      return p.closed ? `${d}Z` : `${d}L${p.xs[p.count - 1].toFixed(1)} ${p.zs[p.count - 1].toFixed(1)}`;
    };
    const { main, joker, start } = track.paths;
    const w = size / 38;
    const [ax, az] = main.pointAt(0, -main.width);
    const [bx, bz] = main.pointAt(0, main.width);
    $('map').innerHTML = `<svg viewBox="${x0 - pad} ${z0 - pad} ${x1 - x0 + 2 * pad} ${z1 - z0 + 2 * pad}">
      <g fill="none" stroke-linejoin="round" stroke-linecap="round">
        <path class="spur" d="${line(start)}" stroke-width="${w * 0.6}"/>
        <path class="edge" d="${line(main)}" stroke-width="${w * 1.7}"/>
        <path class="joker" d="${line(joker)}" stroke-width="${w * 0.8}"/>
        <path class="road" d="${line(main)}" stroke-width="${w}"/>
        <path class="line" d="M${ax} ${az}L${bx} ${bz}" stroke-width="${w * 0.7}"/>
      </g><g id="map-dots"></g></svg>`;
  }

  setRace(entries: Entry[]) {
    const g = document.getElementById('map-dots')!;
    // Last on the grid first, so the front runners are drawn on top.
    g.innerHTML = entries
      .map((e, i) => {
        const [a, b] = teamOf(e.driver)?.colours ?? ['#888', '#444'];
        return `<g data-car="${i}"><circle class="ring" r="${this.r * 1.75}"/><circle r="${this.r}" fill="${esc(a)}" stroke="${esc(b)}" stroke-width="${this.r * 0.45}"/></g>`;
      })
      .reverse()
      .join('');
    this.dots = entries.map((_, i) => g.querySelector<SVGGElement>(`[data-car="${i}"]`)!);
  }

  update(tl: RaceTimeline, t: number, onAir: number) {
    this.dots.forEach((dot, i) => {
      const s = sampleCar(tl, t, i, this.s);
      dot.setAttribute('transform', `translate(${s.x.toFixed(1)} ${s.z.toFixed(1)})`);
      setClass(dot, 'onair', i === onAir);
      setClass(dot, 'out', (s.flags & FLAG.retired) !== 0);
    });
  }
}
