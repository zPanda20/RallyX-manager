/** The graphics over the picture: tower, lap and clock, banners, ticker and the result card. */
import { teamOf } from '../sim/field';
import { leaderLap, standingsAt } from '../sim/timelineReader';
import type { RaceTimeline } from '../sim/types';
import { bannerText, eventLabel, tickerText } from './eventText';
import type { RaceSession } from './session';

const $ = (id: string) => document.getElementById(id)!;
const esc = (s: unknown) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const fmtTime = (t: number | null) => (t === null ? '-' : `${Math.floor(t / 60)}:${(t % 60).toFixed(3).padStart(6, '0')}`);

export interface OverlayActions {
  /** A click on a car in the tower. */
  pickCar(car: number): void;
  /** The viewer is done with a race the Series lane handed over. */
  continueSeries(): void;
  newRace(): void;
}

export class Overlays {
  private readonly rows: HTMLLIElement[] = [];
  private resultsShown = false;
  private session!: RaceSession;
  private tl!: RaceTimeline;

  constructor(private readonly actions: OverlayActions) {}

  setLoading(on: boolean) {
    $('loading').hidden = !on;
  }

  /** Start showing a new race. */
  setRace(session: RaceSession, tl: RaceTimeline) {
    this.session = session;
    this.tl = tl;
    $('race-name').textContent = session.raceName;
    $('event-name').textContent = session.eventName ?? '';
    $('event-name').hidden = !session.eventName;
    $('weather').textContent = session.weather ?? '';
    $('weather').hidden = !session.weather;
    this.hideResults();
    this.buildTower();
  }

  hideResults() {
    this.resultsShown = false;
    $('results').hidden = true;
  }

  private buildTower() {
    const tower = $('tower');
    tower.innerHTML = '';
    this.rows.length = 0;
    this.session.setup.entries.forEach((e, i) => {
      const li = document.createElement('li');
      const team = teamOf(e.driver);
      li.innerHTML = `<span class="pos"></span><span class="bar" style="background:${esc(team?.colours[0] ?? '#888')}"></span><span class="num">${esc(e.driver.number)}</span><span class="code">${esc(e.driver.code)}</span><span class="joker">J</span><span class="gap"></span>`;
      li.title = `${e.driver.name} (${team?.name ?? ''}) · joker ${e.calls.joker} · ${e.calls.aggression === 'elbows' ? 'elbows out' : e.calls.aggression} · ${e.calls.start} start`;
      li.addEventListener('click', () => this.actions.pickCar(i));
      this.rows.push(li);
      tower.appendChild(li);
    });
  }

  update(t: number, focus: number) {
    const { tl } = this;
    const entries = this.session.setup.entries;
    const st = standingsAt(tl, t);
    const tower = $('tower');
    st.forEach((s, i) => {
      const li = this.rows[s.car];
      if (tower.children[i] !== li) tower.insertBefore(li, tower.children[i] ?? null);
      li.querySelector('.pos')!.textContent = String(s.position);
      const j = li.querySelector('.joker')!;
      j.classList.toggle('done', s.jokerDone);
      j.classList.toggle('on', s.onJoker);
      li.querySelector('.gap')!.textContent = s.retired ? 'DNF' : i === 0 ? (s.finished ? 'WIN' : 'Leader') : s.gap === null ? '' : `+${s.gap.toFixed(3)}`;
      li.classList.toggle('focus', s.car === focus);
      li.classList.toggle('out', s.retired);
    });

    $('lap').textContent = t < tl.startTime ? 'GRID' : st[0].finished ? 'FINISH' : `LAP ${leaderLap(tl, t)}/${tl.laps}`;
    const rt = Math.max(0, t - tl.startTime);
    $('clock').textContent = `${Math.floor(rt / 60)}:${(rt % 60).toFixed(1).padStart(4, '0')}`;

    // Start lights, then event banners.
    const banner = $('banner');
    if (t < tl.startTime) {
      const on = Math.min(5, Math.floor((t / tl.startTime) * 6));
      banner.className = 'show lights';
      banner.innerHTML = Array.from({ length: 5 }, (_, i) => `<span class="light${i < on ? ' on' : ''}"></span>`).join('');
    } else {
      const recent = [...tl.events].reverse().find((e) => e.t <= t && t - e.t < 2.2 && bannerText(e, entries, tl.laps));
      banner.className = recent ? 'show' : '';
      if (recent) banner.textContent = bannerText(recent, entries, tl.laps);
    }

    const ticker = $('ticker');
    const shown = tl.events.filter((e) => e.t <= t && tickerText(e, entries)).slice(-6).reverse();
    const html = shown.map((e) => `<li class="${e.type}"><b>${eventLabel(e)}</b>${esc(tickerText(e, entries))}</li>`).join('');
    if (ticker.innerHTML !== html) ticker.innerHTML = html;

    if (t >= tl.endTime && !this.resultsShown) this.showResults();
  }

  private showResults() {
    this.resultsShown = true;
    const { tl, session } = this;
    const win = tl.results[0];
    const rows = tl.results
      .map((r) => {
        const { driver } = session.setup.entries[r.car];
        const time = r.status === 'dnf' ? 'DNF' : r.position === 1 ? fmtTime(r.totalTime) : `+${(r.totalTime! - (win.totalTime ?? 0)).toFixed(3)}`;
        const pen = r.penalty ? ` <small>(+${r.penalty} s)</small>` : '';
        const moved = r.gridPosition - r.position;
        return `<tr><td>${r.position}</td><td>#${esc(driver.number)}</td><td>${esc(driver.name)}</td><td>${esc(teamOf(driver)?.name ?? '')}</td><td>${time}${pen}</td><td>${r.bestLap?.toFixed(3) ?? '-'}</td><td>L${r.jokerLap ?? '-'}</td><td>${moved > 0 ? `▲${moved}` : moved < 0 ? `▼${-moved}` : '–'}</td></tr>`;
      })
      .join('');
    const title = ['Result', session.eventName, session.raceName].filter(Boolean).map(esc).join(' · ');
    const buttons = session.spec
      ? '<button id="continue">Continue</button>'
      : '<button id="close-results">Close</button> <button id="again">New race</button>';
    const el = $('results');
    el.innerHTML = `<div class="card"><h2>${title}</h2><table><tr><th>Pos</th><th>No</th><th>Driver</th><th>Team</th><th>Time</th><th>Best lap</th><th>Joker</th><th>Grid</th></tr>${rows}</table>${buttons}</div>`;
    el.hidden = false;
    if (session.spec) $('continue').onclick = () => this.actions.continueSeries();
    else {
      $('close-results').onclick = () => (el.hidden = true);
      $('again').onclick = () => this.actions.newRace();
    }
  }
}
