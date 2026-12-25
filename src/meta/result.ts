import type { Award } from './awards';
import { FUSIONS } from '../game/content/fusions';
import { activeResonances } from '../game/content/resonances';
import { nearestFusion } from '../game/fusions';
import { ENEMIES, GATEKEEPERS } from '../game/content/enemies';
import type { EnemyKind, RuleId, ShipId, ShipName } from '../game/types';
import type { World } from '../game/world';
import { guideFinds } from './guide';
import { mateLines, type MateRunLine } from './mates';

/** One pilot's line on the co-op results screen. */
export interface PilotResult {
  ship: ShipId;
  kills: number;
  damage: number;
  perfects: number;
  dashKills: number;
  downs: number;
  revivesGiven: number;
  maxWeapons: number;
  evolutions: number;
}

/** Everything the meta layer needs to know about a finished (or in-progress) run. */
export interface RunResult {
  score: number;
  time: number;
  level: number;
  kills: number;
  elites: number;
  bossesKilled: EnemyKind[];
  dashKills: number;
  /** Perfect dashes. Co-op: the best single pilot (keeps "N perfect dashes in one run" honest). */
  perfects: number;
  gems: number;
  maxCombo: number;
  evolutions: number;
  coresCollected: number;
  hitsTaken: number;
  longestNoHit: number;
  /** Most weapons held at once (co-op: by any one pilot). */
  maxWeapons: number;
  victory: boolean;
  daily: boolean;
  /** Date (YYYY-MM-DD) whose Daily Run this was; a run can end after midnight. */
  dailyDate?: string;
  /** The capital ship that would have come next; absent when none was left (or in old results). */
  nextBoss?: { name: string; at: number };
  /** The captain still flying at the end, and the share of its hull that was left. */
  facing?: { name: string; left: number };
  /** The captain in whose fight the ship went down: they keep the bell. And whether it was won back before that. */
  fellTo?: EnemyKind;
  bellBack?: EnemyKind;
  /** Solo: a fusion this build was one or two upgrades away from. */
  unfused?: { name: string; steps: number };
  /** Captains' Row: when each captain fell, and who was in line (two names where two came together). */
  row?: { falls: number[]; of: number; cast: string[] };
  /** What the crew called each pilot's ship; absent when no weapon evolved. */
  names?: (ShipName | null)[];
  /** Flown under these house rules. */
  house?: RuleId[];
  /** Somebody aboard had a helping hand. */
  assisted?: boolean;
  /** Storm Level the run was flown at. */
  storm?: number;
  /** Modules fitted. */
  modules?: number;
  /** Wingmates in formation, in order of joining. */
  mates?: MateRunLine[];
  /** Ultimates fired, signals answered, couriers caught, best cache haul (team values). */
  ults?: number;
  /** Co-op: the most tag teams any one captain was part of. */
  tags?: number;
  /** Enemy shots that only just missed (team value). */
  shaves?: number;
  /** Destroyed with comets (team value), and the most hits in a row on one. */
  cometKills?: number;
  volley?: number;
  /** Most aliens flattened by one throw of the wrecking ball. */
  bestThrow?: number;
  /** Times the engine went overboard and was caught. */
  catches?: number;
  /** Destroyed by local weather (team value), and how many kinds of it were put to use. */
  weatherKills?: number;
  weathers?: number;
  signals?: number;
  couriers?: number;
  /** Readings broken up. */
  sulks?: number;
  bestHaul?: number;
  /** Most relics and resonances held by one pilot. */
  relics?: number;
  resonances?: number;
  /** Most fused pairs on one ship. */
  fusions?: number;
  /** Field Guide entries met, by key. */
  finds?: Record<string, number>;
  /** The score as it climbed (`PaceTape`). */
  pace?: number[];
  /** P1's ship. */
  ship: ShipId;
  hard: boolean;
  /** Core multiplier (co-op: the best on the team). */
  coreGain: number;
  /** Pilots in the run; absent = solo. */
  players?: number;
  /** Co-op: one entry per pilot, in pid order. */
  team?: PilotResult[];
  /** Co-op: an award each, in the same order. */
  awards?: Award[];
  /** Co-op: team total of perfect dashes (lifetime stat). */
  perfectsTeam?: number;
  /**
   * Co-op: team score divided by the spawn multiplier, so cores and rank XP
   * track a solo-equivalent run (co-op is not a core farm).
   */
  scoreNorm?: number;
}

export function resultFromWorld(world: World): RunResult {
  const s = world.runStats;
  const ps = world.players;
  const p1 = ps[0]!;
  let coreGain = p1.stats.coreGain;
  for (const p of ps) coreGain = Math.max(coreGain, p.stats.coreGain);
  const out: RunResult = {
    score: Math.floor(world.score),
    // The clock of the row stops when the last captain falls.
    time: world.director.row?.done ? world.director.row.falls.at(-1)! : world.time,
    level: world.level,
    kills: s.kills,
    elites: s.elites,
    bossesKilled: [...s.bossesKilled],
    dashKills: s.dashKills,
    perfects: s.perfects,
    gems: s.gems,
    maxCombo: s.maxCombo,
    evolutions: s.evolutions,
    coresCollected: s.coresCollected,
    hitsTaken: s.hitsTaken,
    longestNoHit: s.longestNoHit,
    maxWeapons: s.maxWeapons,
    victory: world.victory,
    daily: world.cfg.daily !== null,
    storm: world.cfg.storm,
    ...(!world.cfg.daily && world.cfg.rules.length > 0 ? { house: [...world.cfg.rules] } : {}),
    ...(ps.some((p) => p.run.name) ? { names: ps.map((p) => p.run.name) } : {}),
    assisted: world.cfg.players.some((p) => !!p.assist),
    modules: world.cfg.modules.length,
    mates: mateLines(world),
    ults: s.ults,
    ...(world.coop ? { tags: Math.max(...world.players.map((p) => p.run.tags)) } : {}),
    cometKills: ps.reduce((n, p) => n + p.run.cometKills, 0),
    volley: world.runStats.bestVolley,
    bestThrow: world.runStats.bestThrow,
    catches: world.runStats.catches,
    weatherKills: ps.reduce((n, p) => n + p.run.weatherKills, 0),
    weathers: Object.values(world.runStats.weather).filter((n) => n > 0).length,
    shaves: ps.reduce((n, p) => n + p.run.shaves, 0),
    signals: s.signals,
    couriers: s.couriers,
    sulks: s.sulks,
    bestHaul: s.bestHaul,
    relics: Math.max(...ps.map((p) => p.build.relics.length)),
    fusions: Math.max(...ps.map((p) => p.build.fusions.length)),
    resonances: Math.max(...ps.map((p) => activeResonances(p.build.relics).length)),
    finds: guideFinds(world),
    ship: world.cfg.ship,
    hard: world.cfg.hardMode,
    coreGain,
  };
  const { row } = world.director;
  if (row) out.row = { falls: [...row.falls], of: row.bouts.length, cast: row.bouts.map((b) => b.cast.map((c) => ENEMIES[c.kind].name).join(' + ')) };
  const next = world.nextBoss();
  if (next) out.nextBoss = next;
  for (const e of world.enemies) {
    const left = e.hp / e.maxHp;
    if (e.boss && !e.dead && left < (out.facing?.left ?? 2)) out.facing = { name: ENEMIES[e.kind].name, left };
  }
  if (world.bellBack && world.cfg.bell) out.bellBack = world.cfg.bell;
  const { boss } = world;
  if (!world.victory && boss && !boss.dead && GATEKEEPERS.includes(boss.kind) && world.players.every((p) => !p.alive)) out.fellTo = boss.kind;
  if (!world.coop) {
    const f = nearestFusion(p1.build);
    if (f && f.steps <= 2) out.unfused = { name: FUSIONS[f.id].name, steps: f.steps };
    return out;
  }
  const team = ps.map(
    (p): PilotResult => ({
      ship: p.ship,
      kills: p.run.kills,
      damage: Math.round(p.run.damage),
      perfects: p.run.perfects,
      dashKills: p.run.dashKills,
      downs: p.run.downs,
      revivesGiven: p.run.revivesGiven,
      maxWeapons: p.run.maxWeapons,
      evolutions: p.run.evolutions,
    }),
  );
  out.players = ps.length;
  out.team = team;
  out.perfectsTeam = s.perfects;
  out.perfects = Math.max(0, ...team.map((t) => t.perfects));
  out.maxWeapons = Math.max(1, ...team.map((t) => t.maxWeapons));
  out.scoreNorm = Math.floor(world.score / world.scaling.spawn);
  out.daily = false;
  return out;
}

/** Pilot count of a result (1 = solo). */
export function pilotCount(r: RunResult): number {
  return Math.max(1, r.players ?? 1);
}

export function isCoopResult(r: RunResult): boolean {
  return pilotCount(r) > 1;
}
