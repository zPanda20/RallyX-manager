/** Small DOM helpers shared by the menu and management pages. */
import type { Weather } from '../../contracts/raceSpec';
import type { TeamDef } from '../../sim/types';

type Child = Node | string | number | null | undefined | false;
type Props = Record<string, unknown> & { class?: string };

/** Build an element. `on...` props are listeners; text children are always escaped. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'style') el.style.cssText = String(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

export const button = (label: string, onclick: () => void, cls = '', props: Props = {}) =>
  h('button', { type: 'button', class: `btn ${cls}`, onclick, ...props }, label);

const logos = import.meta.glob('../../../liveries/logos/*-on-dark.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export const logoUrl = (team: TeamDef): string | undefined => logos[`../../../liveries/logos/${team.id}-on-dark.svg`];

/** The team's logo, `size` px square (they look clean up to about 150). A team without one gets its short name. */
export function logo(team: TeamDef, size: number): HTMLElement {
  const url = logoUrl(team);
  // The team's name is always next to the logo, so it stays out of the way of screen readers.
  return url ? h('img', { class: 'logo', src: url, width: size, height: size, alt: '', title: team.name }) : h('span', { class: 'logo none', style: `width: ${size}px; height: ${size}px; font-size: ${size * 0.36}px`, title: team.name }, team.short);
}

const WEATHER_SVG: Record<Weather, string> = {
  dry: '<circle cx="12" cy="12" r="5"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4M4 4l3 3M17 17l3 3M20 4l-3 3M7 17l-3 3"/>',
  damp: '<path d="M6 17a4 4 0 0 1 .5-8 6 6 0 0 1 11.3 1.6A3.3 3.3 0 0 1 17.5 17z"/>',
  wet: '<path d="M6 14a4 4 0 0 1 .5-8 6 6 0 0 1 11.3 1.6A3.3 3.3 0 0 1 17.5 14z"/><path d="M8 17l-1.5 4M13 17l-1.5 4M18 17l-1.5 4"/>',
};
export const WEATHER_NAME: Record<Weather, string> = { dry: 'Dry', damp: 'Damp', wet: 'Wet' };

/** What it means for the race, in one line. */
export const WEATHER_NOTE: Record<Weather, string> = {
  dry: 'Full grip.',
  damp: 'The rain has stopped. A bit less grip, and which tyres are quicker depends on the track.',
  wet: 'Raining. Much less grip, longer braking, and more mistakes and spins. Good gravel drivers gain.',
};

export function weatherChip(w: Weather): HTMLElement {
  const el = h('span', { class: `weather ${w}` });
  el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${WEATHER_SVG[w]}</svg>`;
  el.append(WEATHER_NAME[w]);
  return el;
}

export const seconds = (v: number | null, digits = 3) => {
  if (v === null) return '–';
  const m = Math.floor(v / 60);
  return m ? `${m}:${(v - m * 60).toFixed(digits).padStart(3 + digits, '0')}` : v.toFixed(digits);
};

export function ordinal(n: number): string {
  const t = n % 100;
  return `${n}${t >= 11 && t <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
}

/** A heading in the hub's style: its two shadows flicker now and then. */
export const title = (text: string, cls = '') => h('h1', { class: `glitch ${cls}`, 'data-text': text }, text);

/** The striped sun, the grid and the scan lines behind every manager screen. */
export function backdrop(): HTMLElement {
  return h('div', { class: 'backdrop', 'aria-hidden': 'true' }, h('i', { class: 'sun' }), h('i', { class: 'floor' }), h('i', { class: 'lines' }));
}

/** The bar at the top of the pages that aren't a season. */
export const plainTopbar = (name: string) =>
  h('header', { class: 'topbar' }, h('a', { class: 'brand', href: './index.html' }, 'RallyX', h('span', {}, 'Manager')), h('div', { class: 'event-name' }, name), h('span', { class: 'spacer' }), h('a', { class: 'btn small', href: './index.html' }, 'Main menu'));
