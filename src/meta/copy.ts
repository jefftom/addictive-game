import { platform } from '../platform/platform';
import type { SaveStorage } from '../platform/storage';
import type { Pinned } from './fridge';
import { SAVE_VERSION, defaultSave, migrate, type SaveData } from './save';

/**
 * A captain in a file: everything they have ever earned, to keep somewhere safe or to take to another device.
 * The game sends it nowhere. Whoever brings one in gets the captain who was there before back on request.
 */
export interface Captain {
  save: SaveData;
  /** The postcards on the fridge, which are kept next to the save. */
  cards: Pinned[];
}

/** The captain who made way for the one that was brought in. */
const BEFORE_KEY = 'shardstorm.before';
/** Characters. A fridge full of pictures is by far the most of it. */
const HEAVIEST = 6_000_000;

const store = (): SaveStorage => platform().storage;

function checksum(text: string): number {
  let sum = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) sum = Math.imul(sum ^ text.charCodeAt(i), 0x01000193);
  return sum >>> 0;
}

export function packCaptain({ save, cards }: Captain): string {
  const captain = JSON.stringify({ save, cards });
  return JSON.stringify({ game: 'shardstorm', sum: checksum(captain), captain });
}

/** Files come from anywhere: no text in one gets to be markup. */
function plain(v: unknown): unknown {
  if (typeof v === 'string') return v.replace(/[<>&"`]/g, '');
  if (Array.isArray(v)) return v.map(plain);
  if (!v || typeof v !== 'object') return v;
  return Object.fromEntries(Object.entries(v).filter(([k]) => k !== '__proto__').map(([k, x]) => [plain(k), plain(x)]));
}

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
  save.history = save.history.filter((r) => Number.isFinite(r?.score) && Number.isFinite(r.time));
  save.missions = save.missions.filter((m) => typeof m?.def === 'string');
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

/** False when there is no room for them on this device, not even without their postcards. Then nothing has changed. */
export function setAside(captain: Captain, at: SaveStorage = store()): boolean {
  const last = at.getItem(BEFORE_KEY);
  for (const cards of [captain.cards, []]) {
    at.setItem(BEFORE_KEY, packCaptain({ ...captain, cards }));
    if (at.kept?.(BEFORE_KEY) ?? true) return true;
  }
  if (last === null) at.removeItem(BEFORE_KEY);
  else at.setItem(BEFORE_KEY, last);
  return false;
}

export function whoWasBefore(at: SaveStorage = store()): Captain | null {
  const before = unpackCaptain(at.getItem(BEFORE_KEY) ?? '');
  return typeof before === 'string' ? null : before;
}

export const forgetBefore = (at: SaveStorage = store()): void => at.removeItem(BEFORE_KEY);
