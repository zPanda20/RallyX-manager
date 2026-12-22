/** The results screen at the end of a race. */
import { teamOf } from '../sim/field';
import type { RaceTimeline } from '../sim/types';
import { $, esc } from './dom';
import type { RaceSession } from './session';
import { teamMark } from './teamMark';

const fmtTime = (t: number | null) => (t === null ? '-' : `${Math.floor(t / 60)}:${(t % 60).toFixed(3).padStart(6, '0')}`);

export function resultsHtml(session: RaceSession, tl: RaceTimeline): string {
  const win = tl.results[0];
  const fastest = Math.min(...tl.results.map((r) => r.bestLap ?? Infinity));
  // Tyres are part of the story when it isn't dry.
  const mixed = tl.weather !== 'dry';
  const rows = tl.results.map((r) => {
    const { driver, calls } = session.setup.entries[r.car];
    const team = teamOf(driver);
    const out = r.status === 'dnf' || r.totalTime === null;
    const time = out ? 'DNF' : r.position === 1 ? fmtTime(r.totalTime) : `+${(r.totalTime! - (win.totalTime ?? 0)).toFixed(3)}`;
    const moved = r.gridPosition - r.position;
    const cls = [r.position === 1 && 'win', out && 'out', session.focusDriverIds.includes(driver.id) && 'mine'].filter(Boolean).join(' ');
    return `<tr class="${cls}"><td class="pos">${r.position}</td><td>${teamMark(team)}</td><td class="num">${esc(driver.number)}</td><td class="driver">${esc(driver.name)}</td><td class="team">${esc(team?.name ?? '')}</td><td class="time">${time}${r.penalty ? `<small>incl. ${r.penalty} s penalty</small>` : ''}</td><td class="best${r.bestLap === fastest ? ' fastest' : ''}">${r.bestLap?.toFixed(3) ?? '-'}</td><td>${r.jokerLap ? `Lap ${r.jokerLap}` : '-'}</td>${mixed ? `<td>${calls.tyres === 'wet' ? 'Wet' : 'Dry'}</td>` : ''}<td class="moved${moved < 0 ? ' lost' : ''}">${moved > 0 ? `▲${moved}` : moved < 0 ? `▼${-moved}` : '-'}</td></tr>`;
  });
  const buttons = session.spec
    ? '<button id="continue" class="primary">Continue</button>'
    : '<button id="close-results">Close</button><button id="again" class="primary">New race</button>';
  const reel = '<button id="watch-top">Top moments</button>';
  return `<div class="card"><header><div><span>${esc(session.eventName ?? 'Result')}</span><h2>${esc(session.raceName)}</h2></div></header>
    <table><thead><tr><th></th><th></th><th>No</th><th>Driver</th><th>Team</th><th class="time">Time</th><th class="best">Best lap</th><th>Joker</th>${mixed ? '<th>Tyres</th>' : ''}<th class="moved">Grid</th></tr></thead><tbody>${rows.join('')}</tbody></table>
    <footer>${reel}${buttons}</footer></div>`;
}

export function showResults(session: RaceSession, tl: RaceTimeline, actions: { continueSeries(): void; topMoments(): void; newRace(): void }) {
  const el = $('results');
  el.innerHTML = resultsHtml(session, tl);
  el.hidden = false;
  $('watch-top').onclick = () => actions.topMoments();
  if (session.spec) $('continue').onclick = () => actions.continueSeries();
  else {
    $('close-results').onclick = () => (el.hidden = true);
    $('again').onclick = () => actions.newRace();
  }
}
