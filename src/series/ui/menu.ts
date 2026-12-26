/** index.html: the main menu and the save slots. */
import './series.css';
import { isComplete, yearOf } from '../career';
import { clearSlot, listSlots, type SlotContents } from '../saves';
import { championshipName, eventName, seasonState, seasonTeam } from '../season';
import seasonPicture from './art/menu-season.webp';
import watchPicture from './art/menu-watch.webp';
import { backdrop, button, h, logo } from './dom';
import { applyTheme } from './theme';
import { trackDef } from '../../track/tracks';
import { trackPicture } from './trackArt';

const menu = document.getElementById('menu')!;
const saves = document.getElementById('saves')!;
document.body.prepend(backdrop());
let confirming: number | null = null;

function render() {
  let slots: SlotContents[] = [];
  try {
    slots = listSlots();
  } catch {
    saves.replaceChildren(h('p', { class: 'problem' }, 'This browser blocks storage for this site, so seasons can’t be saved.'));
  }
  const last = slots.flatMap((s) => (s.status === 'ok' ? [s] : [])).sort((a, b) => b.savedAt.localeCompare(a.savedAt))[0];
  // In the colours of the team you played last.
  const lastSeason = last && (last.season.world ?? last.season);
  const team = lastSeason?.teamId ? seasonTeam(lastSeason, lastSeason.teamId) : null;
  applyTheme(team);
  const link = (label: string, sub: string, href: string, cls = '', picture?: string) =>
    h('a', { class: `card menu-item ${cls} ${picture ? 'has-picture' : ''}`, href, style: picture ? `--picture: url("${picture}")` : undefined }, cls === 'main' && team ? logo(team, 64) : null, h('b', {}, label), h('span', {}, sub), h('i', { class: 'go' }, '→'));
  menu.replaceChildren(
    ...(last ? [link('Continue', describe(last), `./season.html?slot=${last.slot}`, 'main', trackPicture(trackDef(lastSeason!.calendar[lastSeason!.events.length - 1].trackId)))] : []),
    link('New season', 'Pick a team and race for your region’s title', './new-season.html', last ? '' : 'main', seasonPicture),
    link('Spectator', 'Watch a race, an event or a whole season', './spectator.html', '', watchPicture),
    link('Credits', 'Who made what', './credits.html', 'slim'));
  const used = slots.filter((s) => s.status !== 'empty');
  if (used.length) saves.replaceChildren(h('h2', {}, 'Saved seasons'), ...used.map(row));
  else if (slots.length) saves.replaceChildren();
}

function describe({ season: saved }: Extract<SlotContents, { status: 'ok' }>): string {
  const season = saved.world ?? saved;
  const st = seasonState(season);
  const who = season.teamId === null ? 'Spectator' : seasonTeam(season, season.teamId).name;
  const where = [championshipName(season), yearOf(saved) > 1 ? `Season ${yearOf(saved)}` : ''].filter(Boolean).join(' · ');
  return [who, where, st.current !== null ? eventName(season, st.current) : isComplete(saved) ? 'finished, next season to come' : season.region === undefined ? 'finished' : 'finished, World Championship next'].filter(Boolean).join(' · ');
}

function row(s: SlotContents) {
  const asking = confirming === s.slot;
  return h('div', { class: 'save' },
    s.status === 'ok' && s.season.teamId !== null ? logo(seasonTeam(s.season, s.season.teamId), 36) : h('span', { class: 'logo none' }, '–'),
    h('span', { class: 'what' },
      h('b', {}, s.status === 'ok' ? describe(s) : s.status === 'newer' ? 'From a newer version of the game' : 'This save can’t be read'),
      s.status === 'ok' ? h('small', {}, `Slot ${s.slot} · saved ${new Date(s.savedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`) : h('small', {}, `Slot ${s.slot}`)),
    asking ? button('Keep', () => { confirming = null; render(); }, 'small') : s.status === 'ok' ? h('a', { class: 'btn small', href: `./season.html?slot=${s.slot}` }, 'Load') : null,
    button(asking ? 'Delete for good' : 'Delete', () => {
      if (asking) clearSlot(s.slot);
      confirming = asking ? null : s.slot;
      render();
    }, asking ? 'small danger' : 'small', { 'aria-label': asking ? `Delete slot ${s.slot} for good` : `Delete slot ${s.slot}` }));
}

render();
addEventListener('pageshow', (e) => {
  if (e.persisted) render();
});
