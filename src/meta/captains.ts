import { formatNumber } from '../core/math';
import type { Rng } from '../core/rng';
import { PLAYER_COLORS } from '../game/content/coop';
import { RIVALS, type Rival } from './board';
import type { SaveData, Settings } from './save';

/**
 * Captains who share a device. Each has everything of their own (rank, ships, settings, postcards), and the others'
 * best scores stand on the Fleet Board between the crew's: real people, but only the ones who sit in this very chair.
 * Among captains only solo runs count. A squad's score belongs to everybody who flew it.
 */

/** As many as can fly together. */
export const CHAIRS = 4;
export const NAME_MAX = 12;

export interface CaptainState {
  /** Tells a newer copy of somebody from somebody else. */
  id: string;
  name: string;
  /** Their chair (./seat), which is also their colour and mark. */
  seat: number;
  /** The others' best scores, by id, when this captain last got up. */
  saw: Record<string, number>;
}

/** How loud and how bright it is belongs to the device. What somebody wears, and which hand they fly with, comes along. */
export const settleIn = (own: Settings, here: Settings): Settings => ({ ...here, trail: own.trail, crown: own.crown, assist: own.assist, lefty: own.lefty, marks: own.marks, keys: own.keys });

/** For whoever cannot think of a name, or has no keyboard to type one. */
export const CALL_SIGNS = [
  'Comet', 'Pickle', 'Turbo', 'Waffle', 'Nova', 'Moose', 'Rocket', 'Noodle', 'Pixel', 'Bandit', 'Marble', 'Thunder',
  'Pepper', 'Ziggy', 'Button', 'Cosmo', 'Dizzy', 'Echo', 'Mango', 'Sprocket', 'Tango', 'Wombat', 'Domino', 'Jelly',
] as const;

export const cleanName = (raw: unknown): string =>
  typeof raw === 'string' ? [...raw.replace(/[<>&"`\\\p{C}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('').trim() : '';

export const nameOf = (save: SaveData): string => save.captain.name || 'Captain';

export const newId = (rng: Rng): string => Array.from({ length: 10 }, () => rng.int(0, 35).toString(36)).join('');

export function freeName(save: SaveData, rng: Rng, not = ''): string {
  const taken = everyone(save).map((c) => c.captain.name);
  return rng.pick(CALL_SIGNS.filter((n) => n !== not && !taken.includes(n)));
}

export function normalizeCaptain(raw: unknown): CaptainState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof CaptainState, unknown>>;
  const saw: Record<string, number> = {};
  if (r.saw && typeof r.saw === 'object') for (const [k, v] of Object.entries(r.saw).slice(0, 8)) if (typeof v === 'number' && Number.isFinite(v)) saw[k] = v;
  return {
    id: typeof r.id === 'string' && /^\w{1,16}$/.test(r.id) ? r.id : '',
    name: cleanName(r.name),
    seat: [0, 1, 2, 3].includes(r.seat as number) ? (r.seat as number) : 0,
    saw,
  };
}

/** The other captains, each in a chair of their own. */
export function normalizeCrew(raw: unknown, seat: number, read: (one: unknown) => SaveData): SaveData[] {
  const taken = new Set([seat]);
  return (Array.isArray(raw) ? raw : []).filter((c) => c && typeof c === 'object').slice(0, CHAIRS - 1).map((one: object) => {
    const c = read({ ...one, crew: [] });
    while (taken.has(c.captain.seat)) c.captain.seat = (c.captain.seat + 1) % CHAIRS;
    taken.add(c.captain.seat);
    return c;
  });
}

/** By chair, whoever is flying included. */
export const everyone = (save: SaveData): SaveData[] => [save, ...save.crew].sort((a, b) => a.captain.seat - b.captain.seat);

/** The lowest chair nobody sits in; null when all are taken. */
export const freeSeat = (save: SaveData): number | null => [0, 1, 2, 3].find((n) => !everyone(save).some((c) => c.captain.seat === n)) ?? null;

/** `who` flies from here on, and whoever was flying joins the others. */
export function swapChairs(save: SaveData, who: SaveData): SaveData {
  const rest = save.crew.filter((c) => c !== who);
  save.captain.saw = Object.fromEntries([...rest, who].map((c) => [c.captain.id, c.stats.bestScore]));
  who.crew = [save, ...rest];
  save.crew = [];
  return who;
}

// ───────────────────────────── rivals ─────────────────────────────

/** Somebody on this device, where the crew's scores are. */
export interface Mate extends Rival {
  name: string;
  captain: SaveData;
}

export const isMate = (r: Rival): r is Mate => 'captain' in r;

/** The other captains who have a score to beat, lowest first. `day`: what they scored in that day's Daily. */
export function mates(save: SaveData, day: string | null = null): Mate[] {
  return save.crew
    .map((c): Mate => ({
      id: `seat-${c.captain.seat}`, short: nameOf(c).toUpperCase(), name: nameOf(c), captain: c, color: PLAYER_COLORS[c.captain.seat]!,
      score: (day ? c.daily.best[day] : c.stats.bestScore) ?? 0, boast: '', passed: '',
    }))
    .filter((m) => m.score > 0)
    .sort((a, b) => a.score - b.score);
}

/** Everybody there is to overtake in a run. */
export const ladder = (save: SaveData, day: string | null = null): Rival[] => [...RIVALS, ...mates(save, day)].sort((a, b) => a.score - b.score);

/** How far a run was from another captain's best, when it was not much and you have never beaten it. `day`: in that day's Daily. */
export function mateClose(save: SaveData, score: number, day: string | null = null): string | null {
  const m = mates(save, day).find((r) => r.score >= score);
  if (!m || (day ? save.daily.best[day] ?? 0 : save.stats.bestScore) > m.score || score < m.score * 0.85) return null;
  const n = m.score - Math.floor(score) + 1;
  return `${formatNumber(n)} ${n === 1 ? 'point' : 'points'} short of beating ${m.name}.`;
}

/** Who went past this captain's best while they were away. */
export const overtakenBy = (save: SaveData): Mate[] =>
  save.stats.bestScore > 0 ? mates(save).filter((m) => m.score > save.stats.bestScore && (save.captain.saw[m.captain.captain.id] ?? 0) <= save.stats.bestScore) : [];

/** What a solo run is measured by among the captains: the best score before it, and the day if that is a day's Daily. */
export interface Among {
  was: number;
  day: string | null;
}

/** The others a solo run was the first to pass, lowest first. */
export const freshlyPassed = (save: SaveData, score: number, { was, day }: Among): Mate[] => mates(save, day).filter((m) => m.score < score && m.score >= was);
