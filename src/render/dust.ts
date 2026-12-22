/**
 * The colour of the dust cars kick up. A track sets its own with `dust` on its
 * theme tag: { "type": "theme", "name": "luanda", "dust": "#c77a45" }.
 * Render only.
 */
import type { TrackDef } from '../track/trackTypes';

/** The usual tan, for golden and sandy dirt. */
export const TAN = '#bd9e70';

/** Themes whose dirt is clearly not tan. The dust is a paler shade of it. */
const THEME_DUST: Record<string, string> = {
  nordic: '#aba79e', // grey crushed rock
  pampa: '#9a7850', // dark brown earth
};

export function dustColour(def: TrackDef): string {
  const theme = def.scenery.find((t) => t.type === 'theme');
  if (typeof theme?.dust === 'string') return theme.dust;
  return THEME_DUST[String(theme?.name)] ?? TAN;
}
