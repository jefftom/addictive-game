import { formatNumber, formatTime } from '../core/math';
import { Rng, dateKey } from '../core/rng';
import { BOSS_SCHEDULE, ENEMIES, VICTORY_TIME } from '../game/content/enemies';
import { paceOf } from '../game/content/rules';
import { SHIPS, SHIP_IDS } from '../game/content/ships';
import { MAX_STORM, stormCores, stormPrize } from '../game/content/storm';
import type { ModuleDef } from '../game/content/modules';
import { WORKSHOP, workshopCost, type WorkshopDef } from '../game/content/workshop';
import type { Medal } from '../game/content/trials';
import type { ShipId } from '../game/types';
import { checkAchievements, type AchievementDef } from './achievements';
import { BELL_CORES, applyBell, type BellNews } from './bell';
import { trophyNews, type TrophyNews } from './bridge';
import { applyBoard, boardClose, type BoardResult } from './board';
import { mateClose, type Among } from './captains';
import { recordDaily, dailyBonus } from './daily';
import { applyGuide, type GuideEntry } from './guide';
import { applyMates, type MateGain } from './mates';
import { applyRunToMissions, missionDef, missionReward, missionText, refillMissions } from './missions';
import { NAME_CORES, applyNames, type NameResult } from './registry';
import { MASTERY_XP, MAX_MASTERY, masteryCores, masteryFraction, masteryLevel, masteryReward } from './mastery';
import { thingsForSale, type ThingDef } from './catalogue';
import { modulesForSale } from './modules';
import { STORM_RANK, rankCoreBonus, rankReward, rankXpForRun, rankXpNeeded } from './rank';
import { isCoopResult, pilotCount, type RunResult } from './result';
import type { MissionState, SaveData } from './save';

export interface RewardLine {
  label: string;
  amount: number;
}

export interface RankUp {
  rank: number;
  reward: string;
}

export interface RunSummary {
  result: RunResult;
  rewards: RewardLine[];
  totalCores: number;
  missionsCompleted: { mission: MissionState; text: string; reward: number }[];
  achievements: AchievementDef[];
  unlockedShips: ShipId[];
  rankBefore: number;
  rankXpBefore: number;
  rankXpGained: number;
  rankUps: RankUp[];
  newBest: { score: boolean; time: boolean; combo: boolean };
  prevBest: { score: number; time: number; combo: number };
  /** Among the captains on this device; only where they are compared. */
  among?: Among;
  nearMiss: string | null;
  daily: { streak: number; first: boolean; best: boolean; bonus: number } | null;
  /** Storm Level flown, whether this was its first win, and the level that win opened. */
  storm: { level: number; first: boolean; opened: number | null };
  /** One entry per ship flown. */
  mastery: MasteryGain[];
  /** Field Guide entries met for the first time. */
  discoveries: GuideEntry[];
  /** Wingmates flown with, and what it did for the friendship. */
  mates: MateGain[];
  /** Where the score landed on the Fleet Board. */
  board: BoardResult;
  /** What the crew called the ships that had a weapon evolve, and what that did for the registry. */
  names: NameResult[];
  /** What became of the ship's bell; null when nothing did. */
  bell: BellNews | null;
  /** New on the shelf of the bridge, or on a better stand. */
  trophies: TrophyNews[];
  /** Captains' Row: the best attempt until now, whether this one beat it, and the medal that is held. */
  row?: { before: readonly number[] | null; best: boolean; medal: Medal; gained: boolean; trail: boolean };
}

export interface MasteryGain {
  ship: ShipId;
  before: number;
  after: number;
  levelUps: { level: number; reward: string }[];
}

/** Core reward for score and survival time (before collected cores, missions, etc.). */
export function baseCores(score: number, time: number, coreGain: number): number {
  return Math.round((Math.sqrt(Math.max(0, score)) * 0.25 + (time / 60) * 3) * coreGain);
}

export function isShipUnlocked(save: SaveData, id: ShipId): boolean {
  const ach = SHIPS[id].unlockAchievement;
  return ach === null || !!save.achievements[ach];
}

/** Ships that may be named: all of them, less a secret one that has not been found. */
export function knownShips(save: SaveData): ShipId[] {
  return SHIP_IDS.filter((id) => !SHIPS[id].secret || isShipUnlocked(save, id));
}

export function unlockedShips(save: SaveData): ShipId[] {
  return SHIP_IDS.filter((id) => isShipUnlocked(save, id));
}

/** Best team score for a co-op pilot count (0 if none yet). */
export function coopBest(save: SaveData, players: number): number {
  return save.coop.best[String(players)] ?? 0;
}

/**
 * Applies a finished run to the save. Mutates `save`; returns what happened for the results screen.
 *
 * Co-op runs (`r.players > 1`) feed the shared profile with team values
 * (lifetime totals, best time/level, victories, cores, rank XP, missions), but:
 * - the solo `bestScore` / `bestCombo` records are left alone; the team score
 *   goes to `coop.best[N]` instead (and "new best" compares against that);
 * - cores and rank XP use `scoreNorm` (score / spawn multiplier), so co-op is
 *   not a core farm;
 * - the Daily Run never applies.
 */
export function applyRun(save: SaveData, r: RunResult, rng: Rng = new Rng(Date.now() >>> 0), today: string = dateKey()): RunSummary {
  const shipsBefore = new Set(unlockedShips(save));
  const coop = isCoopResult(r);
  const n = pilotCount(r);
  const prevBest = {
    score: coop ? coopBest(save, n) : save.stats.bestScore,
    time: save.stats.bestTime,
    combo: coop ? 0 : save.stats.bestCombo,
  };

  const day = r.daily && !coop ? r.dailyDate ?? today : null;
  const among: Among = { was: day ? save.daily.best[day] ?? 0 : save.stats.bestScore, day };

  const st = save.stats;
  addTotals(save, r);
  if (r.victory) st.victories++;
  const newBest = coop
    ? { score: r.score > prevBest.score && save.coop.runs > 0, time: r.time > st.bestTime && st.runs > 1, combo: false }
    : {
        score: r.score > st.bestScore && st.runs > 1,
        time: r.time > st.bestTime && st.runs > 1,
        combo: r.maxCombo > st.bestCombo && st.runs > 1,
      };
  if (coop) {
    const c = save.coop;
    c.runs++;
    if (r.victory) c.victories++;
    c.best[String(n)] = Math.max(coopBest(save, n), r.score);
    c.revives += (r.team ?? []).reduce((a, t) => a + t.revivesGiven, 0);
  } else {
    st.bestScore = Math.max(st.bestScore, r.score);
    st.bestCombo = Math.max(st.bestCombo, r.maxCombo);
  }
  st.bestTime = Math.max(st.bestTime, r.time);
  st.bestLevel = Math.max(st.bestLevel, r.level);
  save.history.push({ score: r.score, time: Math.round(r.time), date: today, daily: r.daily && !coop, ...(coop ? { players: n } : {}) });
  if (save.history.length > 30) save.history.splice(0, save.history.length - 30);

  // Cores (co-op: from the normalised score).
  const rewardScore = coop ? (r.scoreNorm ?? r.score) : r.score;
  const rewards: RewardLine[] = [];
  rewards.push({ label: 'Score & survival', amount: baseCores(rewardScore, r.time, r.coreGain) });
  if (r.coresCollected > 0) rewards.push({ label: 'Cores collected', amount: Math.round(r.coresCollected * r.coreGain) });
  const flown = r.storm ?? 0;
  if (flown > 0) rewards.push({ label: `Storm Level ${flown}`, amount: Math.round(rewards.reduce((a, b) => a + b.amount, 0) * stormCores(flown)) });
  const ships = shipsFlown(r);
  const storm = recordStorm(save, r, ships);
  if (storm.first) rewards.push({ label: `First win on Storm Level ${flown}`, amount: stormPrize(flown) });

  let daily: RunSummary['daily'] = null;
  if (day) {
    const d = recordDaily(save, r.score, day);
    const bonus = d.first ? dailyBonus(d.streak) : 0;
    daily = { ...d, bonus };
    if (bonus > 0) rewards.push({ label: `Daily streak ×${d.streak}`, amount: bonus });
  }

  const completed = applyRunToMissions(save, r);
  const missionsCompleted = completed.map((m) => ({ mission: { ...m }, text: missionText(m), reward: missionReward(m.tier) }));
  for (const m of missionsCompleted) rewards.push({ label: `Mission: ${m.text}`, amount: m.reward });

  const { opened, ...learned } = gainRank(save, rankXpForRun(rewardScore, r.time), ships, rewards);
  storm.opened ??= opened;

  const guide = applyGuide(save, r.finds);
  if (guide.cores > 0) rewards.push({ label: 'Field Guide pay-out', amount: guide.cores });

  const mates = applyMates(save, r.mates);

  const names = applyNames(save, r.names, r.victory);
  rewards.push(...nameRewards(names));

  const board = applyBoard(save, r.score);
  if (board.cores > 0) rewards.push({ label: `Fleet Board: ${board.fresh.length} ${board.fresh.length === 1 ? 'place' : 'places'} up`, amount: board.cores });
  // The Daily is the same storm for everybody, so nobody in it has a bell to give back or to take.
  const bell = daily ? null : applyBell(save, r);
  if (bell?.back) rewards.push({ label: 'The bell is home', amount: BELL_CORES });
  if (r.pace && r.score > prevBest.score) save.pace[String(n)] = { at: r.pace, time: Math.round(r.time), score: r.score };

  const totalCores = rewards.reduce((a, b) => a + b.amount, 0);
  save.cores += totalCores;
  st.coresEarned += totalCores;

  const achievements = checkAchievements(save, r);
  const unlocked = unlockedShips(save).filter((id) => !shipsBefore.has(id));
  // The tutorial is solo-only: a co-op run does not count as having seen it.
  if (!coop) save.tutorialDone = true;

  // Replace finished missions for next time (shown as "new" on the menu).
  refillMissions(save, rng);

  return {
    result: r,
    rewards,
    totalCores,
    missionsCompleted,
    achievements,
    unlockedShips: unlocked,
    ...learned,
    newBest,
    prevBest,
    among: coop ? undefined : among,
    nearMiss: nearMiss(save, r, prevBest, day),
    bell,
    trophies: trophyNews(save, r.finds),
    daily,
    storm,
    discoveries: guide.fresh,
    mates,
    names,
    board,
  };
}

export function nameRewards(names: readonly NameResult[]): RewardLine[] {
  const first = names.filter((n) => n.first).length, gold = names.filter((n) => n.gold).length;
  return [
    ...(first ? [{ label: first === 1 ? 'A new name on the hull' : `${first} new names on the hulls`, amount: first * NAME_CORES }] : []),
    ...(gold ? [{ label: gold === 1 ? 'First win under that name' : `First wins under ${gold} names`, amount: gold * NAME_CORES }] : []),
  ];
}

export const shipsFlown = (r: RunResult): ShipId[] => (isCoopResult(r) && r.team ? [...new Set(r.team.map((t) => t.ship))] : [r.ship]);

/** Lifetime totals. */
export function addTotals(save: SaveData, r: RunResult): void {
  const st = save.stats;
  st.runs++;
  st.kills += r.kills;
  st.timePlayed += r.time;
  st.bossKills += r.bossesKilled.length;
  st.elites += r.elites;
  st.dashKills += r.dashKills;
  st.gems += r.gems;
  st.perfects += isCoopResult(r) ? (r.perfectsTeam ?? r.perfects) : r.perfects;
  st.evolutions += r.evolutions;
  st.ults += r.ults ?? 0;
  st.signals += r.signals ?? 0;
  st.couriers += r.couriers ?? 0;
}

/** Rank and ship mastery for `gained` XP, with what they pay added to `rewards`. `opened`: the Storm Level it opened, if any. */
export function gainRank(save: SaveData, gained: number, ships: readonly ShipId[], rewards: RewardLine[]): Pick<RunSummary, 'rankBefore' | 'rankXpBefore' | 'rankXpGained' | 'rankUps' | 'mastery'> & { opened: number | null } {
  const rankBefore = save.rank;
  const rankXpBefore = save.rankXp;
  save.rankXp += gained;
  const rankUps: RankUp[] = [];
  while (save.rankXp >= rankXpNeeded(save.rank)) {
    save.rankXp -= rankXpNeeded(save.rank);
    save.rank++;
    rankUps.push({ rank: save.rank, reward: rankReward(save.rank) });
    rewards.push({ label: `Rank ${save.rank} bonus`, amount: rankCoreBonus(save.rank) });
  }

  // The ladder also opens at a rank, for pilots who have not won yet.
  let opened: number | null = null;
  if (save.storm.unlocked === 0 && save.rank >= STORM_RANK) opened = save.storm.unlocked = 1;

  // Ship mastery: every ship flown learns what the rank earned.
  const mastery = ships.map((ship) => gainMastery(save, ship, gained));
  for (const m of mastery) {
    for (const u of m.levelUps) if (masteryCores(u.level) > 0) rewards.push({ label: `${SHIPS[m.ship].name}, mastery ${u.level}`, amount: masteryCores(u.level) });
  }
  return { rankBefore, rankXpBefore, rankXpGained: gained, rankUps, mastery, opened };
}

/** Books a win on the ladder: the ship's best, and the next level if this was the highest one open. */
function recordStorm(save: SaveData, r: RunResult, ships: ShipId[]): RunSummary['storm'] {
  const level = r.storm ?? 0;
  const out: RunSummary['storm'] = { level, first: false, opened: null };
  if (!r.victory) return out;
  const s = save.storm;
  out.first = level > 0 && !Object.values(s.won).some((n) => n >= level);
  // The Daily Run has its own modifier, so it opens the ladder but climbs no further.
  for (const ship of ships) s.won[ship] = Math.max(s.won[ship] ?? 0, level);
  if (level >= s.unlocked && s.unlocked < MAX_STORM) out.opened = s.unlocked = level + 1;
  return out;
}

function gainMastery(save: SaveData, ship: ShipId, xp: number): MasteryGain {
  const before = save.mastery[ship] ?? 0;
  const after = before + xp;
  if (xp > 0) save.mastery[ship] = after;
  const levelUps: MasteryGain['levelUps'] = [];
  for (let level = masteryLevel(before) + 1; level <= masteryLevel(after); level++) levelUps.push({ level, reward: masteryReward(ship, level) });
  return { ship, before, after, levelUps };
}

/** Three runs in and no captain in sight yet: worth saying that hits can be made softer. */
export function offersHelp({ result: r }: RunSummary, save: SaveData): boolean {
  const farthest = Math.max(save.stats.bestTime, r.time * paceOf({ rules: r.house ?? [] }));
  return !isCoopResult(r) && !r.daily && !save.settings.assist && save.stats.runs >= 3 && farthest < BOSS_SCHEDULE[0]!.at;
}

/** The one honest reason to go again that is closest at hand, or nothing. Never a reproach. */
export function nearMiss(save: SaveData, r: RunResult, prevBest: { score: number; time: number }, day: string | null = null): string | null {
  if (r.facing && !r.victory && r.facing.left <= 0.3) {
    return `${r.facing.name} had ${Math.max(1, Math.round(r.facing.left * 100))}% of its hull left.`;
  }
  if (!r.victory && r.time >= VICTORY_TIME - 45 && r.time < VICTORY_TIME) {
    return `${Math.ceil(VICTORY_TIME - r.time)} seconds from ten minutes.`;
  }
  // Nobody is closer at hand than whoever sits in the same chair.
  const mate = isCoopResult(r) ? null : mateClose(save, r.score, day);
  if (mate) return mate;
  if (prevBest.score > 0 && r.score < prevBest.score && r.score >= prevBest.score * 0.7) {
    const whose = isCoopResult(r) ? `your squad's best ${pilotCount(r)}-pilot score` : 'your best score';
    return `Only ${formatNumber(prevBest.score - r.score)} short of ${whose}.`;
  }
  const board = boardClose(r.score, save.board.best);
  if (board) return board;
  const slot = BOSS_SCHEDULE.find((b) => b.at > r.time);
  const nextBoss = r.nextBoss ?? (slot && { name: ENEMIES[slot.kind].name, at: slot.at });
  if (nextBoss && nextBoss.at > r.time && nextBoss.at - r.time <= 30) {
    return `${Math.ceil(nextBoss.at - r.time)} seconds from facing ${nextBoss.name}.`;
  }
  if (r.unfused) {
    const { name, steps } = r.unfused;
    return steps === 0 ? `Your next card would have been a fusion: ${name}.` : `${steps === 1 ? 'One upgrade' : 'Two upgrades'} short of a fusion: ${name}.`;
  }
  let best: { k: number; text: string } | null = null;
  for (const m of save.missions) {
    if (m.done) continue;
    const def = missionDef(m.def);
    if (!def) continue;
    const k = m.progress / m.target;
    if (k >= 0.6 && k < 1 && (!best || k > best.k)) {
      best = { k, text: `${formatNumber(m.progress)} / ${formatNumber(m.target)} on “${missionText(m)}”.` };
    }
  }
  if (best) return best.text;
  const xp = save.mastery[r.ship] ?? 0;
  const level = masteryLevel(xp);
  if (!isCoopResult(r) && level < MAX_MASTERY && masteryFraction(xp) >= 0.7) {
    return `${formatNumber(MASTERY_XP[level]! - xp)} XP from mastery ${level + 1} with the ${SHIPS[r.ship].name}.`;
  }
  if (prevBest.time > 0 && r.time < prevBest.time && r.time >= prevBest.time - 20) {
    return `${Math.ceil(prevBest.time - r.time)} seconds short of your longest run (${formatTime(prevBest.time)}).`;
  }
  return null;
}

// ───────────────────────── Workshop ─────────────────────────

export function workshopLevel(save: SaveData, id: string): number {
  return save.workshop[id] ?? 0;
}

export function nextCost(save: SaveData, def: WorkshopDef): number | null {
  const lvl = workshopLevel(save, def.id);
  return lvl >= def.maxLevel ? null : workshopCost(def, lvl);
}

export function buyUpgrade(save: SaveData, id: string): boolean {
  const def = WORKSHOP.find((d) => d.id === id);
  if (!def) return false;
  const cost = nextCost(save, def);
  if (cost === null || save.cores < cost) return false;
  save.cores -= cost;
  save.workshop[id] = workshopLevel(save, id) + 1;
  save.stats.upgradesBought++;
  return true;
}

/** Everything that makes a ship better has been bought: from here on the catalogue is what cores are for. */
export const outfitted = (save: SaveData): boolean => modulesForSale(save).length === 0 && WORKSHOP.every((d) => nextCost(save, d) === null);

export function affordableUpgrades(save: SaveData): number {
  if (outfitted(save)) return thingsForSale(save).filter((t) => t.cost <= save.cores).length;
  return WORKSHOP.filter((d) => {
    const c = nextCost(save, d);
    return c !== null && c <= save.cores;
  }).length + modulesForSale(save).filter((m) => m.cost <= save.cores).length;
}

type Goal = { def: WorkshopDef | ModuleDef | ThingDef; cost: number; missing: number };

/** The cheapest upgrade or module not yet affordable, or the next thing for the bridge (a "next goal" for the results screen). */
export function nextWorkshopGoal(save: SaveData): Goal | null {
  let best: Goal | null = null;
  for (const def of outfitted(save) ? thingsForSale(save) : [...WORKSHOP, ...modulesForSale(save)]) {
    const cost = 'cost' in def ? def.cost : nextCost(save, def);
    if (cost === null || cost <= save.cores) continue;
    if (!best || cost < best.cost) best = { def, cost, missing: cost - save.cores };
  }
  return best;
}
