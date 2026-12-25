import { normalizeKeys, type OwnKeys } from '../core/keys';
import { toAssist } from '../game/content/coop';
import { BOSS_KINDS } from '../game/content/enemies';
import { SHIPS } from '../game/content/ships';
import { MAX_STORM, STORM } from '../game/content/storm';
import { WINTER_MODES, type WinterMode } from './winter';
import { TRIALS, type Medal } from '../game/content/trials';
import { ULTS } from '../game/content/ults';
import type { Assist, EnemyKind, ShipId, TrialId, UltId } from '../game/types';
import { platform } from '../platform/platform';
import { normalizeBell, type BellState } from './bell';
import { normalizeRegistry, type Registry } from './registry';
import { normalizeBoard, normalizePace, type BoardState, type PaceLine } from './board';
import { cleanName, normalizeCaptain, normalizeCrew, type CaptainState } from './captains';
import { normalizeDares, type DareRecord } from './darecode';
import { normalizeGhosts, type GhostState } from './ghosts';
import { normalizeHouse, type HouseState } from './house';
import { defaultParty, normalizeParty, type PartyState } from './party';
import { normalizeMates, type MateState } from './mates';
import { normalizeThings, type ThingId } from './catalogue';
import { normalizeModules, type ModuleState } from './modules';
import { PAINT_IDS, type PaintId } from './paint';
import { STORM_RANK, TRAILS } from './rank';
import { defaultTransmission, normalizeTransmission, type TransmissionState } from './transmission';

export type TrailId = 'default' | 'ember' | 'aurora' | 'prism' | 'laurel' | 'carpet';
/** In-run comms: every line, only story/rare lines, or none. */
export type ChatterMode = 'all' | 'important' | 'off';
export const CHATTER_MODES: readonly ChatterMode[] = ['all', 'important', 'off'];

export interface Settings {
  master: number;
  music: number;
  sfx: number;
  shake: number;
  /** Phone and gamepad vibration 0..1. */
  vibration: number;
  /** Arena grid motion 0..1. 0 = the grid never moves; events still glow. */
  gridMotion: number;
  flashes: boolean;
  /** WebGL2 post-processing (bloom, shockwaves). Falls back to plain 2D when unavailable. */
  postfx: boolean;
  damageNumbers: boolean;
  showFps: boolean;
  breakReminder: boolean;
  /** Race the best attempt so far, in Trials and the Daily. */
  ghost: boolean;
  trail: TrailId;
  /** Wear the Overlord's crown, once it is yours. */
  crown: boolean;
  /** Snow, hats and lanterns. */
  winter: WinterMode;
  /** Crew chatter (story comms) filter. */
  chatter: ChatterMode;
  /** Helping hand on solo runs. */
  assist: Assist;
  /** Dash and ultimate buttons under the left thumb. */
  lefty: boolean;
  /** Danger is marked by shape and brightness as well as by colour (src/render/marksfx.ts). */
  marks: boolean;
  /** Keys of the captain's own, for flying alone. */
  keys: OwnKeys;
}

export interface MissionState {
  def: string;
  tier: number;
  target: number;
  /** Best single-run value (run missions) or running total (total missions). */
  progress: number;
  done: boolean;
}

export interface LifetimeStats {
  runs: number;
  kills: number;
  timePlayed: number;
  bestScore: number;
  bestTime: number;
  bestCombo: number;
  bestLevel: number;
  bossKills: number;
  elites: number;
  dashKills: number;
  gems: number;
  perfects: number;
  evolutions: number;
  victories: number;
  coresEarned: number;
  upgradesBought: number;
  ults: number;
  signals: number;
  couriers: number;
}

export interface RunRecord {
  score: number;
  time: number;
  date: string;
  daily: boolean;
  /** Pilots in the run (absent = solo). */
  players?: number;
}

/** A remembered co-op lobby entry (device -> ship), restored when that device joins again. */
export interface CoopRosterRecord {
  device: string;
  ship: ShipId;
  assist?: Assist;
  name?: string;
}

/**
 * Local co-op records (save v2). Co-op scores are kept apart from the solo
 * `stats.bestScore` / `stats.bestCombo` so the solo score chase stays comparable.
 */
export interface CoopStats {
  /** Co-op runs finished. */
  runs: number;
  /** Co-op runs that reached 10:00. */
  victories: number;
  /** Best team score per pilot count ('2' | '3' | '4'). */
  best: Record<string, number>;
  /** Teammate revives given, all pilots, all co-op runs. */
  revives: number;
  /** Last launched roster (ships remembered per device). */
  lastRoster: CoopRosterRecord[];
}

export function defaultCoopStats(): CoopStats {
  return { runs: 0, victories: 0, best: {}, revives: 0, lastRoster: [] };
}

const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

/** Sanitises a stored co-op block; missing or malformed fields fall back to defaults. */
export function normalizeCoopStats(raw: unknown): CoopStats {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof CoopStats, unknown>>;
  const best: Record<string, number> = {};
  if (r.best && typeof r.best === 'object') {
    for (const [k, v] of Object.entries(r.best as Record<string, unknown>)) {
      if (['2', '3', '4'].includes(k) && count(v) > 0) best[k] = count(v);
    }
  }
  const lastRoster = Array.isArray(r.lastRoster)
    ? r.lastRoster
        .filter((e): e is CoopRosterRecord => !!e && typeof e === 'object' && typeof (e as CoopRosterRecord).device === 'string' && (e as CoopRosterRecord).ship in SHIPS)
        .slice(0, 4)
        .map((e) => ({ device: e.device, ship: e.ship, ...(toAssist(e.assist) ? { assist: e.assist } : {}), ...(cleanName(e.name) ? { name: cleanName(e.name) } : {}) }))
    : [];
  return { runs: count(r.runs), victories: count(r.victories), best, revives: count(r.revives), lastRoster };
}

/** Narrative progress (intro crawl, Ship's Log, game-over quip rotation). */
export interface StoryState {
  introSeen: boolean;
  /** Logbook entry ids unlocked so far (in unlock order). */
  logUnlocked: string[];
  /** Logbook entry ids the player has opened. */
  logSeen: string[];
  /** Keys of recently shown game-over quips (newest last). */
  quipHistory: string[];
  /** Bridge scenes heard, by id, in the order they were told (src/story/memory.ts). */
  told: string[];
  /** How the last run ended, for the crew to bring up. `to`: what finished it. */
  last: { end: 'won' | 'lost' | 'left'; to: string | null; time: number } | null;
  /** Capital ships met: runs lost to each, and who won the last round. */
  duels: Record<string, { lost: number; last: 'won' | 'lost' }>;
}

export function defaultStoryState(): StoryState {
  return { introSeen: false, logUnlocked: [], logSeen: [], quipHistory: [], told: [], last: null, duels: {} };
}

const strList = (v: unknown, max: number): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(-max) : [];

function normalizeLast(raw: unknown): StoryState['last'] {
  const { end, to, time } = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  if (end !== 'won' && end !== 'lost' && end !== 'left') return null;
  return { end, to: typeof to === 'string' ? to : null, time: count(time) };
}

function normalizeDuels(raw: unknown): StoryState['duels'] {
  const out: StoryState['duels'] = {};
  for (const [id, v] of Object.entries((raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>)) {
    const { lost, last } = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
    if (BOSS_KINDS.has(id as EnemyKind) && (last === 'won' || last === 'lost')) out[id] = { lost: count(lost), last };
  }
  return out;
}

/** Sanitises a stored story block; missing or malformed fields fall back to defaults. */
export function normalizeStoryState(raw: unknown): StoryState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof StoryState, unknown>>;
  return {
    introSeen: r.introSeen === true,
    logUnlocked: [...new Set(strList(r.logUnlocked, 200))],
    logSeen: [...new Set(strList(r.logSeen, 200))],
    quipHistory: strList(r.quipHistory, 32),
    told: [...new Set(strList(r.told, 400))],
    last: normalizeLast(r.last),
    duels: normalizeDuels(r.duels),
  };
}

/** The difficulty ladder (src/game/content/storm.ts). */
export interface StormState {
  /** Highest level that may be chosen (0 = the ladder is still locked). */
  unlocked: number;
  /** Level the next solo or co-op run flies at. */
  level: number;
  /** Highest level won per ship; absent = that ship has not won yet. */
  won: Partial<Record<ShipId, number>>;
}

/** Hangar choices that mastery opens up. */
export interface Loadout {
  ult: Partial<Record<ShipId, UltId>>;
  paint: Partial<Record<ShipId, PaintId>>;
}

/** Field Guide: how often each entry was met, and how many pay-outs were made. */
export interface GuideState {
  seen: Record<string, number>;
  paid: number;
}

/** Best result and medal per trial. A 'fastest' trial only records finished attempts. */
export type TrialRecords = Partial<Record<TrialId, { best: number; medal: Medal }>>;

export interface SaveData {
  version: number;
  cores: number;
  workshop: Record<string, number>;
  ship: ShipId;
  achievements: Record<string, number>;
  missions: MissionState[];
  missionTiers: Record<string, number>;
  missionsCompleted: number;
  rank: number;
  rankXp: number;
  stats: LifetimeStats;
  daily: { last: string | null; streak: number; best: Record<string, number> };
  settings: Settings;
  tutorialDone: boolean;
  history: RunRecord[];
  /** Story/narrative state. Optional so older saves stay valid; migrate() always fills it. */
  story?: StoryState;
  /** Optional between-run story puzzle; additive to v2 saves. */
  transmission?: TransmissionState;
  /** Local co-op records (added in save v2). */
  coop: CoopStats;
  /** Long-term goals; additive to v2 saves. */
  storm: StormState;
  mastery: Partial<Record<ShipId, number>>;
  loadout: Loadout;
  guide: GuideState;
  trials: TrialRecords;
  modules: ModuleState;
  /** What has been ordered for the bridge. */
  things: ThingId[];
  mates: MateState;
  board: BoardState;
  /** The ship's bell, and who has it. */
  bell: BellState;
  /** The best run's score over time, by pilot count ("1" to "4"). */
  pace: Record<string, PaceLine>;
  /** Dares from friends, latest first. */
  dares: DareRecord[];
  /** House rules: the mix that is on, and the best runs under each. */
  house: HouseState;
  party: PartyState;
  /** Paw prints found, in that order (./paws). */
  paws: string[];
  /** Names the crew has given ships (src/meta/registry.ts). */
  registry: Registry;
  /** Solo runs that were booked or carried on, by id, the latest last: another tab may still hold them (src/meta/keep.ts). */
  finished: string[];
  /** The best attempt at each trial and at today's Daily, to race against. */
  ghosts: GhostState;
  /** Who this is, and the others who share the device (./captains). Nobody in there has a crew of their own. */
  captain: CaptainState;
  crew: SaveData[];
}

export const SAVE_KEY = 'shardstorm.save';
/** v2: adds `coop` (co-op runs, victories, best per pilot count, revives, last roster). */
export const SAVE_VERSION = 2;
/** How many solo runs a save remembers as finished with. A tab that holds an older one would have to be very old itself. */
export const FINISHED = 12;

export function defaultSettings(): Settings {
  return {
    master: 0.8,
    music: 0.6,
    sfx: 0.8,
    shake: 1,
    vibration: 1,
    gridMotion: 1,
    flashes: true,
    postfx: true,
    damageNumbers: true,
    showFps: false,
    breakReminder: true,
    ghost: true,
    trail: 'default',
    crown: true,
    winter: 'season',
    chatter: 'all',
    assist: 0,
    lefty: false,
    marks: false,
    keys: {},
  };
}

export function defaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
    cores: 0,
    workshop: {},
    ship: 'spark',
    achievements: {},
    missions: [],
    missionTiers: {},
    missionsCompleted: 0,
    rank: 1,
    rankXp: 0,
    stats: {
      runs: 0,
      kills: 0,
      timePlayed: 0,
      bestScore: 0,
      bestTime: 0,
      bestCombo: 0,
      bestLevel: 0,
      bossKills: 0,
      elites: 0,
      dashKills: 0,
      gems: 0,
      perfects: 0,
      evolutions: 0,
      victories: 0,
      coresEarned: 0,
      upgradesBought: 0,
      ults: 0,
      signals: 0,
      couriers: 0,
    },
    daily: { last: null, streak: 0, best: {} },
    settings: defaultSettings(),
    tutorialDone: false,
    history: [],
    coop: defaultCoopStats(),
    transmission: defaultTransmission(),
    storm: { unlocked: 0, level: 0, won: {} },
    mastery: {},
    loadout: { ult: {}, paint: {} },
    guide: { seen: {}, paid: 0 },
    trials: {},
    modules: { owned: [], fitted: [] },
    things: [],
    mates: { flown: {}, aboard: null },
    board: { best: 0, paid: 0 },
    bell: { by: null, won: 0 },
    pace: {},
    dares: [],
    house: { on: [], best: {} },
    party: defaultParty(),
    paws: [],
    registry: {},
    finished: [],
    ghosts: { trials: {}, daily: null, met: { ship: false, gap: false } },
    captain: { id: '', name: '', seat: 0, saw: {} },
    crew: [],
  };
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

function perShip<T>(raw: unknown, read: (v: unknown) => T | undefined): Partial<Record<ShipId, T>> {
  const out: Partial<Record<ShipId, T>> = {};
  for (const [id, v] of Object.entries(obj(raw))) {
    const value = id in SHIPS ? read(v) : undefined;
    if (value !== undefined) out[id as ShipId] = value;
  }
  return out;
}

const level = (v: unknown): number => Math.min(MAX_STORM, count(v));

/** Saves from before the ladder keep what they had earned: a win opens it, and Nightmare pilots keep Nightmare. */
function normalizeStorm(raw: unknown, save: SaveData): StormState {
  const r = obj(raw);
  if (raw) {
    const unlocked = level(r.unlocked);
    return { unlocked, level: Math.min(unlocked, level(r.level)), won: perShip(r.won, (v) => (typeof v === 'number' ? level(v) : undefined)) };
  }
  const nightmare = (save.settings as unknown as Record<string, unknown>)['hardMode'] === true;
  if (nightmare || save.achievements['nightmare']) return { unlocked: STORM.nightmare, level: nightmare ? STORM.nightmare : 0, won: {} };
  return { unlocked: save.stats.victories > 0 || save.rank >= STORM_RANK ? 1 : 0, level: 0, won: {} };
}

function normalizeLoadout(raw: unknown): Loadout {
  const r = obj(raw);
  return {
    ult: perShip(r.ult, (v) => (typeof v === 'string' && v in ULTS ? (v as UltId) : undefined)),
    paint: perShip(r.paint, (v) => (PAINT_IDS.includes(v as PaintId) ? (v as PaintId) : undefined)),
  };
}

function normalizeTrials(raw: unknown): TrialRecords {
  const out: TrialRecords = {};
  for (const [id, v] of Object.entries(obj(raw))) {
    const { best, medal } = obj(v);
    if (id in TRIALS && typeof best === 'number' && Number.isFinite(best) && best > 0) out[id as TrialId] = { best, medal: Math.min(3, count(medal)) as Medal };
  }
  return out;
}

function normalizeGuide(raw: unknown, save: SaveData): GuideState {
  const seen: Record<string, number> = {};
  for (const [k, v] of Object.entries(obj(obj(raw).seen))) if (count(v) > 0) seen[k] = count(v);
  // Captains beaten before the guide existed.
  if (!raw) for (const id of BOSS_KINDS) if (save.achievements[id]) seen[`captain:${id}`] = 1;
  return { seen, paid: Math.min(4, count(obj(raw).paid)) };
}

/**
 * Fills in missing fields from defaults (forward-compatible loads) and migrates old versions.
 * v1 -> v2 is additive: a v1 save keeps every field and gains an empty `coop` block.
 */
export function migrate(raw: unknown): SaveData {
  const base = defaultSave();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<SaveData>;
  const out: SaveData = {
    ...base,
    ...r,
    stats: { ...base.stats, ...(r.stats ?? {}) },
    daily: { ...base.daily, ...(r.daily ?? {}) },
    settings: { ...base.settings, ...(r.settings ?? {}) },
    workshop: { ...(r.workshop ?? {}) },
    achievements: { ...(r.achievements ?? {}) },
    missionTiers: { ...(r.missionTiers ?? {}) },
    missions: Array.isArray(r.missions) ? r.missions : [],
    history: Array.isArray(r.history) ? r.history.slice(-30) : [],
    version: SAVE_VERSION,
  };
  if (!Number.isFinite(out.cores) || out.cores < 0) out.cores = 0;
  if (!Number.isFinite(out.rank) || out.rank < 1) out.rank = 1;
  if (!(out.ship in SHIPS)) out.ship = 'spark';
  if (!Object.hasOwn(TRAILS, out.settings.trail)) out.settings.trail = 'default';
  if (typeof out.settings.postfx !== 'boolean') out.settings.postfx = true;
  const gridMotion = r.settings?.gridMotion;
  const motion = typeof gridMotion === 'number' && Number.isFinite(gridMotion) ? gridMotion
    : typeof out.settings.shake === 'number' && Number.isFinite(out.settings.shake) ? out.settings.shake : 1;
  out.settings.gridMotion = Math.max(0, Math.min(1, motion));
  // Saves from before there was vibration: whoever turned the shaking off does not want it in their hands either.
  const vibration = r.settings?.vibration;
  out.settings.vibration = typeof vibration === 'number' && Number.isFinite(vibration) ? Math.max(0, Math.min(1, vibration)) : r.settings?.shake === 0 ? 0 : 1;
  if (!CHATTER_MODES.includes(out.settings.chatter)) out.settings.chatter = 'all';
  if (!WINTER_MODES.includes(out.settings.winter)) out.settings.winter = 'season';
  out.settings.assist = toAssist(out.settings.assist);
  out.settings.lefty = out.settings.lefty === true;
  out.settings.marks = out.settings.marks === true;
  out.settings.keys = normalizeKeys(out.settings.keys);
  out.story = normalizeStoryState(r.story);
  out.coop = normalizeCoopStats(r.coop);
  out.transmission = normalizeTransmission(r.transmission);
  out.storm = normalizeStorm(r.storm, out);
  out.mastery = perShip(r.mastery, (v) => count(v) || undefined);
  out.loadout = normalizeLoadout(r.loadout);
  out.guide = normalizeGuide(r.guide, out);
  out.trials = normalizeTrials(r.trials);
  out.modules = normalizeModules(r.modules, out.rank);
  out.things = normalizeThings(r.things);
  out.mates = normalizeMates(r.mates);
  out.board = normalizeBoard(r.board, out);
  out.bell = normalizeBell(r.bell);
  out.registry = normalizeRegistry(r.registry);
  out.pace = normalizePace(r.pace);
  out.dares = normalizeDares(r.dares);
  out.house = normalizeHouse(r.house);
  out.party = normalizeParty(r.party);
  out.ghosts = normalizeGhosts(r.ghosts);
  out.captain = normalizeCaptain(r.captain);
  out.crew = normalizeCrew(r.crew, out.captain.seat, migrate);
  out.finished = Array.isArray(r.finished) ? r.finished.filter((f): f is string => typeof f === 'string' && f.length < 24).slice(-FINISHED) : [];
  out.paws = Array.isArray(r.paws) ? [...new Set(r.paws.filter((p): p is string => typeof p === 'string' && p.length < 24))].slice(0, 32) : [];
  // The old Nightmare switch became a rung of the ladder.
  delete (out.settings as unknown as Record<string, unknown>)['hardMode'];
  return out;
}

export interface Storage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  kept?(key: string): boolean;
}

/**
 * Where saves live: the platform's storage (src/platform). Web: localStorage under SAVE_KEY,
 * with an in-memory fallback when it is unavailable. Desktop: the same, plus every write is
 * mirrored (debounced) to the Steam Auto-Cloud save file, which main.ts copied in at boot.
 */
function storage(): Storage | null {
  return platform().storage;
}

/** The save as this tab last read or wrote it. */
let known: string | null = null;

export function loadSave(store: Storage | null = storage()): SaveData {
  try {
    const text = known = store?.getItem(SAVE_KEY) ?? null;
    if (!text) return defaultSave();
    return migrate(JSON.parse(text));
  } catch {
    return defaultSave();
  }
}

/** False when it got no further than this tab's memory. */
export function writeSave(save: SaveData, store: Storage | null = storage()): boolean {
  try {
    known = JSON.stringify(save);
    store?.setItem(SAVE_KEY, known);
    return store?.kept?.(SAVE_KEY) ?? true;
  } catch {
    return false;
  }
}

/** False when the save lives in this tab's memory and nowhere else: a private window, or a device that is full. */
export const saveKept = (store: Storage | null = storage()): boolean => store?.kept?.(SAVE_KEY) ?? true;

/** Whether the game has written the save in another tab since. What this one holds is out of date then. */
export function savedElsewhere(store: Storage | null = storage()): boolean {
  const text = saveKept(store) ? store?.getItem(SAVE_KEY) : null;
  return !!text && text !== known;
}

export function clearSave(store: Storage | null = storage()): void {
  known = null;
  try {
    store?.removeItem(SAVE_KEY);
  } catch {
    /* storage unavailable */
  }
}
