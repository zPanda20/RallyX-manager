/** The timing tower: position, team, number, code, places won or lost, joker, and gap or interval. */
import { teamOf } from '../sim/field';
import { standingsAt, type Standing } from '../sim/timelineReader';
import type { Entry, RaceTimeline } from '../sim/types';
import { $, esc, setClass, setText, teamStripe } from './dom';

/** Row pitch in px, as in broadcast.css. */
const ROW = 28;

interface Row {
  li: HTMLLIElement;
  pos: Element;
  moved: Element;
  joker: Element;
  gap: Element;
  /** Position last shown, to flash a change. */
  last: number;
}

export class Tower {
  private rows: Row[] = [];
  private interval = false;

  constructor(private readonly pickCar: (car: number) => void) {
    const mode = $('gap-mode');
    mode.onclick = () => {
      this.interval = !this.interval;
      mode.textContent = this.interval ? 'Interval' : 'Gap';
    };
  }

  setRace(entries: Entry[], focusDriverIds: string[]) {
    const list = $('tower');
    list.innerHTML = '';
    list.style.height = `${entries.length * ROW}px`;
    this.rows = entries.map(({ driver, calls }, i) => {
      const team = teamOf(driver);
      const li = document.createElement('li');
      li.innerHTML = `<span class="pos"></span><span class="team" style="background:${teamStripe(team?.colours ?? ['#888', '#444'])}"></span><span class="num">${esc(driver.number)}</span><span class="code">${esc(driver.code)}</span><span class="moved"></span><span class="joker">J</span><span class="gap"></span>`;
      li.title = `${driver.name} (${team?.name ?? ''}) · joker ${calls.joker} · ${calls.aggression === 'elbows' ? 'elbows out' : calls.aggression} · ${calls.start} start`;
      li.classList.toggle('mine', focusDriverIds.includes(driver.id));
      li.onclick = () => this.pickCar(i);
      list.append(li);
      const q = (c: string) => li.querySelector(`.${c}`)!;
      return { li, pos: q('pos'), moved: q('moved'), joker: q('joker'), gap: q('gap'), last: 0 };
    });
  }

  update(tl: RaceTimeline, t: number, onAir: number, picked: number | null) {
    const st = standingsAt(tl, t);
    const list = $('tower');
    const still = list.classList.contains('still');
    st.forEach((s, i) => {
      const r = this.rows[s.car];
      if (r.last !== s.position) {
        r.li.style.transform = `translateY(${i * ROW}px)`;
        // Restart the flash if one is still running.
        if (r.last && t > tl.startTime) {
          const cls = s.position < r.last ? 'up' : 'down';
          r.li.classList.remove('up', 'down');
          void r.li.offsetWidth;
          r.li.classList.add(cls);
        }
        r.last = s.position;
      }
      setText(r.pos, String(s.position));
      const moved = s.car + 1 - s.position;
      setText(r.moved, moved === 0 || s.retired ? '' : `${moved > 0 ? '▲' : '▼'}${Math.abs(moved)}`);
      setClass(r.moved, 'lost', moved < 0);
      setClass(r.joker, 'done', s.jokerDone && !s.onJoker);
      setClass(r.joker, 'on', s.onJoker);
      setText(r.gap, this.gapText(st, i));
      setClass(r.li, 'onair', s.car === onAir);
      setClass(r.li, 'picked', s.car === picked);
      setClass(r.li, 'out', s.retired);
    });
    if (still) {
      // Let the rows land before transitions come back.
      void list.offsetWidth;
      list.classList.remove('still');
    }
  }

  /** Forget the shown positions, so a jump in playback doesn't flash every row. */
  settle() {
    for (const r of this.rows) {
      r.last = 0;
      r.li.classList.remove('up', 'down');
    }
    $('tower').classList.add('still');
  }

  private gapText(st: Standing[], i: number): string {
    const s = st[i];
    if (s.retired) return 'OUT';
    if (i === 0) return s.finished ? 'Winner' : 'Leader';
    if (s.gap === null) return '';
    const gap = this.interval ? s.gap - (st[i - 1].gap ?? 0) : s.gap;
    return `+${Math.max(0, gap).toFixed(2)}`;
  }
}
