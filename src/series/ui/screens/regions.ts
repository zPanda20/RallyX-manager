/** Switching between this season and the other regions' seasons, on the screens that show both. */
import { regionById } from '../../regions';
import type { SeasonRecord } from '../../season';
import { h } from '../dom';
import type { SeasonUi } from './ui';

/** Another region's season, or this one. */
export const seasonOf = ({ season }: SeasonUi, region?: string): SeasonRecord => season.others?.find((o) => o.region === region) ?? season;

export function regionTabs({ season }: SeasonUi, route: string, shown: SeasonRecord): HTMLElement | null {
  if (!season.others) return null;
  return h('nav', { class: 'tabs', 'aria-label': 'Region' }, [season, ...season.others].map((s) =>
    h('a', { class: 'btn tab', href: s === season ? `#${route}` : `#${route}/${s.region}`, 'aria-current': s === shown ? 'true' : undefined }, regionById(s.region!).name)));
}
