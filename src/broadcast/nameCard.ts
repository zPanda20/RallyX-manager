/** The driver card, bottom left, when the picture cuts to another car. */
import { teamOf } from '../sim/field';
import type { Entry, Weather } from '../sim/types';
import { $, esc, setText, teamStripe } from './dom';
import { teamColours, teamLogo } from './teamMark';

/** Seconds on screen. */
const SHOW = 4.5;

export class NameCard {
  private car = -1;
  private left = 0;

  hide() {
    this.car = -1;
    this.left = 0;
    $('name-card').classList.remove('show');
  }

  update(entries: Entry[], car: number, position: number, dt: number, weather: Weather) {
    const el = $('name-card');
    if (car !== this.car) {
      this.car = car;
      this.left = SHOW;
      const { driver, calls } = entries[car];
      // Worth knowing only when there was a choice to make.
      const tyres = weather === 'dry' ? '' : ` · ${calls.tyres === 'wet' ? 'Wet' : 'Dry'} tyres`;
      const team = teamOf(driver);
      el.innerHTML = `<div class="plate" style="background:${teamStripe(teamColours(team))}"><span>${esc(driver.number)}</span></div>${teamLogo(team)}<div class="who"><strong>${esc(driver.name)}</strong><span>${esc(driver.nationality)} · ${esc(team?.name ?? '')}${tyres}</span></div><div class="place"></div>`;
      el.classList.add('show');
    }
    this.left -= dt;
    if (this.left <= 0) el.classList.remove('show');
    else setText(el.querySelector('.place')!, `P${position}`);
  }
}
