import { WEAPONS, WEAPON_IDS } from './content/weapons';
import { MAX_PLAYERS, toAssist } from './content/coop';
import { MODULE_BAYS } from './content/modules';
import { RULE_IDS, SHAPES } from './content/rules';
import { MAX_STORM, STORM } from './content/storm';
import { TRIALS } from './content/trials';
import { GATEKEEPERS } from './content/enemies';
import type { Assist, EnemyKind, MateConfig, ModuleId, PartyId, PlayerConfig, RuleId, RunConfig, ShipId, TrialId, UltId, WeaponId } from './types';

export interface RunConfigInput {
  seed: number;
  ship?: ShipId;
  /** Solo: a borrowed ultimate. */
  ult?: UltId;
  /** Solo: the helping hand; the Daily Run ignores it. */
  assist?: Assist;
  workshop?: Record<string, number>;
  /** Fitted modules; the Daily Run ignores them. */
  modules?: readonly ModuleId[];
  /** Wingmate aboard, and one to be found; the Daily Run has neither. */
  mate?: MateConfig | null;
  rescue?: MateConfig | null;
  /** The captain who has the ship's bell. Only the ordinary storm and the Coffee Break know about it. */
  bell?: EnemyKind | null;
  rank?: number;
  daily?: RuleId | null;
  /** House rules; the Daily Run has its own. */
  house?: readonly RuleId[];
  hardMode?: boolean;
  /** Storm Level; the Daily Run and house rules ignore it. */
  storm?: number;
  /** Packed lunches at launch. Captains' Row starts without. */
  lunch?: boolean;
  /** Co-op roster (1..4 pilots). Absent = solo with `ship`. */
  players?: PlayerConfig[];
}

/** From this rank any gate can be held by its understudy. */
export const UNDERSTUDY_RANK = 4;

export function weaponPoolForRank(rank: number): WeaponId[] {
  return WEAPON_IDS.filter((id) => WEAPONS[id].unlockRank <= rank);
}

export function makeRunConfig(input: RunConfigInput): RunConfig {
  const rank = input.rank ?? 1;
  const pilots: PlayerConfig[] = input.players?.length ? input.players.slice(0, MAX_PLAYERS) : [{ ship: input.ship ?? 'spark', ult: input.ult, assist: input.assist }];
  // The Daily Run is solo-only.
  const daily = pilots.length > 1 ? null : (input.daily ?? null);
  const players: PlayerConfig[] = pilots.map((p) => ({ ship: p.ship, ...(p.ult ? { ult: p.ult } : {}), ...(!daily && toAssist(p.assist) ? { assist: p.assist } : {}) }));
  const shape = SHAPES.find((id) => input.house?.includes(id));
  const rules = daily ? [daily] : RULE_IDS.filter((id) => input.house?.includes(id) && (!SHAPES.includes(id) || id === shape));
  const storm = rules.length > 0 ? 0 : Math.max(0, Math.min(MAX_STORM, Math.floor(input.storm ?? 0)));
  return {
    seed: input.seed >>> 0,
    ship: players[0]!.ship,
    players,
    workshop: input.workshop ?? {},
    modules: daily ? [] : (input.modules ?? []).slice(0, MODULE_BAYS),
    rank,
    daily,
    rules,
    weaponPool: weaponPoolForRank(rank),
    relicsEnabled: rank >= 3,
    hardMode: (input.hardMode ?? false) || storm >= STORM.nightmare,
    storm,
    understudies: rank >= UNDERSTUDY_RANK,
    bell: input.bell && GATEKEEPERS.includes(input.bell) && rules.every((id) => id === 'coffee') && !daily ? input.bell : null,
    mate: daily ? null : (input.mate ?? null),
    rescue: rules.length > 0 ? null : (input.rescue ?? null),
    routes: !daily && shape !== 'row',
    lunch: !!input.lunch && shape !== 'row',
    trial: null,
    party: null,
  };
}

/** One round of a party game: everybody flies the same, whatever ship they are in and whatever the save has. */
export function makePartyConfig(game: PartyId, seed: number, players: readonly PlayerConfig[], across = false): RunConfig {
  return { ...makeRunConfig({ seed, players: [...players] }), party: game, across, routes: false };
}

/** A trial brings its own ship and seed, and nothing from the save. */
export function makeTrialConfig(id: TrialId): RunConfig {
  return { ...makeRunConfig({ seed: TRIALS[id].seed, ship: TRIALS[id].ship }), trial: id, routes: false };
}

/** Pass It On: the same trial in a storm of its own, and a short one. */
export function makeTurnConfig(id: TrialId, seed: number, seconds: number): RunConfig {
  return { ...makeTrialConfig(id), seed, turn: seconds };
}
