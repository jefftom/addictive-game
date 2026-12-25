import type { Rng } from '../core/rng';
import { MAX_PLAYERS } from '../game/content/coop';
import { CREW_LEVELS, PARTY, PARTY_IDS } from '../game/content/party';
import { SHIPS } from '../game/content/ships';
import type { PartyId, ShipId } from '../game/types';
import { STORY } from '../story/script';
import { checkAchievements, type AchievementDef } from './achievements';
import { cleanName } from './captains';
import type { SaveData } from './save';

export interface PartyState {
  /** How awake the crew is (CREW_LEVELS). */
  level: number;
  /** Games switched off. */
  off: PartyId[];
  /** Nights played, and those with the crew at the table that somebody else won. */
  nights: number;
  wins: number;
  /** Rounds won against the crew, by game. */
  rounds: Partial<Record<PartyId, number>>;
  /** Who was at the table when a device last went round it. */
  crowd: string[];
}

/** Who sits where: a person, or the captain whose ship is standing about anyway. */
export interface Seat {
  ship: ShipId;
  /** The captain's id in the story, for a crew seat. */
  crew: string | null;
  name: string;
}

/** Party stars and rounds, from the first countdown to the cup. */
export class PartyMatch {
  readonly stars: number[];
  round = 0;
  /** Next up. */
  game: PartyId;
  /** Who won the last round. */
  last: number[] = [];
  champions: number[] = [];
  private bag: PartyId[] = [];

  constructor(
    readonly seats: readonly Seat[],
    readonly games: readonly PartyId[],
    private readonly rng: Rng,
  ) {
    this.stars = seats.map(() => 0);
    this.game = this.draw(null);
  }

  /** Every game once before any comes round again, and never the same one twice running. */
  private draw(was: PartyId | null): PartyId {
    if (this.bag.length === 0) {
      this.bag = this.rng.shuffle([...this.games]);
      if (this.bag.length > 1 && this.bag[0] === was) this.bag.push(this.bag.shift()!);
    }
    return this.bag.shift()!;
  }

  award(winners: readonly number[]): void {
    if (this.over) return;
    this.round++;
    this.last = [...winners];
    for (const pid of winners) this.stars[pid]!++;
    this.champions = this.stars.flatMap((n, pid) => (n >= PARTY.stars ? [pid] : []));
    if (!this.over) this.game = this.draw(this.game);
  }

  get over(): boolean {
    return this.champions.length > 0;
  }

  /** Captains one star short of the cup. */
  get close(): number[] {
    return this.stars.flatMap((n, pid) => (n === PARTY.stars - 1 ? [pid] : []));
  }
}

/** How keen each captain is to dash at things. */
const NERVE: Record<string, number> = { starling: 0.6, ironwake: 0.35, hotwire: 0.95, rampart: 0.7, nocturne: 0.25, wallop: 0.45 };
export const nerveOf = (crew: string | null): number => NERVE[crew ?? ''] ?? 0.5;

const surname = (id: string): string => STORY.characters.find((c) => c.id === id)!.name.split(' ').pop()!;

/** Fills the table with captains whose ships nobody at it is flying. */
export function seatCrew(people: readonly { ship: ShipId; name: string }[], seats: number, rng: Rng): Seat[] {
  const table: Seat[] = people.map((p) => ({ ...p, crew: null }));
  const free = (Object.keys(STORY.pilots) as ShipId[]).filter((ship) => !SHIPS[ship].secret && !people.some((p) => p.ship === ship));
  for (const ship of rng.shuffle(free)) {
    if (table.length >= Math.min(seats, MAX_PLAYERS)) break;
    table.push({ ship, crew: STORY.pilots[ship], name: surname(STORY.pilots[ship]) });
  }
  return table;
}

export const gamesOn = (s: PartyState): PartyId[] => PARTY_IDS.filter((id) => !s.off.includes(id));

/** Switches a game off or on. There is always one left to play. */
export function toggleGame(s: PartyState, id: PartyId): boolean {
  const off = s.off.includes(id);
  if (!off && gamesOn(s).length === 1) return false;
  s.off = off ? s.off.filter((x) => x !== id) : [...s.off, id];
  return true;
}

export const roundsWon = (s: PartyState): number => PARTY_IDS.filter((id) => (s.rounds[id] ?? 0) > 0).length;

const withCrew = (m: PartyMatch): boolean => m.seats.some((s) => s.crew);
const anybody = (m: PartyMatch, pids: readonly number[]): boolean => pids.some((pid) => !m.seats[pid]!.crew);

/** A round against the crew counts for whoever sits on this side of the screen. */
export function bookRound(save: SaveData, game: PartyId, m: PartyMatch): AchievementDef[] {
  if (!withCrew(m) || !anybody(m, m.last)) return [];
  save.party.rounds[game] = (save.party.rounds[game] ?? 0) + 1;
  return checkAchievements(save, null);
}

export function bookNight(save: SaveData, m: PartyMatch): AchievementDef[] {
  save.party.nights++;
  if (withCrew(m) && anybody(m, m.champions)) save.party.wins++;
  return checkAchievements(save, null);
}

export const defaultParty = (): PartyState => ({ level: 1, off: [], nights: 0, wins: 0, rounds: {}, crowd: [] });

export function normalizeParty(raw: unknown): PartyState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  const rounds = (r['rounds'] && typeof r['rounds'] === 'object' ? r['rounds'] : {}) as Record<string, unknown>;
  const off = Array.isArray(r['off']) ? PARTY_IDS.filter((id) => (r['off'] as unknown[]).includes(id)) : [];
  return {
    level: typeof r['level'] === 'number' && CREW_LEVELS[r['level']] ? r['level'] : 1,
    off: off.length < PARTY_IDS.length ? off : [],
    nights: n(r['nights']),
    wins: n(r['wins']),
    rounds: Object.fromEntries(PARTY_IDS.flatMap((id) => (n(rounds[id]) ? [[id, n(rounds[id])]] : []))),
    crowd: Array.isArray(r['crowd']) ? (r['crowd'] as unknown[]).map(cleanName).filter(Boolean).slice(0, 8) : [],
  };
}
