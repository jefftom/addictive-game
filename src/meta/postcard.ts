import { ENEMIES } from '../game/content/enemies';
import type { ShipId } from '../game/types';
import { POSTCARDS, POSTCARDS_ANY, POSTCARDS_BOSS, POSTCARDS_CAPTAIN, type PostcardLine } from '../story/postcards';
import { BOSS_IDS } from '../story/script';
import type { Moment } from './moments';

/** Which moments make the better picture. How it ended is there too, but nobody has to lead with that. */
const KINDS: readonly Moment['kind'][] = ['won', 'captain', 'tag', 'loop', 'burst', 'throw', 'flash', 'comet', 'fusion', 'evolve', 'catch', 'escape', 'back', 'shaves', 'end'];

/** The moments of a reel by the order in which they are offered; the later of two alike goes first. */
export function pictureOrder(moments: readonly Moment[]): number[] {
  return moments.map((_, i) => i).sort((a, b) => KINDS.indexOf(moments[a]!.kind) - KINDS.indexOf(moments[b]!.kind) || b - a);
}

/** Everything somebody might write under a picture of `m`: first those who were in it, then the rest of the fleet. */
export function postcardLines(m: Moment, ship: ShipId): PostcardLine[] {
  const loser = m.who === undefined ? undefined : BOSS_IDS.find((id) => ENEMIES[id].name === m.who);
  const own = POSTCARDS[m.kind];
  // Where a card starts is fixed for the picture, and different from one run to the next.
  const from = (n: number): number => m.at % n;
  const turn = <T>(list: readonly T[]): T[] => [...list.slice(from(list.length)), ...list.slice(0, from(list.length))];
  return [...(loser ? [POSTCARDS_BOSS[loser]] : []), ...turn(own), POSTCARDS_CAPTAIN[ship], ...turn(POSTCARDS_ANY)];
}
