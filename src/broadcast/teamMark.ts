/** How the graphics show a team: its colours and logo, or just its colours when it has no logo file. */
import type { TeamDef } from '../sim/types';
import { esc, teamStripe } from './dom';

/** `liveries/logos/<teamId>-on-dark.svg` and `-on-light.svg`. A team without them is fine. */
const logos = import.meta.glob('../../liveries/logos/*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const logoUrl = (teamId: string, on: 'dark' | 'light') => logos[`../../liveries/logos/${teamId}-on-${on}.svg`];

const NO_TEAM: [string, string] = ['#888', '#444'];

export const teamColours = (team: TeamDef | undefined) => team?.colours ?? NO_TEAM;

/** The logo as an element, or nothing. broadcast.css picks the version for the panel it sits on. */
export function teamLogo(team: TeamDef | undefined): string {
  const dark = team && logoUrl(team.id, 'dark');
  if (!dark) return '';
  return `<i class="logo" style="${esc(`--on-dark:url("${dark}");--on-light:url("${logoUrl(team.id, 'light') ?? dark}")`)}"></i>`;
}

/** Colour bar and logo for a row in a list. Without a logo, a wider block of the team colours. */
export function teamMark(team: TeamDef | undefined): string {
  const [a, b] = teamColours(team);
  const logo = teamLogo(team);
  if (!logo) return `<span class="mark"><i class="stripe" style="background:${teamStripe([a, b])}"></i></span>`;
  return `<span class="mark"><i class="bar" style="background:linear-gradient(${esc(a)} 0 62%, ${esc(b)} 62%)"></i>${logo}</span>`;
}
