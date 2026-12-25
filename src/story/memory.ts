/**
 * What the bridge remembers. Books how a run went into `save.story`, and picks what
 * the crew and the capital ships bring up next time (the words are in ./scenes.ts).
 *
 * App usage: `recall` before a run starts, `markTold` once a scene's last line has
 * been on screen, `rememberRun` when the run is over; then writeSave(save).
 */
import { daysBetween } from '../core/rng';
import { BOSS_SCHEDULE } from '../game/content/enemies';
import type { EnemyKind, MateId, ShipId } from '../game/types';
import type { DamageCause, World } from '../game/world';
import type { SaveData, StoryState } from '../meta/save';
import type { RunMemory, Scene } from './director';
import { storyState } from './logbook';
import { BOARDING, HAS_BELL, LOST_TO, LOST_TO_CAPTAIN, MOMENTS, ON_THE_LIST, REMATCH, RETURN_TO, SERIALS, WING, type Culprit, type MomentId } from './scenes';
import { BOSS_IDS, type BossId } from './script';

/** A run that ends sooner than this was over before it began. */
const BRIEF = 60;
/** The last minute before the light holds. */
const CLOSE = [540, 600] as const;
const AWAY_DAYS = 7;

export interface LaunchFacts {
  ship: ShipId;
  mate: MateId | null;
  storm: number;
  coop: boolean;
  daily: boolean;
  /** The captain with the ship's bell this run. */
  bell?: EnemyKind | null;
  /** Local hour and date (YYYY-MM-DD). */
  hour: number;
  today: string;
}

const isBoss = (k: string | null | undefined): k is BossId => (BOSS_IDS as readonly string[]).includes(k ?? '');

/** Turns the lethal hit into something to talk about. Cellets count as the Cell they came out of. */
function culprit(cause: DamageCause | undefined): Culprit | null {
  switch (cause?.kind) {
    case 'contact':
    case 'beam':
      return cause.enemy === 'splitling' ? 'splitter' : cause.enemy;
    case 'projectile':
      return 'bolt';
    case 'blast':
      return cause.hazard;
    default:
      return null;
  }
}

/** What the crew takes away from a run. Plain data, because a run that was left open is only booked later. */
export interface Ending {
  beaten: BossId[];
  lostTo: BossId | null;
  last: NonNullable<StoryState['last']>;
}

/** `left`: the player quit from the pause menu. */
export function endingOf(w: World, left: boolean): Ending {
  const boss = w.boss && !w.boss.dead ? w.boss.kind : null;
  return {
    beaten: w.runStats.bossesKilled.filter(isBoss),
    lostTo: w.gameOver && isBoss(boss) ? boss : null,
    last: {
      end: w.victory ? 'won' : left ? 'left' : 'lost',
      to: left || w.victory ? null : boss ?? culprit(w.defeat?.cause),
      time: Math.round(w.time),
    },
  };
}

/** Books the run that just ended. */
export function rememberRun(save: SaveData, e: Ending): void {
  const st = storyState(save);
  for (const id of e.beaten) st.duels[id] = { lost: st.duels[id]?.lost ?? 0, last: 'won' };
  if (e.lostTo) st.duels[e.lostTo] = { lost: (st.duels[e.lostTo]?.lost ?? 0) + 1, last: 'lost' };
  st.last = e.last;
}

export function markTold(save: SaveData, id: string): void {
  const st = storyState(save);
  if (!st.told.includes(id)) st.told.push(id);
}

/** Everything the story needs to know at the start of a run. */
export function recall(save: SaveData, f: LaunchFacts): RunMemory {
  const captains: RunMemory['captains'] = {};
  for (const id of BOSS_IDS) {
    const lines = rematch(save, id, f.bell === id);
    if (lines) captains[id] = lines;
  }
  return {
    // Everybody hears the grand tour once.
    fresh: save.stats.runs === 0,
    scene: launchScene(save, f),
    returns: RETURN_TO.map((pool, i) => (pool.length > 0 && passed(save, i - 1) ? pool : null)),
    captains,
  };
}

/** How often you have beaten a captain, and how often it has beaten you, this run's earlier rounds included. */
export function headToHead(save: SaveData, id: EnemyKind, w: World): [won: number, lost: number] {
  const won = isBoss(id) ? beaten(save, id) : 0, now = w.runStats.bossesKilled.filter((k) => k === id).length;
  return [won + now, storyState(save).duels[id]?.lost ?? 0];
}

const beaten = (save: SaveData, id: BossId): number => save.guide.seen[`captain:${id}`] ?? 0;

/** Whether the n-th gate has ever been opened, whoever was minding it. */
function passed(save: SaveData, n: number): boolean {
  const slot = BOSS_SCHEDULE[n];
  return !!slot && beaten(save, slot.kind as BossId) + beaten(save, slot.understudy.kind as BossId) > 0;
}

/** What a capital ship opens with when it knows you; null = its usual speech. */
function rematch(save: SaveData, id: BossId, bell: boolean): RunMemory['captains'][BossId] | null {
  const told = storyState(save).told;
  if (id === 'warden' && told.includes(`list.${SERIALS.find((s) => s.id === 'list')!.parts.length}`) && !told.includes('onthelist')) {
    return { id: 'onthelist', lines: ON_THE_LIST };
  }
  const won = beaten(save, id);
  const duel = storyState(save).duels[id] ?? (won > 0 ? { lost: 0, last: 'won' as const } : null);
  const loot = bell && HAS_BELL[id];
  // Every other time it is the bell they bring up.
  if (loot && (duel?.lost ?? 1) % 2 === 1) return { id: `bell.${id}`, lines: loot };
  if (!duel) return null;
  // They work through what they have to say, then fall back on the usual speech before starting over.
  const n = duel.last === 'lost' ? duel.lost : won;
  const pool = REMATCH[id][duel.last];
  const i = (Math.max(1, n) - 1) % (pool.length + 1);
  return pool[i] ? { id: `rematch.${id}.${duel.last}.${i + 1}`, lines: pool[i] } : null;
}

function launchScene(save: SaveData, f: LaunchFacts): Scene | null {
  // A first run has a galaxy to introduce, and the Daily has its orders.
  if (save.stats.runs === 0 || f.daily) return null;
  const told = storyState(save).told;
  const fresh = (s: Scene | null): Scene | null => (s && !told.includes(s.id) ? s : null);
  if (!f.coop) {
    for (const id of moments(save, f)) {
      const s = fresh({ id, lines: MOMENTS[id] });
      if (s) return s;
    }
    const s = fresh(f.mate && { id: `wing.${f.mate}`, lines: WING[f.mate] }) ?? lossScene(save, told);
    if (s) return s;
  }
  return nextPart(save);
}

function lossScene(save: SaveData, told: readonly string[]): Scene | null {
  const last = storyState(save).last;
  if (last?.end !== 'lost' || !last.to) return null;
  if (isBoss(last.to)) {
    const i = LOST_TO_CAPTAIN.findIndex((_, n) => !told.includes(`lost.captain.${n + 1}`));
    return i < 0 ? null : { id: `lost.captain.${i + 1}`, lines: LOST_TO_CAPTAIN[i]! };
  }
  const lines = LOST_TO[last.to as Culprit];
  const id = `lost.${last.to}`;
  return lines && !told.includes(id) ? { id, lines } : null;
}

/** The moments that fit this launch, most personal first. */
function moments(save: SaveData, f: LaunchFacts): MomentId[] {
  const { stats } = save;
  const last = storyState(save).last;
  const lastDay = save.history.at(-1)?.date;
  const boarding = BOARDING[f.ship];
  const fits: [MomentId | undefined, boolean][] = [
    [boarding, save.mastery[f.ship] === undefined],
    ['runs_100', stats.runs === 99],
    ['away', !!lastDay && daysBetween(lastDay, f.today) >= AWAY_DAYS],
    ['won_first', stats.victories === 1 && last?.end === 'won'],
    ['won_20', stats.victories >= 20],
    ['won_5', stats.victories >= 5 && stats.victories < 20],
    ['close', last?.end === 'lost' && last.time >= CLOSE[0] && last.time < CLOSE[1]],
    ['overlord', beaten(save, 'facetius') > 0],
    ['storm_10', f.storm >= 10],
    ['storm_5', f.storm >= 5 && f.storm < 10],
    ['storm_1', f.storm >= 1 && f.storm < 5],
    ['runs_50', stats.runs >= 50 && stats.runs < 100],
    ['runs_25', stats.runs >= 25 && stats.runs < 50],
    ['runs_10', stats.runs >= 10 && stats.runs < 25],
    ['combo_1000', stats.bestCombo >= 1000],
    ['combo_500', stats.bestCombo >= 500 && stats.bestCombo < 1000],
    ['won_again', stats.victories > 1 && last?.end === 'won'],
    ['brief', last?.end === 'lost' && last.time < BRIEF],
    ['left', last?.end === 'left'],
    ['night', f.hour < 5],
  ];
  return fits.filter((m): m is [MomentId, boolean] => !!m[0] && m[1]).map(([id]) => id);
}

/** The running stories take turns, so each stays a while between parts. */
function nextPart(save: SaveData): Scene | null {
  let next: Scene | null = null;
  let fewest = Infinity;
  for (const s of SERIALS) {
    const n = partsTold(save, s.id);
    if (n < s.parts.length && n < fewest) {
      fewest = n;
      next = { id: `${s.id}.${n + 1}`, lines: s.parts[n]! };
    }
  }
  return next;
}

/** Parts of a running story heard so far (they are always told in order). */
export function partsTold(save: SaveData, id: string): number {
  return storyState(save).told.filter((t) => t.startsWith(`${id}.`)).length;
}

/** A scene by its id, for the Ship's Log. Null for ids from another version. */
export function sceneLines(id: string): Scene['lines'] | null {
  if (id in MOMENTS) return MOMENTS[id as MomentId];
  if (id === 'onthelist') return ON_THE_LIST;
  const [a = '', b = '', c = '', d = ''] = id.split('.');
  if (a === 'bell') return HAS_BELL[b as BossId] ?? null;
  if (a === 'wing') return WING[b as MateId] ?? null;
  if (a === 'lost') return (b === 'captain' ? LOST_TO_CAPTAIN[Number(c) - 1] : LOST_TO[b as Culprit]) ?? null;
  if (a === 'rematch') return REMATCH[b as BossId]?.[c as 'lost' | 'won']?.[Number(d) - 1] ?? null;
  return SERIALS.find((s) => s.id === a)?.parts[Number(b) - 1] ?? null;
}

/** Ids of every scene that can be told, rematches included. */
export const SCENE_IDS: readonly string[] = [
  ...Object.keys(MOMENTS),
  ...Object.keys(WING).map((id) => `wing.${id}`),
  ...Object.keys(LOST_TO).map((id) => `lost.${id}`),
  ...LOST_TO_CAPTAIN.map((_, i) => `lost.captain.${i + 1}`),
  ...SERIALS.flatMap((s) => s.parts.map((_, i) => `${s.id}.${i + 1}`)),
  'onthelist',
  ...Object.keys(HAS_BELL).map((id) => `bell.${id}`),
  ...BOSS_IDS.flatMap((id) => (['lost', 'won'] as const).flatMap((end) => REMATCH[id][end].map((_, i) => `rematch.${id}.${end}.${i + 1}`))),
];
