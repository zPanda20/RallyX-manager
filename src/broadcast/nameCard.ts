/** The driver card, bottom left, when the picture cuts to another car. */
import { teamOf } from '../sim/field';
import type { Entry } from '../sim/types';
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

  update(entries: Entry[], car: number, position: number, dt: number) {
    const el = $('name-card');
    if (car !== this.car) {
      this.car = car;
      this.left = SHOW;
      const { driver } = entries[car];
      const team = teamOf(driver);
      el.innerHTML = `<div class="plate" style="background:${teamStripe(teamColours(team))}"><span>${esc(driver.number)}</span></div>${teamLogo(team)}<div class="who"><strong>${esc(driver.name)}</strong><span>${esc(team?.name ?? '')}</span></div><div class="place"></div>`;
      el.classList.add('show');
    }
    this.left -= dt;
    if (this.left <= 0) el.classList.remove('show');
    else setText(el.querySelector('.place')!, `P${position}`);
  }
}
