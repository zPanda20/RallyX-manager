/** The off-season: the player's decisions one at a time, and the transfers it led to. */
import { OIL_TYPES, type ContractStatus, type MarketDecision } from 'race-manager-3d-engine/market';
import { carLabel, CARS } from '../../../sim/cars';
import type { DriverDef, FreeAgentDef } from '../../../sim/types';
import { yearOf } from '../../career';
import { CONFIG, OIL_PARTNERS, oilPays, overall, PRICES } from '../../money';
import { available, backingOf, ending, favouriteMake, interest, left, openSeats, outOfReach, question, settled, teamOf, type OffSeasonRun, type Question, type Swap, type Transfer } from '../../offSeason';
import { regionById, REGIONS, regionOfTeam } from '../../regions';
import { seasonTeam, type SeasonRecord } from '../../season';
import { everyone, freeAgentsOf } from '../../winter';
import { badgeUrl } from '../badges';
import { carPicture } from '../carPictures';
import { button, h, logo, title } from '../dom';
import { accountsList, amount, contractLine, credits, OIL_NAMES } from '../money';
import { ratingBars } from '../callsView';
import { table } from '../tables';
import type { SeasonUi } from './ui';

type Driver = DriverDef | FreeAgentDef;

/** An offer the player is putting together. `pay` is times what the driver usually earns. */
interface Draft { pay: number; seasons: number; status: ContractStatus }
const FIRST_OFFER: Draft = { pay: 1, seasons: 2, status: 'equal' };
const PAY: { value: number; label: string }[] = [{ value: 0.8, label: 'Less' }, { value: 1, label: 'Usual' }, { value: 1.25, label: 'More' }, { value: 1.5, label: 'A lot more' }];

/** The offers of the step the player is on, by driver. A new step starts without any. */
let drafts: { step: string; offers: Map<string, Draft> } = { step: '', offers: new Map() };
/** How many free agents the list shows. */
let listed = 25;

const TITLES: Record<Question, [string, string]> = {
  makers: ['Pick your cars', 'Your deal with your manufacturer has ended. All cars are equally fast, but they look and sound different, and some cost more. Your livery comes with you.'],
  partners: ['Pick an oil partner', 'Your deal has ended. A partner pays you every season, and what you race on decides how often things break.'],
  retain: ['Talk to your drivers', 'These contracts have ended. Make an offer, or let a driver go. Those who say no can still hear you out later, but so will everyone else.'],
  bid: ['Sign free agents', 'Other teams are bidding too. Drivers take the best offer that is good enough, and ask for less as time goes on.'],
};

export function offSeasonScreen(ui: SeasonUi): HTMLElement {
  const run = ui.offSeason();
  const team = seasonTeam(ui.saved, run.team!);
  const asks = question(run);
  const step = `${ui.slot}/${ui.saved.id}/${ui.saved.offSeason!.steps.length}`;
  if (drafts.step !== step) {
    drafts = { step, offers: new Map(asks === 'retain' ? ending(run).map((d) => [d.driver, { ...FIRST_OFFER }]) : []) };
    listed = 25;
  }
  const [heading, text] = asks ? TITLES[asks] : ['Ready to race', 'Every seat has a driver.'];
  const round = asks === 'bid' ? ` · round ${run.state.offSeason!.bidRound} of ${CONFIG.bidRounds}` : '';
  return h('main', { class: 'off-season' },
    h('div', { class: 'bar' }, logo(team, 88), h('div', {}, h('p', { class: 'kicker' }, `Off-season before season ${yearOf(ui.saved) + 1}${round}`), title(heading), h('p', {}, text)),
      h('span', { class: 'spacer' }),
      asks ? button('Let the team decide the rest', ui.beginNext) : button(`Start season ${yearOf(ui.saved) + 1}`, ui.beginNext, 'primary')),
    answersPanel(ui.saved, run),
    asks === 'makers' ? makers(ui, run) : asks === 'partners' ? partners(ui, run) : asks ? offers(ui, run, asks) : done(ui, run));
}

const nameOf = (run: OffSeasonRun, id: string): string => run.drivers.get(id)!.name;
const seasonsText = (n: number): string => `${n} season${n === 1 ? '' : 's'}`;

function answersPanel(s: SeasonRecord, run: OffSeasonRun): HTMLElement | null {
  // A manufacturer can move a driver it pays to its factory team.
  const taken = run.state.moves.filter((m) => m.reason === 'placed' && m.from === run.team && m.to !== null);
  const make = teamOf(run).manufacturer;
  const before = run.makes.get(run.team!)!;
  // Only right after the choice, and at the end.
  const cars = run.refused ? h('li', { class: 'no' }, h('b', {}, run.refused), ` had better customers for its cars. You ${make === before ? 'stay with' : 'race with'} ${make}.`)
    : make !== before ? h('li', { class: 'yes' }, 'You race with ', h('b', {}, make), ' from next season.') : null;
  // The old manufacturer takes the drivers it pays for back.
  const recalled = Object.entries(run.state.offSeason?.recalled ?? {}).filter(([id]) => run.state.offSeason!.from[id]?.startsWith(`${run.team}/`));
  if (!run.answers.length && !taken.length && !cars) return null;
  return h('section', { class: 'panel answers' }, h('ul', {}, cars, recalled.map(([id, by]) => h('li', { class: 'no' }, h('b', {}, nameOf(run, id)), ` was paid by ${by} and leaves.`)), taken.map((m) =>
    h('li', { class: 'no' }, h('b', {}, nameOf(run, m.driver)), ` is moved to ${seasonTeam(s, m.to!).name} by the manufacturer that pays them.`)),
  run.answers.map(({ offer, yes, to }) =>
    h('li', { class: yes ? 'yes' : 'no' }, h('b', {}, nameOf(run, offer.driver)),
      yes ? ` signs for ${seasonsText(offer.seasons)}, for ${credits(offer.salary)} a year.`
        : to ? ` turns you down and signs for ${seasonTeam(s, to).name}.` : ' turns you down, and is still free.'))));
}

// --- Manufacturers -----------------------------------------------------------------------------

function makers(ui: SeasonUi, run: OffSeasonRun): HTMLElement {
  const team = teamOf(run);
  const driver = { team: team.id, seat: 1 };
  const { min, max } = CONFIG.deals.seasons;
  const lengths = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const card = (make: string) => {
    const car = CARS.find((c) => c.make === make)!;
    const mine = make === team.manufacturer;
    const others = run.state.teams.filter((t) => t.manufacturer === make && t.id !== team.id).map((t) => seasonTeam(ui.saved, t.id));
    const problem = outOfReach(run, make);
    const badge = badgeUrl(make);
    return h('article', { class: `panel partner maker ${problem ? 'out' : ''}` },
      carPicture(driver, { cars: { [team.id]: car.id } }),
      h('h3', {}, badge ? h('img', { src: badge, alt: '' }) : null, carLabel(car)),
      mine ? h('span', { class: 'tag' }, 'Your car so far') : null,
      h('p', { class: 'big' }, amount(PRICES[make]), h('small', {}, ' a season')),
      h('p', { class: 'muted others' }, others.length ? ['Also raced by', ...others.map((t) => logo(t, 24))] : 'No other team races it'),
      problem ? h('p', { class: 'muted' }, problem === 'full' ? 'It has no room for another team.' : 'You can’t pay for it.')
        : h('div', { class: 'add' }, lengths.map((n) => button(seasonsText(n), () => ui.decide([{ type: 'manufacturer', team: team.id, manufacturer: make, seasons: n }]), 'small', { 'aria-label': `Race with ${make} for ${seasonsText(n)}` }))));
  };
  const all = Object.keys(PRICES).sort((a, b) => Number(b === team.manufacturer) - Number(a === team.manufacturer) || PRICES[b] - PRICES[a] || a.localeCompare(b));
  return h('div', { class: 'partners' }, all.map(card));
}

// --- Oil partners ------------------------------------------------------------------------------

function partners(ui: SeasonUi, run: OffSeasonRun): HTMLElement {
  const team = teamOf(run);
  const cars = team.seats.length;
  const sorted = [...OIL_PARTNERS].sort((a, b) => a.type.localeCompare(b.type) || oilPays(b, cars) - oilPays(a, cars));
  const card = (p: (typeof OIL_PARTNERS)[number]) => h('article', { class: 'panel partner' },
    h('h3', {}, p.id), p.id === team.oil.partner ? h('span', { class: 'tag' }, 'Your partner so far') : null,
    h('p', { class: 'big' }, amount(oilPays(p, cars)), h('small', {}, ' a season')),
    h('div', { class: 'add' }, [1, 2, 3].map((n) => button(seasonsText(n), () => ui.decide([{ type: 'partner', team: team.id, partner: p.id, seasons: n }]), 'small', { 'aria-label': `Sign ${p.id} for ${seasonsText(n)}` }))));
  const less = Math.round((1 - OIL_TYPES.endurance.engineRisk) * 100);
  return h('div', { class: 'stack' }, (['endurance', 'budget'] as const).map((type) => h('section', {},
    h('div', { class: 'stage-head' }, h('h2', {}, type === 'endurance' ? 'For reliability' : 'For the money'), h('p', {}, type === 'endurance' ? `Engine trouble and retirements from failures happen ${less}% less often.` : `${OIL_NAMES.budget}, and the cars break as often as they always did.`)),
    h('div', { class: 'partners' }, sorted.filter((p) => p.type === type).map(card)))));
}

// --- Offers ------------------------------------------------------------------------------------

const salaryOf = (run: OffSeasonRun, id: string, d: Draft): number => Math.max(1, Math.round(run.usual.get(id)! * d.pay * 10) / 10);

/** What a driver would make of an offer. */
function mood(run: OffSeasonRun, id: string, d: Draft): [string, string] {
  const likes = interest(run, id, { salary: salaryOf(run, id, d), status: d.status });
  return likes > 0.03 ? ['Interested', 'up'] : likes > -0.03 ? ['Not sure', 'maybe'] : ['Not interested', 'down'];
}

function offers(ui: SeasonUi, run: OffSeasonRun, asks: 'retain' | 'bid'): HTMLElement {
  const made = drafts.offers;
  const seats = openSeats(run);
  const own = ending(run);
  const total = [...made].map(([id, d]) => ({ salary: salaryOf(run, id, d) }));
  const rest = left(run, total);
  const contracts = new Map(run.state.contracts.map((c) => [c.driver, c]));
  const leads = teamOf(run).seats.filter((x) => x.driver && contracts.get(x.driver)!.status === 'lead').length + [...made.values()].filter((d) => d.status === 'lead').length;
  const problem = rest < 0 && total.length ? `You are ${credits(-rest)} short for these offers.` : leads > 1 ? 'A team can have only one lead driver.' : null;

  const send = () => {
    const seatFor = new Map(own.map((x) => [x.driver, x.seat]));
    const free = [...seats];
    const decisions: MarketDecision[] = [...made].map(([driver, d]) => {
      const seat = asks === 'retain' ? seatFor.get(driver)! : free[0];
      free.splice(free.indexOf(seat), 1);
      return { type: 'offer', seat, driver, salary: salaryOf(run, driver, d), seasons: d.seasons, status: d.status };
    });
    // In the talks with their own drivers a team can't do anything yet about the seats of those who retired.
    const others = asks === 'retain' ? own.map((x) => x.seat).filter((x) => free.includes(x)) : free;
    ui.decide([...decisions, ...others.map((seat): MarketDecision => ({ type: 'no-offer', seat }))]);
  };
  const label = made.size ? `Make ${made.size === 1 ? 'the offer' : `${made.size} offers`}` : asks === 'retain' ? 'Let them all go' : 'Wait a round';

  return h('div', {},
    h('section', { class: 'panel entry budget' },
      h('div', {}, h('h2', {}, `${credits(rest)} left for next season`), h('p', { class: problem ? 'problem' : '' }, problem ?? `${seats.length} of ${teamOf(run).seats.length} seats open. Prize money, your oil partner, the cars and the drivers you have are counted.`)),
      h('div', { class: 'add' }, button(label, send, 'primary', { disabled: problem !== null }))),
    asks === 'retain' ? h('div', { class: 'driver-cards' }, own.map((x) => offerCard(ui, run, x.driver, 'Let go')))
      : h('div', {}, made.size ? h('div', { class: 'driver-cards' }, [...made.keys()].map((id) => offerCard(ui, run, id, 'Take back'))) : null, freeAgents(ui, run, seats.length)));
}

function offerCard(ui: SeasonUi, run: OffSeasonRun, id: string, dropLabel: string): HTMLElement {
  const d = run.drivers.get(id)!;
  const draft = drafts.offers.get(id);
  const change = (f: () => void) => {
    f();
    ui.render();
  };
  const seg = <K extends keyof Draft>(key: K, name: string, options: { value: Draft[K]; label: string }[]) =>
    h('div', { class: 'call' }, h('h4', {}, name), h('div', { class: 'segs', role: 'group', 'aria-label': `${name} for ${d.name}` }, options.map((o) =>
      button(o.label, () => change(() => (draft![key] = o.value)), 'seg', { 'aria-pressed': String(draft![key] === o.value) }))));
  const [text, cls] = draft ? mood(run, id, draft) : ['', ''];
  return h('article', { class: `panel driver-card offer ${draft ? '' : 'gone'}` },
    h('header', {}, h('div', {}, h('h3', {}, d.name), h('p', { class: 'muted' }, describe(d))), draft ? h('span', { class: `chip ${cls}` }, text) : null),
    draft ? [
      h('p', { class: 'contract' }, h('span', {}, 'You offer'), h('b', {}, `${amount(salaryOf(run, id, draft))} a year`)),
      seg('pay', `Pay (usually earns ${amount(run.usual.get(id)!)})`, PAY),
      seg('seasons', 'Seasons', [1, 2, 3].map((n) => ({ value: n, label: String(n) }))),
      seg('status', 'Place in the team', [{ value: 'support', label: 'Support' }, { value: 'equal', label: 'Equal' }, { value: 'lead', label: 'Lead' }]),
    ] : h('p', { class: 'muted' }, 'You let this driver go.'),
    ratingBars(d.ratings),
    button(draft ? dropLabel : 'Make an offer after all', () => change(() => (draft ? drafts.offers.delete(id) : drafts.offers.set(id, { ...FIRST_OFFER }))), 'small'));
}

function describe(d: Driver): string {
  const brings = backingOf(d.id);
  const make = favouriteMake(d.id);
  return [d.nationality, `${d.age} years`, make ? `loves ${make}` : null, brings ? `brings ${credits(brings)} a year` : null].filter(Boolean).join(' · ');
}

function freeAgents(ui: SeasonUi, run: OffSeasonRun, seats: number): HTMLElement {
  const all = available(run);
  const team = teamOf(run);
  const full = drafts.offers.size >= seats;
  return h('section', { class: 'panel scroll' },
    h('header', { class: 'panel-head' }, h('div', {}, h('h2', {}, 'Free agents'), h('p', {}, `${all.length} drivers without a contract, the best first.`))),
    table([{ label: 'Driver' }, { label: 'Last team', cls: 'wide' }, { label: 'Age', cls: 'num' }, { label: 'Rating', cls: 'num' }, { label: 'Pace', cls: 'num' }, { label: 'Usually earns', cls: 'num' }, { label: 'In your team' }, { label: '' }],
      all.slice(0, listed).map((d) => {
        const [text, cls] = mood(run, d.id, FIRST_OFFER);
        const last = run.state.offSeason!.from[d.id]?.split('/')[0];
        const brings = backingOf(d.id);
        return {
          mine: last === team.id,
          cells: [h('span', { class: 'two-lines' }, h('b', {}, d.name), h('small', {}, [d.nationality, favouriteMake(d.id) ? `loves ${favouriteMake(d.id)}` : null, brings ? `brings ${amount(brings)} a year` : null].filter(Boolean).join(' · '))),
            last ? h('span', { class: 'driver' }, logo(seasonTeam(ui.saved, last), 24), h('span', { class: 'name' }, seasonTeam(ui.saved, last).name)) : '–',
            d.age!, Math.round(overall(d)), d.ratings.pace, amount(run.usual.get(d.id)!), h('span', { class: `chip ${cls}` }, text),
            button(drafts.offers.has(d.id) ? 'Offer ready' : 'Offer', () => {
              drafts.offers.set(d.id, { ...FIRST_OFFER });
              ui.render();
              scrollTo(0, 0);
            }, 'small', { disabled: full || drafts.offers.has(d.id), 'aria-label': `Make ${d.name} an offer` })],
        };
      })),
    all.length > listed ? h('p', { class: 'note' }, button('Show more', () => {
      listed += 50;
      ui.render();
    }, 'small')) : null);
}

// --- The end -------------------------------------------------------------------------------------

function done(ui: SeasonUi, run: OffSeasonRun): HTMLElement {
  const { drivers, market, accounts, transfers } = settled(run);
  const mine = drivers.filter((d) => d.team === run.team).sort((a, b) => a.seat - b.seat);
  const before = new Map(everyone(ui.saved).map((d) => [d.id, d.team]));
  const names = new Map([...run.drivers.values()].map((d) => [d.id, d]));
  return h('div', {},
    h('div', { class: 'home-columns' },
      h('section', { class: 'panel' }, h('header', { class: 'panel-head' }, h('div', {}, h('h2', {}, 'Your drivers'))),
        h('ul', { class: 'winter' }, mine.map((d) => h('li', {}, h('b', {}, d.name, before.get(d.id) === run.team ? null : h('span', { class: 'chip on' }, 'New')), contractLine(ui.saved, market.contracts[d.id]))))),
      h('section', { class: 'panel money' }, h('header', { class: 'panel-head' }, h('div', {}, h('h2', {}, 'Your money'), h('p', {}, 'Cars and drivers for next season are paid for.'))), accountsList(accounts[run.team!]))),
    transfersTable(ui.saved, transfers, names, regionOfTeam(run.team!).id, run.team));
}

// --- Transfers -------------------------------------------------------------------------------------

/** The best drivers first. */
const sorted = (transfers: Transfer[], drivers: Map<string, Driver>): Transfer[] =>
  [...transfers].sort((a, b) => overall(drivers.get(b.driver)!) - overall(drivers.get(a.driver)!) || (a.driver < b.driver ? -1 : 1));

const inRegion = (t: Transfer, region: string): boolean => [t.from, t.to].some((id) => id !== null && regionOfTeam(id).id === region);

const swapsIn = (s: SeasonRecord, region: string): Swap[] => (s.swaps ?? []).filter((x) => regionOfTeam(x.team).id === region);

function swapLine(s: SeasonRecord, { team, from, to }: Swap): HTMLElement {
  return h('li', { class: team === s.teamId ? 'mine' : '' }, logo(seasonTeam(s, team), 32), h('span', {}, h('b', {}, seasonTeam(s, team).name), ` swap ${from} for ${to}`));
}

function transfersTable(s: SeasonRecord, transfers: Transfer[], drivers: Map<string, Driver>, region: string, team: string | null): HTMLElement {
  const side = (id: string | null) => (id === null ? h('span', { class: 'muted' }, 'Free agent') : h('span', { class: 'driver' }, logo(seasonTeam(s, id), 24), h('span', { class: 'name' }, seasonTeam(s, id).name, regionOfTeam(id).id === region ? null : h('small', {}, ` ${regionOfTeam(id).name}`))));
  const here = sorted(transfers.filter((t) => inRegion(t, region)), drivers);
  return h('section', { class: 'panel scroll' },
    h('header', { class: 'panel-head' }, h('div', {}, h('h2', {}, `Transfers in ${regionById(region).name}`), h('p', {}, `${here.length} drivers changed team, came in or lost their seat. The best first.`))),
    table([{ label: 'Driver' }, { label: 'Age', cls: 'num' }, { label: 'Rating', cls: 'num' }, { label: 'From' }, { label: 'To' }], here.map((t) => {
      const d = drivers.get(t.driver)!;
      return { mine: team !== null && (t.from === team || t.to === team), cells: [h('span', { class: 'two-lines' }, h('b', {}, d.name), h('small', {}, d.nationality)), d.age ?? '–', Math.round(overall(d)), side(t.from), side(t.to)] };
    })));
}

const driversNow = (s: SeasonRecord): Map<string, Driver> => new Map([...everyone(s), ...freeAgentsOf(s)].map((d) => [d.id, d]));

/** #transfers, or #transfers/europe. */
export function transfersScreen(ui: SeasonUi, region = ui.saved.region!): HTMLElement {
  const { saved: s } = ui;
  return h('main', {},
    h('div', { class: 'bar' }, h('div', {}, h('p', { class: 'kicker' }, `Before season ${yearOf(s)}`), title('Transfers'))),
    h('nav', { class: 'tabs', 'aria-label': 'Region' }, REGIONS.map((r) => h('a', { class: 'btn tab', href: `#transfers/${r.id}`, 'aria-current': r.id === region ? 'page' : undefined }, r.name))),
    swapsIn(s, region).length ? h('section', { class: 'panel' }, h('header', { class: 'panel-head' }, h('h2', {}, 'New cars')), h('ul', { class: 'stories' }, swapsIn(s, region).map((x) => swapLine(s, x)))) : null,
    transfersTable(s, s.transfers!, driversNow(s), region, s.teamId));
}

/** The biggest names that moved in the player's region, until the first round is over. */
export function transfersPanel({ saved: s, season }: SeasonUi): HTMLElement | null {
  if (!s.transfers?.length || season !== s || s.events.length > 1) return null;
  const drivers = driversNow(s);
  const all = s.transfers.filter((t) => inRegion(t, s.region!));
  const own = all.filter((t) => s.teamId !== null && (t.from === s.teamId || t.to === s.teamId));
  const top = [...sorted(own, drivers), ...sorted(all.filter((t) => t.from && t.to && !own.includes(t)), drivers)].slice(0, Math.max(6, own.length));
  const swaps = swapsIn(s, s.region!);
  const line = ({ driver, from, to }: Transfer) => {
    const name = h('b', {}, drivers.get(driver)!.name);
    const at = (id: string) => seasonTeam(s, id).name;
    if (!to) return [name, ` leaves ${at(from!)} without a new team`];
    return from ? [name, ` moves from ${at(from)} to ${at(to)}`] : [name, ` joins ${at(to)} from the free agents`];
  };
  return h('section', { class: 'panel' },
    h('header', { class: 'panel-head' }, h('div', {}, h('h2', {}, 'Transfer news'), h('p', {}, `${all.length} moves in ${regionById(s.region!).name} this winter${swaps.length ? `, and ${swaps.length} team${swaps.length === 1 ? '' : 's'} with new cars` : ''}.`)), h('a', { class: 'btn small', href: '#transfers' }, 'All transfers')),
    h('ul', { class: 'stories' }, swaps.map((x) => swapLine(s, x)), top.map((t) => h('li', { class: own.includes(t) ? 'mine' : '' }, logo(seasonTeam(s, t.to ?? t.from!), 32), h('span', {}, ...line(t))))));
}
