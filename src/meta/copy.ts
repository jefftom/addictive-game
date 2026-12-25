import type { Pinned } from './fridge';
import { rankXpNeeded } from './rank';
import { SAVE_VERSION, defaultSave, migrate, type SaveData } from './save';

/**
 * A captain in a file: everything they have ever earned, to keep somewhere safe or to take to another device.
 * The game sends it nowhere.
 */
export interface Captain {
  save: SaveData;
  /** The postcards on the fridge, which are kept next to the save. */
  cards: Pinned[];
}

/** Characters. A fridge full of pictures is by far the most of it. */
const HEAVIEST = 6_000_000;

function checksum(text: string): number {
  let sum = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) sum = Math.imul(sum ^ text.charCodeAt(i), 0x01000193);
  return sum >>> 0;
}

export function packCaptain({ save, cards }: Captain): string {
  // Whoever shares the device with them stays there.
  const captain = JSON.stringify({ save: { ...save, crew: [], captain: { ...save.captain, saw: {} } }, cards });
  return JSON.stringify({ game: 'shardstorm', sum: checksum(captain), captain });
}

/** Files come from anywhere: no text in one gets to be markup. */
function plain(v: unknown): unknown {
  if (typeof v === 'string') return v.replace(/[<>&"`]/g, '');
  if (Array.isArray(v)) return v.map(plain);
  if (!v || typeof v !== 'object') return v;
  return Object.fromEntries(Object.entries(v).filter(([k]) => k !== '__proto__').map(([k, x]) => [plain(k), plain(x)]));
}

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

const numbers = (v: object | null): Record<string, number> => Object.fromEntries(Object.entries(v ?? {}).filter((e): e is [string, number] => isNumber(e[1])));

const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v);

/** Numbers that are not numbers would stop the game on every start: what a new captain has goes in their place. */
function sound(save: SaveData): SaveData {
  const fresh = defaultSave();
  const mend = (into: object, from: object): void => {
    for (const [k, v] of Object.entries(from)) {
      const had = (into as Record<string, unknown>)[k];
      if (v !== null && typeof v !== 'object' && (typeof had !== typeof v || (typeof had === 'number' && !Number.isFinite(had)))) (into as Record<string, unknown>)[k] = v;
    }
  };
  mend(save, fresh);
  mend(save.stats, fresh.stats);
  mend(save.daily, fresh.daily);
  mend(save.settings, fresh.settings);
  save.workshop = numbers(save.workshop);
  save.achievements = numbers(save.achievements);
  save.missionTiers = numbers(save.missionTiers);
  save.daily.best = numbers(save.daily.best);
  if (!isDay(save.daily.last)) save.daily.last = null;
  // Nobody is owed more than the next rank.
  save.rank = Math.min(999, Math.floor(save.rank));
  save.rankXp = Math.max(0, Math.min(rankXpNeeded(save.rank), save.rankXp));
  save.history = save.history.filter((r) => isNumber(r?.score) && isNumber(r.time) && isDay(r.date));
  save.missions = save.missions.filter((m) => typeof m?.def === 'string' && isNumber(m.tier) && isNumber(m.target) && isNumber(m.progress));
  return save;
}

/** 'newer': one from a later version of the game. 'none': not a captain at all, or one that was damaged on the way. */
export function unpackCaptain(text: string): Captain | 'newer' | 'none' {
  if (text.length > HEAVIEST) return 'none';
  try {
    const { game, sum, captain } = JSON.parse(text.trim()) as { game?: unknown; sum?: unknown; captain?: unknown };
    if (game !== 'shardstorm' || typeof captain !== 'string' || sum !== checksum(captain)) return 'none';
    const { save, cards } = JSON.parse(captain) as { save: SaveData; cards: Pinned[] };
    if (!save || typeof save !== 'object') return 'none';
    if (save.version > SAVE_VERSION) return 'newer';
    return { save: sound(migrate(plain(save))), cards: Array.isArray(cards) ? cards : [] };
  } catch {
    return 'none';
  }
}
