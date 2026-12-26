/** The race weekend: every race of a round, with its starting grid from above or its result. */
import { trackDef } from '../../../track/tracks';
import type { EventState, RacePlan, Stage } from '../../format';
import { championshipName, eventName, seasonDriver, seasonTeam } from '../../season';
import { button, h, ordinal, title, weatherChip } from '../dom';
import { startingGrid } from '../startingGrid';
import { classificationTable, cutLines, driverCell, eventPointsTable, placedDriver } from '../tables';
import { trackFacts } from '../trackArt';
import { entryPanel } from './home';
import type { SeasonUi } from './ui';

type Look = 'grid' | 'result';
/** What the player opened by hand, by round: the rest follows the race that is up next. */
const picked = new Map<string, { stage?: string; look?: Look }>();

export function weekendScreen(ui: SeasonUi): HTMLElement {
  const { season, st, shown } = ui;
  const e = st.events[shown];
  const next = e.nextRace;
  const id = season.events[shown].id;
  const pick = picked.get(id) ?? {};
  const choose = (p: typeof pick) => {
    picked.set(id, { ...pick, ...p });
    ui.render();
  };
  const open = pick.stage === 'points' ? null : e.stages.find((x) => x.key === pick.stage) ?? (next ? e.stages.find((x) => x.races.some((r) => r.id === next.id))! : null);
  const points = e.classification ? 'Event result' : 'Event points';
  const { liveries } = season.events[shown];
  return h('main', {}, actions(ui, e), entryPanel(ui, shown),
    h('nav', { class: 'stages', 'aria-label': 'Stages' },
      e.stages.map((x) => {
        const done = x.races.filter((r) => r.result).length;
        return button(x.name, () => choose({ stage: x.key, look: undefined }), `stage-tab ${x.done ? 'done' : ''} ${x.races.some((r) => r.id === next?.id) ? 'now' : ''}`,
          { 'aria-pressed': String(x === open), title: `${done} of ${x.races.length} race${x.races.length === 1 ? '' : 's'} done` });
      }),
      button(points, () => choose({ stage: 'points' }), 'stage-tab last', { 'aria-pressed': String(!open) })),
    open ? stageView(ui, e, open, pick.look, (look) => choose({ stage: open.key, look }))
      : h('section', { class: 'panel scroll' }, e.classification ? classificationTable(season, e.classification, liveries) : eventPointsTable(season, e, liveries)));
}

function actions(ui: SeasonUi, e: EventState): HTMLElement {
  const { season, st, shown, mine } = ui;
  const next = e.nextRace;
  const { trackId, weather } = season.calendar[shown];
  const entered = season.events[shown].seeding.some((id) => mine.has(id));
  const round = (r: RacePlan) => r.id.replace(/-r\d+$|\d+$/, '');
  const heading = (kicker: string, name: string, text: string) => h('div', {},
    h('p', { class: 'kicker' }, `${eventName(season, shown)} · ${kicker}`), title(name),
    h('p', { class: 'conditions' }, weatherChip(weather), trackFacts(trackDef(trackId))), h('p', {}, text));
  if (next) {
    const text = ui.isMine(next) ? `${next.grid!.flatMap((id, i) => (mine.has(id) ? [`${seasonDriver(season, id).name} starts ${ordinal(i + 1)}`] : [])).join(', ')}.` : `${next.laps} laps, ${next.size} cars.`;
    return h('div', { class: 'bar' }, heading('Next race', next.name, text), h('span', { class: 'spacer' }), h('div', { class: 'bar-buttons' },
      season.level === 'world' ? button('Sim through to the end', () => ui.skipSeason()) : null,
      button('Skip rest of event', () => ui.skipUntil(() => false)),
      next.round === 'heat' || next.round === 'quarter' ? button('Skip round', () => ui.skipUntil((r) => round(r) !== round(next))) : null,
      entered && !ui.isMine(next) ? button('Skip to my next race', () => ui.skipUntil(ui.isMine)) : null,
      ui.isMine(next) ? null : button('Skip race', () => ui.start(next, 'skip')),
      ui.isMine(next) ? button('Set calls and race', () => ui.openCalls(next), 'primary') : button('Watch race', () => ui.start(next, 'watch'), 'primary')));
  }
  const winner = seasonDriver(season, e.classification![0].driverId);
  const over = st.current === null && shown === season.events.length - 1 && season.calendar.length > 1;
  const champion = seasonDriver(season, st.drivers[0].id);
  return h('div', { class: 'bar' },
    over ? heading(championshipName(season) ? `${championshipName(season)}, final result` : 'Season over', `${champion.name} is champion`, `Teams’ champion: ${seasonTeam(season, st.teams[0].id).name}. ${winner.name} won this round.`)
      : heading('Event winner', winner.name, seasonTeam(season, winner.team).name),
    h('span', { class: 'spacer' }),
    h('div', { class: 'bar-buttons' },
      shown < season.events.length - 1 ? button(`Go to ${eventName(season, shown + 1)}`, () => ui.showEvent(shown + 1), 'primary')
        : season.region !== undefined ? button('Back to home', () => ui.go('home'), 'primary') : h('a', { class: 'btn primary', href: './index.html' }, 'Main menu')));
}

function stageView(ui: SeasonUi, e: EventState, stage: Stage, chosen: Look | undefined, choose: (look: Look) => void): HTMLElement {
  const { shape } = e;
  const goes = stage.round === 'quarter' ? `Top ${shape.quarterAdvance} of each go to the semis`
    : stage.round === 'semi' ? `Top ${shape.semiAdvance} of each go to the final, the next ${shape.lcqFromEachSemi} to the Last Chance`
    : stage.round === 'lcr' ? `Top ${shape.lcqAdvance} go to the final`
    : stage.round === 'final' ? `The top ${stage.races[0].size > 10 ? 10 : stage.races[0].size} score by finishing order`
    : `${stage.races.filter((r) => r.result).length} of ${stage.races.length} races done`;
  const look = chosen ?? (stage.done ? 'result' : 'grid');
  return h('section', { class: 'stage' },
    h('header', { class: 'stage-head' }, h('h2', {}, stage.name), h('p', {}, goes), h('span', { class: 'spacer' }),
      h('div', { class: 'segs', role: 'group', 'aria-label': 'Show' }, ([['grid', 'Starting grids'], ['result', 'Results']] as const).map(([k, label]) =>
        button(label, () => choose(k), 'seg', { 'aria-pressed': String(look === k), disabled: k === 'result' && !stage.races.some((r) => r.result) })))),
    h('div', { class: `races ${stage.races.length > 2 ? 'many' : 'few'}` }, stage.races.map((r) => raceCard(ui, e, r, look))));
}

function raceCard(ui: SeasonUi, e: EventState, race: RacePlan, look: Look): HTMLElement {
  const { season, shown, mine } = ui;
  const isNext = race.id === e.nextRace?.id;
  const { liveries } = season.events[shown];
  // The stage's heading already names a stage with one race.
  const name = race.round === 'heat' ? race.name.split(' · ')[1] : race.round === 'quarter' || race.round === 'semi' ? race.name : 'Race';
  const ours = race.grid?.some((id) => mine.has(id));
  return h('article', { class: `panel race ${isNext ? 'next' : ''} ${ours ? 'has-ours' : ''}` },
    h('header', {}, h('h3', {}, name), h('small', {}, race.result ? 'Finished' : isNext ? 'Up next' : `${race.laps} laps`)),
    race.result && look === 'result' ? resultList(ui, e, race) : startingGrid(season, race, trackDef(season.calendar[shown].trackId), liveries),
    h('footer', {}, race.result
      ? [look === 'grid' ? h('span', { class: 'winner' }, driverCell(season, race.result[0].driverId, false), 'won') : null, h('a', { class: 'btn small', href: `#result/${race.id}`, 'aria-label': `Full result of ${race.name}` }, 'Full result')]
      : race.grid ? [
        button('Skip', () => ui.start(race, 'skip'), 'small', { 'aria-label': `Skip ${race.name}` }),
        button(ours ? 'Set calls' : 'Watch', () => ui.start(race, 'watch'), `small ${isNext ? 'primary' : ''}`, { 'aria-label': `${ours ? 'Set calls for' : 'Watch'} ${race.name}` })]
        : null));
}

function resultList(ui: SeasonUi, e: EventState, race: RacePlan): HTMLElement {
  const cuts = cutLines(ui.season, race, e);
  const { liveries } = ui.season.events[ui.shown];
  return h('ol', { class: 'result-list' }, race.result!.map((r) => h('li', { class: `${ui.mine.has(r.driverId) ? 'mine' : ''} ${r.dnf ? 'out' : ''} ${cuts[r.position] && r.position > 1 ? 'cut' : ''}` },
    h('b', {}, r.position), placedDriver(ui.season, r.driverId, r.position, liveries?.[r.driverId]), r.dnf ? h('small', {}, 'DNF') : null)));
}
