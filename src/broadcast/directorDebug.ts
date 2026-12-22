/** ?director=debug: the shot on air, the next ones, and the scored moments coming up. */
import type { Entry } from '../sim/types';
import type { Director } from './director';
import type { Moment } from './moments';
import './directorDebug.css';

export class DirectorDebug {
  private readonly el = document.createElement('pre');

  constructor() {
    this.el.id = 'director-debug';
    document.body.append(this.el);
  }

  update(d: Director, t: number, speed: number, only: number | null, entries: Entry[]) {
    const code = (i: number) => entries[i].driver.code;
    const who = (m: Moment) => (m.rival === undefined ? code(m.car) : `${code(m.car)}/${code(m.rival)}`);
    const { shot } = d;
    const plan = d.plan(speed, only);
    const at = (s: number) => `${(s - t >= 0 ? '+' : '') + (s - t).toFixed(1)}`.padStart(6);
    const line = (s: typeof shot) => `${s.cam}${s.spot ? ` ${s.spot.id}` : ''} on ${code(s.car)}: ${s.moment.kind} ${who(s.moment)}`;
    const shots = plan.filter((s) => s.from > t).slice(0, 4);
    const shown = new Set(plan.map((s) => s.moment));
    const moments = d.moments.filter((m) => m.t > t).sort((a, b) => a.t - b.t).slice(0, 12);
    this.el.textContent = [
      `ON AIR  ${line(shot)}`,
      `        camera ${shot.camScore.toFixed(2)}, cut in ${Math.max(0, shot.to - t).toFixed(1)} s`,
      '',
      'NEXT SHOTS',
      ...shots.map((s) => `${at(s.from)}  ${line(s)}`),
      '',
      'COMING UP (* = gets a shot)',
      ...moments.map((m) => `${at(m.t)} ${shown.has(m) ? '*' : ' '} ${m.score.toFixed(1).padStart(5)}  ${m.kind} ${who(m)}`),
    ].join('\n');
  }
}
