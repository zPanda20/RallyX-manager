/** How the graphics show a team: its logo, or its short name when it has no logo file. */
import type { TeamDef } from '../sim/types';
import { esc } from './dom';

/** `liveries/logos/<teamId>-on-dark.svg` and `-on-light.svg`. A team without them is fine. */
const logos = import.meta.glob('../../liveries/logos/*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const logoUrl = (teamId: string, on: 'dark' | 'light') => logos[`../../liveries/logos/${teamId}-on-${on}.svg`];

/** The logo as an element, or nothing. broadcast.css picks the version for the panel it sits on. */
export function teamLogo(team: TeamDef | undefined): string {
  const dark = team && logoUrl(team.id, 'dark');
  if (!dark) return '';
  return `<i class="logo" style="${esc(`--on-dark:url("${dark}");--on-light:url("${logoUrl(team.id, 'light') ?? dark}")`)}"></i>`;
}

/** The team in a row of a list. */
export const teamMark = (team: TeamDef | undefined): string => `<span class="mark">${teamLogo(team) || `<b>${esc(team?.short ?? '')}</b>`}</span>`;
