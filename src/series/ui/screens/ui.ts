/** What every screen of a season gets to work with. seasonPage.ts makes it. */
import type { RaceCalls } from '../../../sim/types';
import type { RacePlan } from '../../format';
import type { MarketDecision } from 'race-manager-3d-engine/market';
import type { OffSeasonRun } from '../../offSeason';
import type { SeasonRecord, SeasonState } from '../../season';

export interface SeasonUi {
  slot: number;
  /** What the slot holds: `season` itself, or the regional season its World Championship belongs to. */
  saved: SeasonRecord;
  season: SeasonRecord;
  st: SeasonState;
  /** The player's drivers. */
  mine: Set<string>;
  /** The round that is open on the race weekend screen. */
  shown: number;
  /** Go to a screen, e.g. "standings" or "team/red-bull". */
  go(route: string): void;
  render(): void;
  showEvent(index: number): void;
  isMine(race: RacePlan): boolean;
  /** Watch or skip a race. One with the player's cars asks for their calls first. */
  start(race: RacePlan, how: 'watch' | 'skip'): void;
  openCalls(race: RacePlan): void;
  /** The calls being set, by driver id. */
  calls: Record<string, RaceCalls>;
  /** Skip races of the open round until one matches, or it is over. */
  skipUntil(stop: (race: RacePlan) => boolean): void;
  skipSeason(): void;
  addCar(driverId: string): void;
  /** Put a one-off livery on one of the player's cars for this round, or null for the usual one. The screen updates itself. */
  setLivery(driverId: string, livery: string | null): void;
  /** Replace a driver of the player's, or pick a stand-in. Null takes it back. */
  decideSeat(seat: string, decision: MarketDecision | null): void;
  beginWorld(sim: boolean): void;
  /** Start the off-season with the same team. */
  beginOffSeason(): void;
  /** The off-season as far as the player has got. Only while there is one. */
  offSeason(): OffSeasonRun;
  /** Answer the question the off-season asks. */
  decide(decisions: MarketDecision[]): void;
  /** Start the next season. What is still open in the off-season is decided for the player. */
  beginNext(): void;
}
