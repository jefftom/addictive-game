import { atan2, cos, hypot, sin } from '../core/dmath';
import { SpatialGrid } from '../core/grid';
import { TAU, clamp, damp, ease } from '../core/math';
import { Rng } from '../core/rng';
import { comboMult, comboTier, milestoneAt } from './combo';
import {
  CAM_MARGIN,
  GHOST_SPEED,
  LEASH_EDGE,
  MAX_PLAYERS,
  REVIVE_DECAY,
  REVIVE_GROWTH,
  REVIVE_HP,
  REVIVE_INVULN,
  ASSIST,
  REVIVE_RADIUS,
  REVIVE_TIME,
  REVIVE_TIME_MAX,
  SPAWN_CLEARANCE,
  SPAWN_RETRIES,
  SPAWN_SPACING,
  ZOOM_IN_RATE,
  ZOOM_MAX,
  ZOOM_OUT_RATE,
  coopScaling,
  type CoopScaling,
} from './content/coop';
import { BELL_RINGS_IN, BOSS_ARMOUR, BOSS_KINDS, BOSS_SCHEDULE, ENEMIES, VICTORY_TIME } from './content/enemies';
import { Comets } from './comets';
import { Parades } from './parade';
import { MODULES } from './content/modules';
import { REFIT } from './content/refits';
import { ROW, RULE, paceOf } from './content/rules';
import { BALL, SHIPS } from './content/ships';
import { Director } from './director';
import { updateEnemies, separateEnemies, driftFrozen } from './enemyai';
import { PARASOL, sheltered, specialistDeath } from './specialists';
import { READING } from './facetius';
import { MAGPIE } from './understudies';
import { affixDeath, applyAffixes, soakWard, updateHoarders } from './affixes';
import { GATES } from './content/signals';
import { makeMate, pointedAt, savesCombo, updateMates } from './mates';
import { FUSION } from './content/fusions';
import { breakWave, openParcel, swim } from './fusions';
import { bankShot, chill, crawl, popSparks, scorch } from './refits';
import { breakDawn, updateDawn } from './dawn';
import { OVERBOARD, throwEngine, updateEngine, type LooseEngine } from './overboard';
import { Lunches } from './lunch';
import { Routes } from './routes';
import { Signals } from './signals';
import { computeStats, xpForLevel } from './stats';
import { Party } from './party';
import { Trial } from './trials';
import { Weather } from './weather';
import { growDisc, steerDisc, updateArsenal } from './arsenal';
import { ENCORE_RATE, relicBigKill, relicDamage, relicDashHit, relicHurt, relicKill, relicPerfect, resonates, rollCache, shieldRecharge, updateRelics } from './relics';
import type {
  AffixId,
  Beam,
  Bullet,
  ControlInput,
  Enemy,
  Fusion,
  EnemyKind,
  GameEvent,
  Hazard,
  LunchId,
  Mate,
  MateConfig,
  Mine,
  PassiveId,
  Patch,
  Pickup,
  PickupKind,
  Player,
  PlayerConfig,
  PlayerRunStats,
  Projectile,
  RelicId,
  Ring,
  RunConfig,
  Sentry,
  SignalId,
  Spark,
  Stats,
  Strike,
  TuneId,
  WeaponId,
  WeatherId,
  WeaponInstance,
} from './types';
import { STORM, stormScore } from './content/storm';
import { SHAVE, SHIP_ULT, ULT_CHARGE } from './content/ults';
import { MAX_WEAPONS } from './content/weapons';
import type { TrialDef } from './content/trials';
import { lob, newBall, updateBalls } from './ball';
import { TagTeam } from './tagteam';
import { RAM_SPEED, chargeForKill, chargeUlt, startUlt, ultNeed, ultReady, updateUlts } from './ultimates';
import { updateWeapons } from './weapons';

export const DASH_TIME = 0.17;
export const DASH_SPEED = 1150;
export const DASH_BASE_DAMAGE = 30;
export const PLAYER_RADIUS = 11;
/** Solo enemy cap (co-op uses `world.maxEnemies`). */
export const MAX_ENEMIES = 420;
export const MAX_PICKUPS = 450;

export interface RunStats {
  kills: number;
  elites: number;
  bossesKilled: EnemyKind[];
  dashKills: number;
  perfects: number;
  gems: number;
  hitsTaken: number;
  damageTaken: number;
  maxCombo: number;
  evolutions: number;
  coresCollected: number;
  longestNoHit: number;
  maxWeapons: number;
  /** Ultimates fired (team total). */
  ults: number;
  /** Mid-run signals answered, and couriers among them. */
  signals: number;
  couriers: number;
  /** Readings broken up. */
  sulks: number;
  /** Comets thrown, the most hits in a row on one, and the most one destroyed. */
  comets: number;
  /** Parades destroyed whole, in time. */
  parades: number;
  bestVolley: number;
  /** Most aliens flattened by one throw of the wrecking ball. */
  bestThrow: number;
  /** Times the engine was caught again. */
  catches: number;
  bestStrike: number;
  /** Clouds lit, slingshots flown and strikes caught, and the most one cloud destroyed. */
  weather: Record<WeatherId, number>;
  bestFlash: number;
  /** Most picks out of a single cache. */
  bestHaul: number;
  /** For the Field Guide: destroyed by kind, elite twists beaten, signals answered. */
  felled: Partial<Record<EnemyKind, number>>;
  twists: AffixId[];
  answered: SignalId[];
}

export interface Build {
  weapons: WeaponInstance[];
  fusions: Fusion[];
  passives: Partial<Record<PassiveId, number>>;
  relics: RelicId[];
  tunes: Partial<Record<TuneId, number>>;
}

/** A pilot: body, kinematics, stats and build. Index in `world.players` = pid. */
export interface PlayerState extends Player {
  stats: Stats;
  build: Build;
  /** Share of a hit that lands: less than 1 with a helping hand. */
  taken: number;
  rerolls: number;
  jettisons: number;
  /** Upgrade cards (`offerKey`) thrown out for the rest of the run. */
  jettisoned: string[];
  /** The packed lunch this pilot flew into. */
  lunch: LunchId | null;
  pendingCaches: number;
  /** Picks the last cache held (2 or 3 = jackpot). */
  cacheHaul: number;
  run: PlayerRunStats;
}

/** One pick (level-up or cache) for one pilot. */
export interface PickRequest {
  pid: number;
  cache: boolean;
}

const NO_AFFIXES: readonly AffixId[] = [];

export const NO_INPUT: ControlInput = { mx: 0, my: 0, dash: false };

export interface WorldOptions {
  /** Personal best score; crossing it emits a `newbest` event. */
  bestScore?: number;
}

/** Descriptive only; never used to calculate damage or control the simulation. */
export type DamageCause = { kind: 'contact'; enemy: EnemyKind } | { kind: 'projectile' } | { kind: 'blast'; hazard: Hazard['kind'] } | { kind: 'beam'; enemy: EnemyKind } | { kind: 'sinkhole' } | { kind: 'unknown' };

export class World {
  readonly cfg: RunConfig;
  /** Spawn timeline stream (seeded; identical for everyone on a Daily Run). */
  readonly spawnRng: Rng;
  /** Upgrade offer stream (seeded). */
  readonly lootRng: Rng;
  /** Combat randomness (crits, drops, spread). */
  readonly rng: Rng;
  /** Spawn positions (player-relative, so kept apart from the seeded timeline). */
  readonly posRng: Rng;

  time = 0;
  /** Every pilot, fixed for the run; index = pid. */
  readonly players: PlayerState[];
  /** players.length > 1 */
  readonly coop: boolean;
  /** COOP_SCALING row for the player count. */
  readonly scaling: CoopScaling;
  /** Live (non-boss) enemy cap. */
  readonly maxEnemies: number;
  /** Camera zoom-out factor owned by the sim (1 forever in solo). */
  zoom = 1;
  /** pids still to pick in the current team level round. */
  levelRound: number[] = [];

  enemies: Enemy[] = [];
  projectiles: Projectile[] = [];
  bullets: Bullet[] = [];
  pickups: Pickup[] = [];
  rings: Ring[] = [];
  mines: Mine[] = [];
  beams: Beam[] = [];
  hazards: Hazard[] = [];
  /** Living Parasols, refreshed every tick: damage looks their domes up. */
  parasols: Enemy[] = [];
  /** Wingmates in flight: the one that took off with the pilot, then anyone rescued on the way. */
  mates: Mate[] = [];
  /** Newer weapons' leavings: parked guns, burning trail, falling stars. */
  sentries: Sentry[] = [];
  patches: Patch[] = [];
  strikes: Strike[] = [];
  /** Relic blasts about to go off. */
  sparks: Spark[] = [];
  /** Caches opened since the last jackpot (team total). */
  dryCaches = 0;
  /** Orbit blade positions this tick (for rendering). */
  /** `near`: on the inner ring of a Halo Saw. */
  blades: { x: number; y: number; r: number; pid: number; near: boolean }[] = [];
  events: GameEvent[] = [];

  readonly grid = new SpatialGrid(64, 2048);
  readonly queryBuf: number[] = [];

  level = 1;
  xp = 0;
  xpNext: number;
  pendingLevelUps = 0;

  combo = 0;
  comboTimer = 0;
  comboTierIdx = 0;
  overdriveT = 0;
  /** Thrown clear of the ship, once a run, and still warm (./overboard). */
  engine: LooseEngine | null = null;
  engineSpent = false;
  /** Time Out: enemies and their shots stand still while this runs. */
  freezeT = 0;

  score = 0;
  private scoreTimeAcc = 0;
  private bestScore: number;
  private newBestAnnounced = false;

  /** Base (zoom 1) half-size of the visible area in world units (set by the app). */
  viewHalfW = 700;
  viewHalfH = 400;

  boss: Enemy | null = null;
  readonly director: Director;
  /** Mid-run objectives (their own seeded stream). */
  readonly signals: Signals;
  /** The gates that open when a captain falls, and the rules of the one flown. */
  readonly routes: Routes;
  readonly lunches: Lunches;
  /** Old ice drifting by, for dashing into (its own seeded stream). */
  readonly comets: Comets;
  readonly parades: Parades;
  readonly tag = new TagTeam();
  /** What the sector's own sky brings (its own seeded stream). */
  readonly weather: Weather;
  /** House rules asked about on every tick or kill. */
  private readonly icy: boolean;
  private readonly popping: boolean;
  /** Seconds of storm to one of flying. */
  readonly pace: number;
  /** How much closer together the things that merely happen come: not as close as the clock would have it. */
  readonly brisk: number;
  /** Weapons a ship has room for. */
  readonly mounts: number;
  /** Set in a trial: it replaces the director, signals, levels and drops. */
  readonly trial: Trial | null;
  /** Set in a party game: it is the whole round, and nothing else in here moves. */
  readonly party: Party | null;
  victory = false;
  /** Seconds left of the light that breaks at the end of the storm, and where it started. */
  dawn = 0;
  dawnX = 0;
  dawnY = 0;
  /**
   * Galaxy sector 0..3 (backdrop and story). Sector i is left behind when its boss
   * (BOSS_SCHEDULE[i]) is destroyed, or when the next boss arrives (the last one as soon
   * as the storm has been outlasted), whichever comes first. Derived from the clock and kills only.
   */
  sector = 0;
  gameOver = false;
  /** The ship's bell came back this run (cfg.bell says who had it). */
  bellBack = false;
  /** On its way to being rung: seconds left, who won it, and where. */
  private ringing: { left: number; pid: number; x: number; y: number; name: string } | null = null;
  defeat: { pid: number; cause: DamageCause } | null = null;

  /** Presentation requests (read and cleared by the app loop). */
  hitstop = 0;
  slowmoT = 0;
  slowmoScale = 1;

  runStats: RunStats = {
    kills: 0,
    elites: 0,
    bossesKilled: [],
    dashKills: 0,
    perfects: 0,
    gems: 0,
    hitsTaken: 0,
    damageTaken: 0,
    maxCombo: 0,
    evolutions: 0,
    coresCollected: 0,
    longestNoHit: 0,
    maxWeapons: 1,
    ults: 0,
    signals: 0,
    couriers: 0,
    sulks: 0,
    comets: 0,
    parades: 0,
    bestVolley: 0,
    bestThrow: 0,
    catches: 0,
    bestStrike: 0,
    weather: { gas: 0, sinkhole: 0, thunder: 0 },
    bestFlash: 0,
    bestHaul: 1,
    felled: {},
    twists: [],
    answered: [],
  };
  private noHitT = 0;
  private nextId = 1;
  private nextFxId = 1;
  /** Global dash id sequence, so two players' dashes never share an id. */
  private dashSeq = 0;
  private readonly centerBuf = { x: 0, y: 0 };
  private readonly spanBuf = { x: 0, y: 0 };
  private readonly spawnBuf = { x: 0, y: 0 };
  /** Each pilot's position before this tick's movement (leash reference). */
  private readonly preX = new Float64Array(MAX_PLAYERS);
  private readonly preY = new Float64Array(MAX_PLAYERS);
  private readonly velBuf = { x: 0, y: 0 };

  constructor(cfg: RunConfig, opts: WorldOptions = {}) {
    this.cfg = cfg;
    const root = new Rng(cfg.seed);
    this.spawnRng = root.fork(1);
    this.lootRng = root.fork(2);
    this.rng = root.fork(3);
    this.posRng = root.fork(4);
    this.bestScore = opts.bestScore ?? 0;
    this.scaling = coopScaling(cfg.players.length);
    this.maxEnemies = this.scaling.maxEnemies;
    this.director = new Director(cfg);
    this.pace = paceOf(cfg);
    this.xpNext = this.xpNeed(1);
    this.brisk = this.pace > 1 ? RULE.coffee.events : 1;
    this.signals = new Signals(root.fork(5));
    this.routes = new Routes(root.fork(6), cfg.routes, cfg.modules);
    this.lunches = new Lunches(root.fork(12), cfg.lunch);
    this.comets = new Comets(root.fork(7), cfg.rules.includes('comets'), this.pace);
    this.weather = new Weather(root.fork(8), cfg.rules.includes('front'));
    this.parades = new Parades(root.fork(11), !cfg.trial && !cfg.party && !this.director.row);
    this.icy = cfg.rules.includes('ice');
    this.popping = cfg.rules.includes('popcorn');
    this.mounts = Math.min(MAX_WEAPONS, ...cfg.modules.map((id) => MODULES[id].mounts ?? MAX_WEAPONS));
    this.trial = cfg.trial ? new Trial(cfg.trial, cfg.turn) : null;
    const n = cfg.players.length;
    const guns = cfg.rules.includes('arsenal') ? root.fork(9) : null;
    this.coop = n > 1;
    this.players = cfg.players.map((pc, pid) => this.makePlayer(pid, pc, n));
    for (const p of this.players) {
      if (this.trial) this.fitTrial(p, this.trial.def);
      else if (!cfg.party) this.addWeapon(SHIPS[p.ship].weapon, p.pid);
      if (guns) this.arm(p, guns);
      this.refreshStats(p.pid);
      p.hp = p.stats.maxHp;
      p.dashCharges = p.stats.dashCharges;
      p.rerolls = p.stats.rerolls;
      p.jettisons = p.stats.jettisons;
    }
    if (cfg.mate) this.mates.push(makeMate(this, cfg.mate.id, cfg.mate.stars, this.players[0]!.x, this.players[0]!.y, 0));
    for (const id of cfg.modules) {
      const { levels = 0, caches = 0 } = MODULES[id];
      for (let i = 0; i < levels; i++) this.levelUp();
      for (const p of this.players) p.pendingCaches += caches;
    }
    if (this.director.row) this.promote(ROW.cards);
    this.party = cfg.party ? new Party(this, cfg.party, root.fork(10)) : null;
  }

  /** Somebody new flies along: with `pid`, from (x, y). */
  addMate(mate: MateConfig, x: number, y: number, pid: number): void {
    this.mates.push(makeMate(this, mate.id, mate.stars, x, y, pid));
    this.events.push({ t: 'mate', id: mate.id, x, y, pid });
  }

  /** House rule: more guns from the first second, never the same one twice. */
  private arm(p: PlayerState, rng: Rng): void {
    const pool = this.cfg.weaponPool.filter((id) => id !== SHIPS[p.ship].weapon);
    while (pool.length > 0 && p.build.weapons.length < Math.min(RULE.arsenal.guns, this.mounts)) {
      this.addWeapon(pool.splice(rng.int(0, pool.length - 1), 1)[0]!, p.pid);
    }
  }

  private fitTrial(p: PlayerState, def: TrialDef): void {
    for (const [id, level] of def.weapons) {
      this.addWeapon(id, p.pid);
      p.build.weapons[p.build.weapons.length - 1]!.level = level;
    }
    p.build.passives = { ...def.passives };
    p.build.relics = [...(def.relics ?? [])];
    this.sector = def.sector;
  }

  private makePlayer(pid: number, { ship, ult, assist }: PlayerConfig, n: number): PlayerState {
    const x = n > 1 ? (pid - (n - 1) / 2) * SPAWN_SPACING : 0;
    return {
      pid,
      taken: ASSIST[assist ?? 0]!.taken,
      ship,
      ult: ult ?? SHIP_ULT[ship],
      x,
      y: 0,
      vx: 0,
      vy: 0,
      r: PLAYER_RADIUS,
      hp: 100,
      facingX: 1,
      facingY: 0,
      invuln: 1,
      hurtT: 0,
      dashT: 0,
      dashDirX: 1,
      dashDirY: 0,
      dashCharges: 1,
      dashRecharge: 0,
      dashId: 0,
      dashBuffer: 0,
      perfectThisDash: false,
      shieldT: 0,
      shieldReady: false,
      ultCharge: 0,
      ultT: 0,
      ultTick: 0,
      ultPhase: 0,
      ultAt: -99,
      ball: SHIPS[ship].ball ? newBall(x - BALL.chain, 0) : null,
      dotX: 0,
      dotY: 0,
      slipT: 0,
      encoreT: 0,
      trophies: 0,
      alive: true,
      revivesUsed: 0,
      downed: false,
      reviveT: 0,
      downs: 0,
      stats: computeStats(this.cfg, {}, [], ship),
      build: { weapons: [], fusions: [], passives: {}, relics: [], tunes: {} },
      rerolls: 0,
      jettisons: 0,
      jettisoned: [],
      lunch: null,
      pendingCaches: 0,
      cacheHaul: 1,
      run: {
        kills: 0,
        dashKills: 0,
        perfects: 0,
        damage: 0,
        hitsTaken: 0,
        damageTaken: 0,
        gems: 0,
        shaves: 0,
        cometKills: 0,
        weatherKills: 0,
        downs: 0,
        revivesGiven: 0,
        evolutions: 0,
        maxWeapons: 0,
        ults: 0,
        tags: 0,
        name: null,
      },
    };
  }

  // ───────────────────────────── P1 aliases ─────────────────────────────
  // P1 aliases for tests, debug and the e2e harness. Production code must use players[pid].
  // (tests/no-p1-alias.test.ts allow-lists only this block.)

  get player(): PlayerState { return this.players[0]!; }
  get stats(): Stats { return this.players[0]!.stats; }
  get build(): Build { return this.players[0]!.build; }
  get rerolls(): number { return this.players[0]!.rerolls; }
  set rerolls(v: number) { this.players[0]!.rerolls = v; }
  get pendingCaches(): number { return this.players[0]!.pendingCaches; }
  set pendingCaches(v: number) { this.players[0]!.pendingCaches = v; }

  // ───────────────────────────── team helpers ─────────────────────────────

  /** Alive and not downed: can move, shoot, collect and be targeted. */
  isUp(p: Player): boolean {
    return p.alive && !p.downed;
  }

  /** Up players (allocates; not for hot loops). */
  alivePlayers(): PlayerState[] {
    return this.players.filter((p) => this.isUp(p));
  }

  /** Alive players, including downed ghosts. */
  presentPlayers(): PlayerState[] {
    return this.players.filter((p) => p.alive);
  }

  /**
   * Bounding-box midpoint of present players (ghosts included). Solo returns
   * the player's position. Returns a reused scratch object: copy the values.
   */
  teamCenter(): Readonly<{ x: number; y: number }> {
    const c = this.centerBuf;
    if (!this.coop) {
      const p = this.players[0]!;
      c.x = p.x;
      c.y = p.y;
      return c;
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of this.players) {
      if (!p.alive) continue;
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    if (minX === Infinity) {
      const p = this.players[0]!;
      c.x = p.x;
      c.y = p.y;
    } else {
      c.x = (minX + maxX) / 2;
      c.y = (minY + maxY) / 2;
    }
    return c;
  }

  /** Mean velocity of present players. Solo: the player's velocity. Reused scratch object. */
  teamVelocity(): Readonly<{ x: number; y: number }> {
    const v = this.velBuf;
    if (!this.coop) {
      const p = this.players[0]!;
      v.x = p.vx;
      v.y = p.vy;
      return v;
    }
    let sx = 0;
    let sy = 0;
    let n = 0;
    for (const p of this.players) {
      if (!p.alive) continue;
      sx += p.vx;
      sy += p.vy;
      n++;
    }
    v.x = n > 0 ? sx / n : 0;
    v.y = n > 0 ? sy / n : 0;
    return v;
  }

  /** Effective (zoomed) half extents of the view in world units. */
  effHalfW(): number {
    return this.viewHalfW * this.zoom;
  }

  effHalfH(): number {
    return this.viewHalfH * this.zoom;
  }

  nearestUpPlayer(x: number, y: number): PlayerState | null {
    let best: PlayerState | null = null;
    let bestD = Infinity;
    for (const p of this.players) {
      if (!this.isUp(p)) continue;
      const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  /** True if any pilot owns the relic (team-wide relics such as Chrono Field). */
  teamHasRelic(id: RelicId): boolean {
    for (const p of this.players) if (p.build.relics.includes(id)) return true;
    return false;
  }

  /** Team combo window: the best Combo Engine on the team counts. */
  comboWindow(): number {
    let w = 0;
    for (const p of this.players) if (p.stats.comboWindow > w) w = p.stats.comboWindow;
    return w;
  }

  // ───────────────────────────── picks (level rounds & caches) ─────────────────────────────

  hasPendingPicks(): boolean {
    // Not now.
    if (this.engine) return false;
    if (this.pendingLevelUps > 0 || this.levelRound.length > 0) return true;
    for (const p of this.players) if (p.pendingCaches > 0) return true;
    return false;
  }

  /**
   * Starts the next pick and consumes its counter. Caches go first (P1→P4);
   * then one team level-up opens a round where every pilot picks once in pid
   * order (downed pilots included, so nobody falls permanently behind).
   */
  beginPick(): PickRequest | null {
    for (const p of this.players) {
      if (p.pendingCaches > 0) {
        p.pendingCaches--;
        return { pid: p.pid, cache: true };
      }
    }
    if (this.levelRound.length === 0 && this.pendingLevelUps > 0) {
      this.pendingLevelUps--;
      for (const p of this.players) this.levelRound.push(p.pid);
    }
    const pid = this.levelRound.shift();
    return pid === undefined ? null : { pid, cache: false };
  }

  /** Picks this pilot still has queued (caches + remaining level picks), for HUD chips. */
  pendingPicksFor(pid: number): number {
    const p = this.players[pid];
    if (!p) return 0;
    let n = p.pendingCaches + this.pendingLevelUps;
    if (this.levelRound.includes(pid)) n++;
    return n;
  }

  // ───────────────────────────── build & stats ─────────────────────────────

  addWeapon(id: WeaponId, pid = 0): void {
    const p = this.players[pid]!;
    const build = p.build;
    if (build.weapons.some((w) => w.id === id)) return;
    build.weapons.push({ id, level: 1, evolved: false, refits: [], timer: 0.4, phase: 0 });
    this.runStats.maxWeapons = Math.max(this.runStats.maxWeapons, build.weapons.length);
    p.run.maxWeapons = Math.max(p.run.maxWeapons, build.weapons.length);
  }

  hasRelic(id: RelicId, pid = 0): boolean {
    return this.players[pid]!.build.relics.includes(id);
  }

  refreshStats(pid = 0): void {
    const p = this.players[pid]!;
    const prev = p.stats;
    p.stats = computeStats(this.cfg, p.build.passives, p.build.relics, p.ship, p.build.tunes, p.lunch);
    const hpGain = p.stats.maxHp - prev.maxHp;
    if (hpGain > 0 && !p.downed) p.hp += hpGain;
    const chargeGain = p.stats.dashCharges - prev.dashCharges;
    if (chargeGain > 0) p.dashCharges += chargeGain;
    p.hp = p.downed ? 0 : Math.min(p.hp, p.stats.maxHp);
  }

  /** Multiplier applied to a pilot's weapon cooldowns right now. */
  cooldownMult(p: PlayerState = this.players[0]!): number {
    let m = p.stats.cooldown;
    if (this.overdriveT > 0) m /= 1.5;
    if (this.combo >= 40 && this.hasRelic('fever', p.pid)) m /= 1.35;
    if (p.encoreT > 0) m /= ENCORE_RATE;
    return m;
  }

  moveSpeed(p: PlayerState = this.players[0]!): number {
    let s = p.stats.speed;
    if (p.ultT > 0 && p.ult === 'ram') s *= RAM_SPEED;
    if (this.combo >= 40 && this.hasRelic('fever', p.pid)) s *= 1.15;
    if (this.cfg.rules.includes('hyper')) s *= 1.1;
    if (p.slipT > 0) s *= GATES.boost;
    return s * this.routes.mods.fly;
  }

  scoreMult(): number {
    return Math.max(stormScore(this.cfg.storm), this.cfg.hardMode ? 1.5 : 1);
  }

  // ───────────────────────────── main update ─────────────────────────────

  /**
   * Advances the simulation. A single `ControlInput` drives P1 (other pilots
   * get no input); an array gives one input per pid.
   */
  update(dt: number, input: ControlInput | readonly ControlInput[]): void {
    if (this.gameOver) return;
    this.time += dt;
    if (this.party) {
      this.party.update(this, dt, input);
      return;
    }
    if (this.overdriveT > 0) this.overdriveT -= dt;

    const dawning = this.dawn > 0;
    if (dawning) updateDawn(this, dt);
    if (!this.trial) {
      if (!dawning) {
        this.director.update(this, dt);
        if (!this.director.row) this.signals.update(this, dt);
        this.routes.update(this, dt);
        this.lunches.update(this, dt);
      }
      if (this.ringing && (this.ringing.left -= dt) <= 0) this.ringBell(this.ringing);
    }
    const many = Array.isArray(input);
    let anyUp = false;
    if (this.coop) {
      for (const p of this.players) {
        this.preX[p.pid] = p.x;
        this.preY[p.pid] = p.y;
      }
    }
    for (const p of this.players) {
      const inp = many ? ((input as readonly ControlInput[])[p.pid] ?? NO_INPUT) : p.pid === 0 ? (input as ControlInput) : NO_INPUT;
      this.updatePlayer(p, dt, inp);
      if (this.isUp(p)) anyUp = true;
    }
    if (anyUp) {
      this.noHitT += dt;
      if (this.noHitT > this.runStats.longestNoHit) this.runStats.longestNoHit = this.noHitT;
    }
    if (this.coop) {
      this.applyLeash();
      this.updateRevives(dt);
      this.updateZoom(dt);
    }
    if (this.freezeT <= 0) updateEnemies(this, dt);
    else driftFrozen(this, dt);
    const c = this.teamCenter();
    this.grid.build(this.enemies, c.x, c.y);
    if (this.freezeT <= 0) separateEnemies(this);
    updateUlts(this, dt);
    updateBalls(this, dt);
    if (this.engine) updateEngine(this, dt);
    else updateWeapons(this, dt);
    this.updateProjectiles(dt);
    this.updateRings(dt);
    this.updateMines(dt);
    this.updateBeams(dt);
    updateArsenal(this, dt);
    updateRelics(this, dt);
    this.comets.update(this, dt);
    if (this.coop) this.tag.update(this, dt);
    this.weather.update(this, dt);
    if (this.mates.length > 0) updateMates(this, dt);
    if (this.freezeT <= 0) {
      this.updateBullets(dt);
      this.updateHazards(dt);
    }
    this.playerContacts();
    updateHoarders(this, dt);
    this.updatePickups(dt);
    this.updateCombo(dt);

    this.scoreTimeAcc += dt;
    while (this.scoreTimeAcc >= 1) {
      this.scoreTimeAcc -= 1;
      this.addScore(5);
    }

    if (!this.victory && !this.director.row && this.age >= VICTORY_TIME) breakDawn(this);
    if (this.trial) this.trial.update(this, dt);
    else if (!dawning && this.dawn === 0) this.updateSector();
    this.cleanup();
  }

  // ───────────────────────────── player ─────────────────────────────

  private updatePlayer(p: PlayerState, dt: number, input: ControlInput): void {
    const st = p.stats;
    if (!p.alive) return;

    if (p.downed) {
      // Ghost: drift slowly toward help. No dash, regen, shield or attacks.
      p.dashBuffer = 0;
      p.dashT = 0;
      const speed = this.moveSpeed(p) * GHOST_SPEED;
      const k = damp(16, dt);
      p.vx += (input.mx * speed - p.vx) * k;
      p.vy += (input.my * speed - p.vy) * k;
      const mag = hypot(input.mx, input.my);
      if (mag > 0.15) {
        p.facingX = input.mx / mag;
        p.facingY = input.my / mag;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.hurtT > 0) p.hurtT -= dt;
      return;
    }

    if (input.dash) p.dashBuffer = 0.15;
    else p.dashBuffer -= dt;
    if (input.ult && ultReady(p)) startUlt(this, p);

    // Dash recharge.
    if (p.dashCharges < st.dashCharges) {
      if (p.dashRecharge === 0) p.dashRecharge = st.dashCooldown;
      p.dashRecharge -= dt;
      this.settleDashRecharge(p);
    } else {
      p.dashRecharge = 0;
    }

    const mag = hypot(input.mx, input.my);
    if (mag > 0.15) {
      p.facingX = input.mx / mag;
      p.facingY = input.my / mag;
    }

    // Start a dash.
    if (p.dashBuffer > 0 && p.dashT <= 0 && p.dashCharges >= 1) {
      let dx = p.facingX;
      let dy = p.facingY;
      if (mag <= 0.15) {
        const target = this.nearestEnemy(p.x, p.y, 400);
        if (target) {
          const d = hypot(target.x - p.x, target.y - p.y) || 1;
          dx = (target.x - p.x) / d;
          dy = (target.y - p.y) / d;
        }
      }
      p.dashDirX = dx;
      p.dashDirY = dy;
      p.dashT = DASH_TIME;
      p.dashCharges--;
      // Arm the recharge now so a perfect dash on this same tick can refund it.
      if (p.dashRecharge <= 0) p.dashRecharge = st.dashCooldown;
      p.dashId = ++this.dashSeq;
      p.perfectThisDash = false;
      p.dashBuffer = 0;
      this.events.push({ t: 'dash', x: p.x, y: p.y, dx, dy, pid: p.pid });
      lob(this, p);
    }

    if (p.dashT > 0) {
      p.vx = p.dashDirX * DASH_SPEED;
      p.vy = p.dashDirY * DASH_SPEED;
      p.dashT -= dt;
      if (p.dashT <= 0) {
        p.invuln = Math.max(p.invuln, 0.12);
        const glide = this.icy ? RULE.ice.glide : 0.25;
        p.vx *= glide;
        p.vy *= glide;
        if (SHIPS[p.ship].dashNova) {
          this.addRing(p.x, p.y, 150 * st.area, 0.3, 26 * st.dashDamage, 320, false, '#6fd2ff', 0, p.pid);
        }
      }
    } else {
      const speed = this.moveSpeed(p);
      const k = damp(this.icy ? RULE.ice.grip : 16, dt);
      p.vx += (input.mx * speed - p.vx) * k;
      p.vy += (input.my * speed - p.vy) * k;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    if (p.invuln > 0) p.invuln -= dt;
    if (p.hurtT > 0) p.hurtT -= dt;
    if (p.slipT > 0) p.slipT -= dt;
    if (st.regen > 0 && p.hp < st.maxHp) p.hp = Math.min(st.maxHp, p.hp + st.regen * dt);

    if (this.hasRelic('shield', p.pid) && !p.shieldReady) {
      p.shieldT += dt;
      if (p.shieldT >= shieldRecharge(p)) {
        p.shieldReady = true;
        p.shieldT = 0;
      }
    }
  }

  isPlayerInvulnerable(pid = 0): boolean {
    const p = this.players[pid]!;
    return p.dashT > 0 || p.invuln > 0;
  }

  perfectDash(p: PlayerState): void {
    if (p.perfectThisDash) return;
    p.perfectThisDash = true;
    this.runStats.perfects++;
    p.run.perfects++;
    if (p.dashCharges < p.stats.dashCharges) {
      p.dashRecharge -= p.stats.dashCooldown * 0.5;
      this.settleDashRecharge(p);
    }
    chargeUlt(this, p, ULT_CHARGE.perfect);
    this.addCombo(resonates(p, 'ovation') ? 10 : 3);
    if (this.hasRelic('showoff', p.pid)) chargeUlt(this, p, ULT_CHARGE.perfect);
    relicPerfect(this, p);
    // A milder slow-mo in co-op so one pilot's perfects don't stutter everyone.
    if (this.coop) this.slowmo(0.6, 0.15);
    else this.slowmo(0.35, 0.22);
    this.events.push({ t: 'perfect', x: p.x, y: p.y, pid: p.pid });
  }

  /** A near miss without a dash: a little of the ultimate, and a little time for the combo. */
  private closeShave(p: PlayerState, b: Bullet): void {
    b.shaved = true;
    p.run.shaves++;
    chargeUlt(this, p, (SHAVE.charge * ultNeed(this)) / this.players.length);
    if (this.combo > 0) this.comboTimer = Math.min(this.comboWindow(), this.comboTimer + SHAVE.combo);
    this.events.push({ t: 'shave', x: b.x, y: b.y, pid: p.pid });
  }

  /** Converts a non-positive recharge timer into charges, carrying any remainder. */
  private settleDashRecharge(p: PlayerState): void {
    const st = p.stats;
    while (p.dashRecharge <= 0 && p.dashCharges < st.dashCharges) {
      p.dashCharges++;
      this.events.push({ t: 'dashready', pid: p.pid });
      p.dashRecharge = p.dashCharges < st.dashCharges ? p.dashRecharge + st.dashCooldown : 0;
    }
  }

  private playerContacts(): void {
    const buf = this.queryBuf;
    for (const p of this.players) {
      if (!this.isUp(p)) continue;
      const dashing = p.dashT > 0;
      const n = this.grid.query(p.x, p.y, p.r + 72, buf);
      for (let k = 0; k < n; k++) {
        if (!this.isUp(p)) break;
        const e = this.enemies[buf[k]!]!;
        if (e.dead) continue;
        const dx = e.x - p.x;
        const dy = e.y - p.y;
        const reach = dashing ? e.r + p.r + 8 : e.r + p.r * 0.8;
        if (dx * dx + dy * dy > reach * reach) continue;
        if (dashing) {
          if (e.dashHitId[p.pid] !== p.dashId) {
            e.dashHitId[p.pid] = p.dashId;
            this.perfectDash(p);
            const [dmg, crit] = this.rollDamage(DASH_BASE_DAMAGE * p.stats.dashDamage, p.pid);
            this.damageEnemy(e, dmg, crit, p.dashDirX, p.dashDirY, 420, true, p.pid);
            relicDashHit(this, p, e);
          }
        } else if (e.spawnT <= 0 && this.freezeT <= 0 && e.damage > 0) {
          this.hurtPlayer(e.damage, e.x, e.y, p.pid, { kind: 'contact', enemy: e.kind });
        }
      }
    }
  }

  hurtPlayer(raw: number, sx: number, sy: number, pid = 0, cause: DamageCause = { kind: 'unknown' }): void {
    const p = this.players[pid]!;
    if (!this.isUp(p) || this.isPlayerInvulnerable(pid) || this.director.row?.done) return;
    if (this.engine) {
      this.shove(p, sx, sy, OVERBOARD.shove);
      p.invuln = 0.5;
      this.events.push({ t: 'bump', x: p.x, y: p.y, pid });
      return;
    }
    if (p.shieldReady) {
      p.shieldReady = false;
      p.shieldT = 0;
      p.invuln = 0.8;
      this.events.push({ t: 'shieldbreak', x: p.x, y: p.y, pid });
      relicHurt(this, p);
      return;
    }
    const dmg = Math.max(1, raw * p.taken * this.routes.mods.taken * (this.hasRelic('greed', pid) ? 1.35 : 1) - p.stats.armor);
    p.hp -= dmg;
    p.invuln = 0.75;
    p.hurtT = 0.3;
    this.runStats.hitsTaken++;
    this.runStats.damageTaken += dmg;
    p.run.hitsTaken++;
    p.run.damageTaken += dmg;
    this.noHitT = 0;
    this.shove(p, sx, sy, 260);
    if (this.combo > 0 && !resonates(p, 'perpetual')) {
      this.combo = Math.floor(this.combo / 2);
      this.comboTierIdx = comboTier(this.combo);
    }
    chargeUlt(this, p, ULT_CHARGE.hurt);
    this.events.push({ t: 'hurt', dmg, x: p.x, y: p.y, pid });
    if (p.hp > 0) relicHurt(this, p);

    if (p.hp <= 0) {
      if (p.revivesUsed < p.stats.revives) {
        // Self-revives (Second Wind, Revival) are spent first.
        p.revivesUsed++;
        const lives = SHIPS[p.ship].lives;
        // A ship with nine lives is insured for the last one only.
        const insured = resonates(p, 'insurance') && (!lives || p.revivesUsed === p.stats.revives);
        p.hp = p.stats.maxHp * (insured || lives ? 1 : 0.5);
        if (insured) this.dropPickup('cache', p.x, p.y, 1);
        p.invuln = 2.5;
        this.addRing(p.x, p.y, 420, 0.5, 200, 700, false, '#ffffff', 0, pid);
        for (const b of this.bullets) b.dead = true;
        this.slowmo(0.3, 0.8);
        this.events.push({ t: 'revive', x: p.x, y: p.y, pid });
      } else if (this.coop && this.players.some((q) => q !== p && this.isUp(q))) {
        this.downPlayer(p);
      } else if (!throwEngine(this, p, sx, sy, cause)) {
        this.defeat = { pid, cause };
        this.teamWipe(p);
      }
    }
  }

  private shove(p: PlayerState, sx: number, sy: number, v: number): void {
    const d = hypot(p.x - sx, p.y - sy) || 1;
    p.vx += ((p.x - sx) / d) * v;
    p.vy += ((p.y - sy) / d) * v;
  }

  /** The engine is back in its place, and hot. */
  restart(p: PlayerState, left: number): void {
    this.engine = null;
    this.runStats.catches++;
    p.hp = p.stats.maxHp * (OVERBOARD.hull + OVERBOARD.early * left);
    p.invuln = 2.5;
    this.returnDash(p);
    this.overdriveT = Math.max(this.overdriveT, OVERBOARD.hot);
    this.addRing(p.x, p.y, 420, 0.5, 200, 700, false, '#ffe08a', 0, p.pid);
    for (const b of this.bullets) b.dead = true;
    this.slowmo(0.3, 0.5);
    this.events.push({ t: 'caught', x: p.x, y: p.y, left, pid: p.pid });
  }

  engineCold(p: PlayerState, cause: DamageCause): void {
    this.engine = null;
    this.defeat = { pid: p.pid, cause };
    this.teamWipe(p);
  }

  /** Slow damage that ignores armour and dashes and never knocks the pilot about (trials). */
  leakHull(p: PlayerState, dmg: number): void {
    p.hp -= dmg;
    this.runStats.damageTaken += dmg;
    if (p.hp > 0) return;
    this.defeat = { pid: p.pid, cause: { kind: 'unknown' } };
    this.teamWipe(p);
  }

  /** Slipstream gate: a burst of speed and a dash back. */
  slipstream(p: PlayerState, time: number): void {
    p.slipT = Math.max(p.slipT, time);
    this.returnDash(p);
  }

  /** One dash charge, now. */
  returnDash(p: PlayerState): void {
    if (p.dashCharges >= p.stats.dashCharges) return;
    p.dashRecharge = 0;
    this.settleDashRecharge(p);
  }

  /** Co-op: the pilot becomes a ghost until a teammate revives them. */
  private downPlayer(p: PlayerState): void {
    p.hp = 0;
    p.downed = true;
    p.downs++;
    p.run.downs++;
    p.reviveT = 0;
    p.dashT = 0;
    p.dashBuffer = 0;
    p.vx *= 0.2;
    p.vy *= 0.2;
    this.hitstop = Math.max(this.hitstop, 0.06);
    this.slowmo(0.4, 0.5);
    this.events.push({ t: 'downed', pid: p.pid, x: p.x, y: p.y });
    let up: PlayerState | null = null;
    let nUp = 0;
    for (const q of this.players) {
      if (this.isUp(q)) {
        nUp++;
        up = q;
      }
    }
    if (nUp === 1 && up) this.events.push({ t: 'laststand', pid: up.pid });
  }

  /** Seconds a teammate must stay close to revive this pilot (grows with each down). */
  reviveNeed(p: Player): number {
    return Math.min(REVIVE_TIME_MAX, REVIVE_TIME * (1 + REVIVE_GROWTH * Math.max(0, p.downs - 1)));
  }

  /** A captain who was down is up again. */
  standUp(p: PlayerState): void {
    p.downed = false;
    p.reviveT = 0;
    p.hp = p.stats.maxHp * REVIVE_HP;
    p.invuln = REVIVE_INVULN;
    p.dashCharges = p.stats.dashCharges;
    p.dashRecharge = 0;
  }

  private updateRevives(dt: number): void {
    const r2 = REVIVE_RADIUS * REVIVE_RADIUS;
    for (const p of this.players) {
      if (!p.alive || !p.downed) continue;
      let by = -1;
      for (const q of this.players) {
        if (q === p || !this.isUp(q)) continue;
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        if (dx * dx + dy * dy <= r2) {
          by = q.pid;
          break;
        }
      }
      p.reviveT = by >= 0 ? p.reviveT + dt : Math.max(0, p.reviveT - dt * REVIVE_DECAY);
      if (by >= 0 && p.reviveT >= this.reviveNeed(p)) {
        this.standUp(p);
        // Shove the crowd back so the revived pilot gets a breath.
        this.addRing(p.x, p.y, 220, 0.4, 40, 600, false, '#ffffff', 0, p.pid);
        this.players[by]!.run.revivesGiven++;
        this.events.push({ t: 'revived', pid: p.pid, by, x: p.x, y: p.y });
      }
    }
  }

  /**
   * Largest allowed span of the present players' bounding box (leash), per
   * axis. Returns a shared scratch object: copy the values.
   */
  maxSpan(): Readonly<{ x: number; y: number }> {
    const s = this.spanBuf;
    s.x = 2 * (this.viewHalfW * ZOOM_MAX - LEASH_EDGE);
    s.y = 2 * (this.viewHalfH * ZOOM_MAX - LEASH_EDGE);
    return s;
  }

  /**
   * Co-op leash: keeps the present players' bounding box within the max-zoom
   * view. It blocks a pilot at the edge and never drags anyone else.
   *
   * Each pilot is first clamped against where the others stood before this
   * tick's movement, so a pilot walking away is stopped instead of towing the
   * rest. A second pass against current positions is a safety net for the rare
   * tick where two pilots move apart at once.
   */
  private applyLeash(): void {
    const span = this.maxSpan();
    const sx = span.x;
    const sy = span.y;
    this.leashPass(sx, sy, true);
    this.leashPass(sx, sy, false);
  }

  private leashPass(sx: number, sy: number, before: boolean): void {
    for (const p of this.players) {
      if (!p.alive) continue;
      let oMinX = Infinity;
      let oMaxX = -Infinity;
      let oMinY = Infinity;
      let oMaxY = -Infinity;
      for (const q of this.players) {
        if (q === p || !q.alive) continue;
        const qx = before ? this.preX[q.pid]! : q.x;
        const qy = before ? this.preY[q.pid]! : q.y;
        if (qx < oMinX) oMinX = qx;
        if (qx > oMaxX) oMaxX = qx;
        if (qy < oMinY) oMinY = qy;
        if (qy > oMaxY) oMaxY = qy;
      }
      if (oMinX === Infinity) continue;
      const loX = oMaxX - sx;
      const hiX = oMinX + sx;
      if (loX > hiX) p.x = (loX + hiX) / 2;
      else if (p.x < loX) {
        p.x = loX;
        if (p.vx < 0) p.vx = 0;
      } else if (p.x > hiX) {
        p.x = hiX;
        if (p.vx > 0) p.vx = 0;
      }
      const loY = oMaxY - sy;
      const hiY = oMinY + sy;
      if (loY > hiY) p.y = (loY + hiY) / 2;
      else if (p.y < loY) {
        p.y = loY;
        if (p.vy < 0) p.vy = 0;
      } else if (p.y > hiY) {
        p.y = hiY;
        if (p.vy > 0) p.vy = 0;
      }
    }
  }

  /** Co-op zoom: fit every present pilot, out fast, in slowly, capped at ZOOM_MAX. */
  private updateZoom(dt: number): void {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of this.players) {
      if (!p.alive) continue;
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    if (minX === Infinity) return;
    const wb = this.viewHalfW;
    const hb = this.viewHalfH;
    const hx = (maxX - minX) / 2;
    const hy = (maxY - minY) / 2;
    const zFit = Math.max((hx + CAM_MARGIN) / wb, (hy + CAM_MARGIN) / hb);
    const zTarget = clamp(zFit, 1, ZOOM_MAX);
    this.zoom += (zTarget - this.zoom) * damp(zTarget > this.zoom ? ZOOM_OUT_RATE : ZOOM_IN_RATE, dt);
    // Hard guarantee: a lagging zoom never leaves a pilot outside the view.
    const zNeed = Math.max((hx + LEASH_EDGE) / wb, (hy + LEASH_EDGE) / hb);
    this.zoom = clamp(Math.max(this.zoom, zNeed), 1, ZOOM_MAX);
  }

  /** Ends the run: every pilot is out. */
  private teamWipe(p: PlayerState): void {
    p.hp = 0;
    for (const q of this.players) q.alive = false;
    this.gameOver = true;
    this.events.push({ t: 'death', x: p.x, y: p.y, pid: p.pid });
  }

  heal(amount: number, pid = 0): void {
    const p = this.players[pid]!;
    if (p.downed) return;
    const before = p.hp;
    p.hp = Math.min(p.stats.maxHp, p.hp + amount);
    if (p.hp > before) this.events.push({ t: 'heal', amount: p.hp - before, pid });
  }

  // ───────────────────────────── enemies ─────────────────────────────

  spawnEnemy(kind: EnemyKind, x: number, y: number, elite = false, affixes: readonly AffixId[] = NO_AFFIXES): Enemy | null {
    const def = ENEMIES[kind];
    const isBoss = BOSS_KINDS.has(kind);
    if (!isBoss && this.enemies.length >= this.maxEnemies) return null;
    const d = this.director;
    const t = this.time;
    const { rules } = this.cfg;
    let hp = def.hp * (isBoss ? d.bossHpMult() : d.hpMult(t));
    let r = def.r;
    let speed = def.speed * (isBoss ? 1 : d.speedMult(t));
    let xp = def.xp;
    let score = def.score;
    if (elite) {
      hp *= 6;
      r *= 1.35;
      speed *= 0.9;
      xp *= 8;
      score *= 10;
    }
    if (!isBoss) {
      hp *= this.routes.mods.hull;
      speed *= this.routes.mods.pace;
    }
    if (rules.includes('glass')) hp *= 0.5;
    if (isBoss && kind !== 'facetius' && rules.includes('double')) hp *= RULE.double.hull;
    if (rules.includes('rich')) {
      hp *= 1.3;
      xp *= 2;
    }
    if (!isBoss && rules.includes('giants')) {
      hp *= 2.5;
      r *= 1.4;
      xp *= 2;
      score *= 2;
    }
    if (rules.includes('hyper')) speed *= 1.2;
    if (this.cfg.hardMode) {
      hp *= 1.4;
      speed *= 1.12;
    }
    const e: Enemy = {
      id: this.nextId++,
      kind,
      x,
      y,
      kx: 0,
      ky: 0,
      r,
      hp,
      maxHp: hp,
      speed,
      damage: def.damage * d.dmgMult(t) * (this.cfg.hardMode ? 1.25 : 1),
      xp,
      score,
      mass: def.mass * (elite ? 3 : 1),
      elite,
      boss: isBoss,
      flash: 0,
      angle: 0,
      spin: (this.rng.next() - 0.5) * 2,
      state: 0,
      stateT: this.rng.range(0.5, 2),
      aimX: 0,
      aimY: 0,
      fireT: this.rng.range(1, 2.5),
      summonT: 6,
      // -1 in co-op: no current target yet, so the first pick is the nearest pilot.
      tgt: this.coop ? -1 : 0,
      orbitHitT: new Array<number>(this.players.length).fill(-99),
      wakeHitT: new Array<number>(this.players.length).fill(-99),
      chillT: 0,
      dashHitId: new Array<number>(this.players.length).fill(-1),
      spawnT: isBoss ? 0.8 : 0.35,
      dead: false,
      affixes: NO_AFFIXES,
      ward: 0,
      wardMax: 0,
      hoard: 0,
      heat: 0,
      mate: -1,
      poem: null,
      parade: 0,
    };
    this.enemies.push(e);
    if (isBoss) {
      this.boss = e;
    }
    if (elite) {
      if (affixes.length > 0) applyAffixes(this, e, affixes);
      this.events.push({ t: 'elite', x, y, affixes });
    }
    return e;
  }

  /** Rolls damage with the owner's damage and crit stats. */
  rollDamage(base: number, owner = 0): [number, boolean] {
    const p = this.players[owner]!;
    const st = p.stats;
    let dmg = base * st.damage * this.routes.mods.dealt * relicDamage(this, p) * this.rng.range(0.92, 1.08);
    const crit = this.rng.chance(st.crit);
    if (crit) dmg *= st.critMult;
    return [dmg, crit];
  }

  /** Applies damage and knockback. (dx, dy) is the knockback direction (unit). `owner` gets the credit. */
  damageEnemy(
    e: Enemy,
    dmg: number,
    crit: boolean,
    dx: number,
    dy: number,
    knock: number,
    viaDash = false,
    owner = 0,
  ): void {
    if (e.dead) return;
    const p = this.players[owner]!;
    // Domes stop shots, not ships: a dash goes straight through.
    const covered = !viaDash && this.parasols.length > 0 && sheltered(this, e);
    if (covered) dmg *= PARASOL.through;
    if (this.mates.length > 0) dmg *= pointedAt(this, e);
    if (e.kind === 'facetius' && e.state === 2) dmg *= READING.sulkDamage;
    if (e.boss) {
      const room = Math.max(0, e.maxHp * BOSS_ARMOUR.room - e.heat);
      if (dmg > room) dmg = room + (dmg - room) * BOSS_ARMOUR.leak;
      e.heat += dmg;
    }
    if (e.ward > 0) {
      const through = soakWard(this, e, dmg, viaDash);
      p.run.damage += Math.max(0, dmg - through);
      if (through <= 0) {
        this.events.push({ t: 'hit', x: e.x, y: e.y - e.r, dmg, crit, ward: true });
        return;
      }
      dmg = through;
    }
    p.run.damage += Math.min(dmg, Math.max(0, e.hp));
    e.hp -= dmg;
    e.flash = 0.08;
    if (knock > 0) {
      const k = knock / e.mass;
      e.kx += dx * k;
      e.ky += dy * k;
    }
    this.events.push(covered ? { t: 'hit', x: e.x, y: e.y - e.r, dmg, crit, ward: true } : { t: 'hit', x: e.x, y: e.y - e.r, dmg, crit });
    if ((e.kind === 'courier' || e.kind === 'magpie') && e.hp > 0) this.shakeLoose(e, e.hp + dmg);
    const executed = e.hp > 0 && !e.boss && e.hp < e.maxHp * 0.12 && this.hasRelic('exec', owner);
    if (e.hp <= 0 || executed) this.killEnemy(e, viaDash, owner, crit, executed);
  }

  /** Thieves spill shards and a core for every sixth of their hull they lose. `before` = hull before the hit. */
  private shakeLoose(e: Enemy, before: number): void {
    const lost = Math.ceil((before * 6) / e.maxHp) - Math.ceil((e.hp * 6) / e.maxHp);
    for (let n = 0; n < lost; n++) {
      this.dropPickup('core', e.x, e.y, 1);
      for (let i = 0; i < 3; i++) this.dropXp(e.x, e.y, this.xpNext * 0.02);
    }
  }

  killEnemy(e: Enemy, viaDash = false, owner = 0, crit = false, executed = false): void {
    if (e.dead) return;
    e.dead = true;
    e.hp = Math.min(e.hp, 0);
    const def = ENEMIES[e.kind];
    const killer = this.players[owner]!;
    this.runStats.kills++;
    this.runStats.felled[e.kind] = (this.runStats.felled[e.kind] ?? 0) + 1;
    killer.run.kills++;
    if (viaDash) {
      this.runStats.dashKills++;
      killer.run.dashKills++;
    }
    chargeForKill(this, killer, e);
    this.addCombo(1);
    const points = Math.round(e.score * comboMult(this.combo) * this.scoreMult() * this.routes.mods.score);
    this.addScore(points);

    this.dropXp(e.x, e.y, e.xp);
    if (e.parade > 0) this.parades.fell(this, e, owner);

    if (e.boss) {
      this.runStats.bossesKilled.push(e.kind);
      if (this.boss === e) this.boss = this.enemies.find((x) => x.boss && !x.dead) ?? null;
      if (!this.boss) this.routes.captainDown();
      for (let i = 0; i < 10; i++) this.dropXp(e.x + this.rng.range(-60, 60), e.y + this.rng.range(-60, 60), e.xp / 10);
      const cores = (this.hasRelic('bounty', owner) ? 50 : 25) * (e.kind === 'facetius' ? 4 : 1);
      for (let i = 0; i < 5; i++) this.dropPickup('core', e.x, e.y, cores / 5);
      // Bosses are team milestones: one cache and one heart per pilot.
      for (let i = 0; i < this.players.length; i++) {
        this.dropPickup('cache', e.x, e.y, 1);
        this.dropPickup('heart', e.x, e.y, 40);
      }
      this.hitstop = Math.max(this.hitstop, 0.12);
      this.slowmo(0.25, 1.2);
      for (const b of this.bullets) b.dead = true;
      // Everything the Magpie swallowed, with interest.
      if (e.hoard > 0) for (let i = 0; i < 16; i++) this.dropXp(e.x, e.y, (e.hoard * MAGPIE.interest) / 16);
      this.events.push({ t: 'bossdead', x: e.x, y: e.y, name: def.name });
      if (this.hasBell(e)) {
        // A second cache each for the trouble, and then somebody rings it.
        this.bellBack = true;
        for (let i = 0; i < this.players.length; i++) this.dropPickup('cache', e.x, e.y, 1);
        this.ringing = { left: BELL_RINGS_IN, pid: owner, x: e.x, y: e.y, name: def.name };
      }
    } else if (e.elite) {
      this.runStats.elites++;
      for (const id of e.affixes) if (!this.runStats.twists.includes(id)) this.runStats.twists.push(id);
      this.dropPickup('cache', e.x, e.y, 1);
      const cores = this.hasRelic('bounty', owner) ? 6 : 3;
      this.dropPickup('core', e.x, e.y, cores);
      this.hitstop = Math.max(this.hitstop, 0.05);
      affixDeath(this, e, owner);
    } else if (e.kind === 'courier') {
      this.runStats.couriers++;
      this.signals.courierDown(e.id);
      this.dropPickup('cache', e.x, e.y, 1);
      for (let i = 0; i < 4; i++) this.dropPickup('core', e.x, e.y, 2);
      for (let i = 0; i < 8; i++) this.dropXp(e.x, e.y, (this.xpNext * 0.35) / 8);
      this.hitstop = Math.max(this.hitstop, 0.08);
      this.slowmo(0.4, 0.35);
    } else {
      const luck = killer.stats.luck;
      const roll = this.rng.next();
      if (roll < 0.009 * luck) this.dropPickup('heart', e.x, e.y, 25);
      else if (roll < 0.0125 * luck) this.dropPickup('magnet', e.x, e.y, 1);
      else if (roll < 0.015 * luck) this.dropPickup('bomb', e.x, e.y, 1);
    }

    if (e.kind === 'splitter') {
      const n = e.elite ? 4 : 2;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + this.rng.next();
        const child = this.spawnEnemy('splitling', e.x + cos(a) * 12, e.y + sin(a) * 12);
        if (child) {
          child.kx = cos(a) * 220;
          child.ky = sin(a) * 220;
          child.spawnT = 0;
        }
      }
    }

    if (this.popping && !e.boss && this.sparks.length < RULE.popcorn.most) {
      const { delay, radius, damage, color } = RULE.popcorn;
      this.sparks.push({ x: e.x, y: e.y, t: delay, r: radius + e.r, damage: e.maxHp * damage, color, owner });
    }
    specialistDeath(this, e, owner);
    relicKill(this, killer, e, crit, executed);
    if (e.boss || e.elite) relicBigKill(this);

    this.events.push({
      t: 'kill',
      x: e.x,
      y: e.y,
      color: def.color,
      r: e.r,
      elite: e.elite,
      boss: e.boss,
      score: points,
      dash: viaDash,
      pid: owner,
      kind: e.kind,
      angle: e.angle,
      kx: e.kx,
      ky: e.ky,
    });
  }

  nearestEnemy(x: number, y: number, maxDist: number, exclude?: ReadonlySet<number>): Enemy | null {
    let best: Enemy | null = null;
    let bestD = maxDist * maxDist;
    for (const e of this.enemies) {
      if (e.dead || (exclude && exclude.has(e.id))) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  /**
   * A point just outside the visible area, biased toward where the team is
   * heading. Returns a shared scratch object: copy the values.
   */
  spawnPoint(margin = 70): Readonly<{ x: number; y: number }> {
    const center = this.teamCenter();
    const cx = center.x;
    const cy = center.y;
    const vel = this.teamVelocity();
    const vx = vel.x;
    const vy = vel.y;
    const rng = this.posRng;
    const hw = this.effHalfW();
    const hh = this.effHalfH();
    const speed = hypot(vx, vy);
    const tries = this.coop ? SPAWN_RETRIES + 1 : 1;
    let px = cx;
    let py = cy;
    for (let attempt = 0; attempt < tries; attempt++) {
      let a = rng.next() * TAU;
      if (speed > 40 && rng.chance(0.35)) {
        a = atan2(vy, vx) + rng.range(-0.9, 0.9);
      }
      const c = cos(a);
      const s = sin(a);
      const edge = Math.min(Math.abs(c) > 1e-6 ? hw / Math.abs(c) : Infinity, Math.abs(s) > 1e-6 ? hh / Math.abs(s) : Infinity);
      const d = edge + margin;
      px = cx + c * d;
      py = cy + s * d;
      // Co-op: a point just off a spread team's view can sit on an edge pilot; try again.
      if (!this.coop || this.clearOfPlayers(px, py, SPAWN_CLEARANCE)) break;
    }
    const pt = this.spawnBuf;
    pt.x = px;
    pt.y = py;
    return pt;
  }

  /**
   * Distance along the ray from (cx, cy) at angle `a`, starting at `r`, where a
   * spawn keeps SPAWN_CLEARANCE from every active pilot. Co-op only: used by
   * surge rings and boss entries, which are placed around the team centre and
   * could otherwise land on a pilot at the edge of a spread team. Draws no rng.
   */
  clearRadius(cx: number, cy: number, a: number, r: number): number {
    if (!this.coop) return r;
    const c = cos(a);
    const s = sin(a);
    const c2 = SPAWN_CLEARANCE * SPAWN_CLEARANCE;
    // A pilot whose clearance disc covers the point pushes it outward past the
    // disc. A push can land in another pilot's disc, so repeat (at most once per
    // pilot). Pilots stay inside the zoomed view, so the result stays well
    // within the enemy recycle distance.
    for (let pass = 0; pass < this.players.length; pass++) {
      let moved = false;
      for (const p of this.players) {
        if (!this.isUp(p)) continue;
        const dx = p.x - cx;
        const dy = p.y - cy;
        const along = dx * c + dy * s;
        const perp2 = dx * dx + dy * dy - along * along;
        if (perp2 >= c2) continue;
        const half = Math.sqrt(c2 - perp2);
        // The ray is inside this pilot's disc between along-half and along+half.
        if (r > along - half && r < along + half) {
          r = along + half + 1;
          moved = true;
        }
      }
      if (!moved) break;
    }
    return r;
  }

  /** True if no active pilot is within `dist` of (x, y). */
  clearOfPlayers(x: number, y: number, dist: number): boolean {
    const d2 = dist * dist;
    for (const p of this.players) {
      if (!this.isUp(p)) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      if (dx * dx + dy * dy < d2) return false;
    }
    return true;
  }

  fireBullet(x: number, y: number, angle: number, speed: number, damage: number, r = 6): void {
    let sp = speed * this.routes.mods.shots;
    if (this.teamHasRelic('chrono')) sp *= 0.8;
    if (this.cfg.rules.includes('hyper')) sp *= 1.2;
    this.bullets.push({
      x,
      y,
      vx: cos(angle) * sp,
      vy: sin(angle) * sp,
      r,
      damage: damage * this.director.dmgMult(this.time) * (this.cfg.hardMode ? 1.25 : 1),
      life: 6,
      grazed: false,
      shaved: false,
      dead: false,
    });
  }

  // ───────────────────────────── projectiles & effects ─────────────────────────────

  addRing(
    x: number,
    y: number,
    maxRadius: number,
    duration: number,
    damage: number,
    knock: number,
    follow: boolean,
    color: string,
    delay = 0,
    owner = 0,
  ): Ring {
    const ring: Ring = {
      id: this.nextFxId++,
      x,
      y,
      radius: 0,
      maxRadius,
      t: -delay,
      duration,
      damage,
      knock,
      follow,
      hit: new Set(),
      color,
      hurtsPlayer: false,
      owner,
    };
    this.rings.push(ring);
    if (delay <= 0) this.events.push({ t: 'ring', x, y, r: maxRadius, color });
    return ring;
  }

  addHazard(h: Omit<Hazard, 'fuseMax'>): void {
    this.hazards.push({ ...h, fuseMax: h.fuse });
  }

  private updateHazards(dt: number): void {
    if (this.hazards.length === 0) return;
    // Blasts can kill a Volatile elite and add a hazard: only this tick's list is walked.
    const due: Hazard[] = [];
    for (const h of this.hazards) {
      h.fuse -= dt;
      if (h.fuse <= 0) due.push(h);
    }
    if (due.length === 0) return;
    this.hazards = this.hazards.filter((h) => h.fuse > 0);
    for (const h of due) this.detonate(h);
  }

  private detonate(h: Hazard): void {
    this.events.push({ t: 'blast', kind: h.kind, x: h.x, y: h.y, r: h.r });
    const buf = this.queryBuf;
    const n = this.grid.query(h.x, h.y, h.r + 64, buf);
    const hits: Enemy[] = [];
    for (let k = 0; k < n; k++) {
      const e = this.enemies[buf[k]!]!;
      if (!e.dead && hypot(e.x - h.x, e.y - h.y) <= h.r + e.r) hits.push(e);
    }
    for (const e of hits) {
      const d = hypot(e.x - h.x, e.y - h.y) || 1;
      this.damageEnemy(e, h.damage * (e.boss ? 0.5 : 1), false, (e.x - h.x) / d, (e.y - h.y) / d, 260, false, h.owner);
    }
    for (const p of this.players) {
      if (!this.isUp(p) || hypot(p.x - h.x, p.y - h.y) > h.r + p.r * 0.5) continue;
      if (this.isPlayerInvulnerable(p.pid)) continue;
      if (h.kind === 'meteor') this.signals.struck();
      this.hurtPlayer(h.hurt * (1 + this.age / 600), h.x, h.y, p.pid, { kind: 'blast', hazard: h.kind });
    }
  }

  newFxId(): number {
    return this.nextFxId++;
  }

  private updateProjectiles(dt: number): void {
    const buf = this.queryBuf;
    for (const pr of this.projectiles) {
      if (pr.dead) continue;
      if (pr.kind === 'missile') {
        let target: Enemy | null = null;
        if (pr.targetId >= 0) {
          for (const e of this.enemies) {
            if (e.id === pr.targetId) {
              target = e.dead ? null : e;
              break;
            }
          }
        }
        if (!target) {
          target = this.nearestEnemy(pr.x, pr.y, 500);
          pr.targetId = target ? target.id : -1;
        }
        if (target) {
          const desired = atan2(target.y - pr.y, target.x - pr.x);
          const cur = atan2(pr.vy, pr.vx);
          let diff = desired - cur;
          while (diff > Math.PI) diff -= TAU;
          while (diff < -Math.PI) diff += TAU;
          const turn = Math.max(-pr.turn * dt, Math.min(pr.turn * dt, diff));
          const na = cur + turn;
          pr.vx = cos(na) * pr.speed;
          pr.vy = sin(na) * pr.speed;
        }
      }
      if (pr.kind === 'disc') {
        steerDisc(this, pr, dt);
        if (pr.dead) continue;
      }
      if (pr.bite !== undefined) swim(this, pr, dt);
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.life -= dt;
      if (pr.life <= 0) {
        if (pr.kind === 'missile') this.explode(pr.x, pr.y, pr.splash, pr.damage * 0.6, '#ffb3f0', -1, pr.owner);
        if (pr.sparks) popSparks(this, pr, -1);
        if (pr.parcel) openParcel(this, pr);
        pr.dead = true;
        continue;
      }
      const n = this.grid.query(pr.x, pr.y, pr.r + 64, buf);
      for (let k = 0; k < n; k++) {
        const e = this.enemies[buf[k]!]!;
        if (e.dead || pr.hits.includes(e.id)) continue;
        const dx = e.x - pr.x;
        const dy = e.y - pr.y;
        const rr = e.r + pr.r;
        if (dx * dx + dy * dy > rr * rr) continue;
        if (pr.kind === 'missile') {
          const game = !pr.biggame ? 1 : e.boss ? REFIT.bigGame.boss : e.elite ? REFIT.bigGame.elite : 1;
          const [dmg, crit] = this.rollDamage(pr.damage * game, pr.owner);
          this.damageEnemy(e, dmg, crit, pr.vx / pr.speed, pr.vy / pr.speed, 120, false, pr.owner);
          this.explode(pr.x, pr.y, pr.splash, pr.damage * 0.6, '#ffb3f0', e.id, pr.owner);
          if (pr.sparks) popSparks(this, pr, e.id);
          if (pr.parcel) openParcel(this, pr);
          pr.dead = true;
          break;
        }
        const [dmg, crit] = this.rollDamage(e.boss ? pr.damage * (pr.bossMult ?? 1) : pr.damage, pr.owner);
        const sp = hypot(pr.vx, pr.vy) || 1;
        // Sparks sting; they do not shove a crowd out of everyone else's reach.
        this.damageEnemy(e, dmg, crit, pr.vx / sp, pr.vy / sp, pr.weapon === 'seeker' ? 15 : 90, false, pr.owner);
        pr.hits.push(e.id);
        if (pr.bite !== undefined) pr.bite = FUSION.shoal.again;
        if (pr.kind === 'disc') growDisc(this, pr);
        pr.pierce--;
        if (pr.pierce < 0) {
          if (pr.bounce) bankShot(this, pr);
          else pr.dead = true;
          break;
        }
      }
    }
  }

  /** Area damage. `base` is pre-crit damage before the global damage multiplier. */
  explode(x: number, y: number, radius: number, base: number, color: string, skipId = -1, owner = 0): void {
    const buf = this.queryBuf;
    const n = this.grid.query(x, y, radius + 64, buf);
    const hits: Enemy[] = [];
    for (let k = 0; k < n; k++) {
      const e = this.enemies[buf[k]!]!;
      if (e.dead || e.id === skipId) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const rr = radius + e.r;
      if (dx * dx + dy * dy <= rr * rr) hits.push(e);
    }
    for (const e of hits) {
      const d = hypot(e.x - x, e.y - y) || 1;
      const [dmg, crit] = this.rollDamage(base, owner);
      this.damageEnemy(e, dmg, crit, (e.x - x) / d, (e.y - y) / d, 160, false, owner);
    }
    this.events.push({ t: 'explode', x, y, r: radius, color });
  }

  private updateRings(dt: number): void {
    const buf = this.queryBuf;
    for (const ring of this.rings) {
      ring.t += dt;
      if (ring.t < 0) continue;
      if (ring.t - dt < 0) this.events.push({ t: 'ring', x: ring.x, y: ring.y, r: ring.maxRadius, color: ring.color });
      if (ring.follow) {
        const p = this.players[ring.owner]!;
        ring.x = p.x;
        ring.y = p.y;
      }
      const k = Math.min(1, ring.t / ring.duration);
      ring.radius = ring.maxRadius * ease.outCubic(k);
      const n = this.grid.query(ring.x, ring.y, ring.radius + 64, buf);
      const victims: Enemy[] = [];
      for (let j = 0; j < n; j++) {
        const e = this.enemies[buf[j]!]!;
        if (e.dead || ring.hit.has(e.id)) continue;
        const dx = e.x - ring.x;
        const dy = e.y - ring.y;
        const rr = ring.radius + e.r;
        if (dx * dx + dy * dy <= rr * rr) victims.push(e);
      }
      for (const e of victims) {
        ring.hit.add(e.id);
        const d = hypot(e.x - ring.x, e.y - ring.y) || 1;
        const [dmg, crit] = this.rollDamage(ring.damage, ring.owner);
        this.damageEnemy(e, dmg, crit, (e.x - ring.x) / d, (e.y - ring.y) / d, ring.knock, false, ring.owner);
        if (ring.cold) chill(e, REFIT.coldFor);
      }
      if (ring.undertow) {
        for (const pk of this.pickups) {
          if (pk.kind !== 'xp' || pk.magnetized || hypot(pk.x - ring.x, pk.y - ring.y) > ring.radius) continue;
          pk.magnetized = true;
          pk.owner = ring.owner;
        }
      }
      if (ring.ends && ring.t >= ring.duration) {
        breakWave(this, ring);
        ring.ends = undefined;
      }
    }
    this.rings = this.rings.filter((r) => r.t < r.duration + 0.25);
  }

  private updateMines(dt: number): void {
    const buf = this.queryBuf;
    for (const m of this.mines) {
      if (m.dead) continue;
      m.armT -= dt;
      m.life -= dt;
      if (m.triggered) {
        m.pullT -= dt;
        if (m.pull) {
          const pullR = m.radius * 1.3;
          const n = this.grid.query(m.x, m.y, pullR + 64, buf);
          for (let k = 0; k < n; k++) {
            const e = this.enemies[buf[k]!]!;
            if (e.dead || e.boss) continue;
            const dx = m.x - e.x;
            const dy = m.y - e.y;
            const d = hypot(dx, dy);
            if (d > pullR || d < 4) continue;
            const f = (420 / e.mass) * dt;
            e.x += (dx / d) * Math.min(f, d - 4);
            e.y += (dy / d) * Math.min(f, d - 4);
          }
        }
        if (m.pullT <= 0) {
          this.explode(m.x, m.y, m.radius, m.damage, '#b4ff6a', -1, m.owner);
          if (m.scorches) scorch(this, m);
          m.dead = true;
        }
        continue;
      }
      if (m.life <= 0) {
        m.triggered = true;
        m.pullT = m.pull ? 0.6 : 0;
        continue;
      }
      if (m.armT > 0) continue;
      if (m.crawls) crawl(this, m, dt);
      const trigger = 36;
      const n = this.grid.query(m.x, m.y, trigger + 64, buf);
      for (let k = 0; k < n; k++) {
        const e = this.enemies[buf[k]!]!;
        if (e.dead) continue;
        const rr = trigger + e.r;
        const dx = e.x - m.x;
        const dy = e.y - m.y;
        if (dx * dx + dy * dy <= rr * rr) {
          m.triggered = true;
          m.pullT = m.pull ? 0.9 : 0.05;
          break;
        }
      }
    }
    this.mines = this.mines.filter((m) => !m.dead);
  }

  private updateBeams(dt: number): void {
    const buf = this.queryBuf;
    for (const b of this.beams) {
      b.t += dt;
      // A second take waits for its cue.
      if (b.t < 0) continue;
      if (b.sweep) b.angle += b.sweep * dt;
      if (b.evolved) {
        const p = this.players[b.owner]!;
        b.angle += 2.6 * dt;
        b.x = p.x;
        b.y = p.y;
      }
      if (b.t > b.duration) continue;
      const cx = b.x + (cos(b.angle) * b.length) / 2;
      const cy = b.y + (sin(b.angle) * b.length) / 2;
      const n = this.grid.query(cx, cy, b.length / 2 + 64, buf);
      const ux = cos(b.angle);
      const uy = sin(b.angle);
      const victims: Enemy[] = [];
      for (let k = 0; k < n; k++) {
        const e = this.enemies[buf[k]!]!;
        if (e.dead || b.hit.has(e.id)) continue;
        const rx = e.x - b.x;
        const ry = e.y - b.y;
        const along = rx * ux + ry * uy;
        if (along < -e.r || along > b.length + e.r) continue;
        const perp = Math.abs(rx * uy - ry * ux);
        if (perp <= b.width / 2 + e.r) victims.push(e);
      }
      for (const e of victims) {
        b.hit.add(e.id);
        const [dmg, crit] = this.rollDamage(b.damage, b.owner);
        this.damageEnemy(e, dmg, crit, ux, uy, 140, false, b.owner);
      }
    }
    this.beams = this.beams.filter((b) => b.t < b.duration + 0.2);
  }

  private updateBullets(dt: number): void {
    const center = this.teamCenter();
    const cx = center.x;
    const cy = center.y;
    const limit = Math.max(this.effHalfW(), this.effHalfH()) * 2 + 200;
    for (const b of this.bullets) {
      if (b.dead) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || Math.abs(b.x - cx) > limit || Math.abs(b.y - cy) > limit) {
        b.dead = true;
        continue;
      }
      for (const p of this.players) {
        if (!this.isUp(p)) continue;
        const dx = b.x - p.x;
        const dy = b.y - p.y;
        const rr = b.r + p.r * (p.dashT > 0 ? 1.4 : 0.75);
        const d2 = dx * dx + dy * dy;
        if (d2 > rr * rr) {
          // Paid on the way out, once it can no longer hit.
          if (!b.shaved && d2 < (rr + SHAVE.reach) * (rr + SHAVE.reach) && dx * b.vx + dy * b.vy > 0 && p.dashT <= 0 && p.invuln <= 0) this.closeShave(p, b);
          continue;
        }
        if (p.dashT > 0) {
          if (!b.grazed) {
            b.grazed = true;
            this.perfectDash(p);
          }
        } else if (p.invuln <= 0) {
          this.hurtPlayer(b.damage, b.x, b.y, p.pid, { kind: 'projectile' });
          b.dead = true;
          break;
        }
      }
    }
  }

  // ───────────────────────────── pickups ─────────────────────────────

  dropXp(x: number, y: number, value: number): void {
    if (value <= 0 || this.trial) return;
    if (this.pickups.length >= MAX_PICKUPS) {
      // Merge into a nearby gem to keep entity counts bounded.
      let best: Pickup | null = null;
      let bestD = Infinity;
      for (const pk of this.pickups) {
        if (pk.kind !== 'xp' || pk.dead) continue;
        const d = Math.abs(pk.x - x) + Math.abs(pk.y - y);
        if (d < bestD) {
          bestD = d;
          best = pk;
        }
      }
      if (best) {
        best.value += value;
        return;
      }
    }
    this.dropPickup('xp', x, y, value);
  }

  dropPickup(kind: PickupKind, x: number, y: number, value: number): void {
    // Trials have no loot: no luck, no levels.
    if (this.trial) return;
    const a = this.rng.next() * TAU;
    const sp = kind === 'xp' ? this.rng.range(20, 90) : this.rng.range(80, 160);
    this.pickups.push({
      kind,
      x,
      y,
      vx: cos(a) * sp,
      vy: sin(a) * sp,
      value,
      magnetized: false,
      age: 0,
      dead: false,
      owner: -1,
    });
  }

  magnetizeAll(): void {
    for (const pk of this.pickups) {
      if (pk.kind === 'xp' || pk.kind === 'core') {
        pk.magnetized = true;
        pk.owner = -1;
      }
    }
  }

  private updatePickups(dt: number): void {
    if (!this.coop) this.updatePickupsSolo(dt);
    else this.updatePickupsCoop(dt);
  }

  /**
   * Co-op pickups: each flies to the nearest active pilot whose magnet reaches
   * it (that pilot becomes its owner), and is collected by the nearest active
   * pilot that touches it. A downed owner releases it to the nearest pilot.
   */
  private updatePickupsCoop(dt: number): void {
    const fr = damp(5, dt);
    const players = this.players;
    for (const pk of this.pickups) {
      if (pk.dead) continue;
      pk.age += dt;
      const wide = pk.kind === 'xp' || pk.kind === 'core';
      // One pass over the pilots, on squared pre-move distances: the nearest
      // pilot with this pickup in magnet range, the nearest active pilot, and
      // the nearest pilot close enough to collect it.
      let q: PlayerState | null = null;
      let qD2 = Infinity;
      let near: PlayerState | null = null;
      let nearD2 = Infinity;
      let collector: PlayerState | null = null;
      let collectD2 = Infinity;
      for (const p of players) {
        if (!this.isUp(p)) continue;
        const dx = p.x - pk.x;
        const dy = p.y - pk.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < nearD2) {
          nearD2 = d2;
          near = p;
        }
        const radius = wide ? p.stats.magnet : Math.min(p.stats.magnet, 60);
        if (d2 < radius * radius && d2 < qD2) {
          qD2 = d2;
          q = p;
        }
        const cr = p.r + 12;
        if (d2 < cr * cr && d2 < collectD2) {
          collectD2 = d2;
          collector = p;
        }
      }

      let target: PlayerState | null = null;
      const owner = pk.owner >= 0 ? players[pk.owner] : undefined;
      if (pk.magnetized && owner && this.isUp(owner)) {
        target = owner;
      } else if (q && pk.age > 0.15) {
        pk.magnetized = true;
        pk.owner = q.pid;
        target = q;
      } else if (pk.magnetized) {
        target = near;
        pk.owner = near ? near.pid : -1;
      }

      if (target) {
        const dx = target.x - pk.x;
        const dy = target.y - pk.y;
        const d = hypot(dx, dy) || 1;
        const radius = wide ? target.stats.magnet : Math.min(target.stats.magnet, 60);
        const speed = Math.min(1400, 260 + pk.age * 900 + (radius / d) * 60);
        pk.vx = (dx / d) * speed;
        pk.vy = (dy / d) * speed;
      } else {
        pk.vx -= pk.vx * fr;
        pk.vy -= pk.vy * fr;
      }
      pk.x += pk.vx * dt;
      pk.y += pk.vy * dt;
      if (collector) {
        pk.dead = true;
        this.collect(pk, collector.pid);
      }
    }
  }

  /** The original single-player routine, kept verbatim (it also magnetizes on the death tick). */
  private updatePickupsSolo(dt: number): void {
    const p = this.players[0]!;
    const magnet = p.stats.magnet;
    const fr = damp(5, dt);
    for (const pk of this.pickups) {
      if (pk.dead) continue;
      pk.age += dt;
      const dx = p.x - pk.x;
      const dy = p.y - pk.y;
      const d = hypot(dx, dy) || 1;
      const radius = pk.kind === 'xp' || pk.kind === 'core' ? magnet : Math.min(magnet, 60);
      if (!pk.magnetized && d < radius && pk.age > 0.15) pk.magnetized = true;
      if (pk.magnetized && p.alive) {
        const speed = Math.min(1400, 260 + pk.age * 900 + (radius / d) * 60);
        pk.vx = (dx / d) * speed;
        pk.vy = (dy / d) * speed;
      } else {
        pk.vx -= pk.vx * fr;
        pk.vy -= pk.vy * fr;
      }
      pk.x += pk.vx * dt;
      pk.y += pk.vy * dt;
      if (p.alive && d < p.r + 12) {
        pk.dead = true;
        this.collect(pk, 0);
      }
    }
  }

  private collect(pk: Pickup, pid: number): void {
    const p = this.players[pid]!;
    switch (pk.kind) {
      case 'xp':
        this.runStats.gems++;
        p.run.gems++;
        this.addXp(pk.value, pid);
        break;
      case 'heart':
        this.heal(pk.value * (this.cfg.storm >= STORM.rations ? STORM.hearts : 1), pid);
        break;
      case 'magnet':
        this.magnetizeAll();
        this.events.push({ t: 'magnet' });
        break;
      case 'bomb':
        this.bomb(pid);
        break;
      case 'core':
        this.runStats.coresCollected += pk.value * this.routes.mods.cores;
        break;
      case 'cache':
        p.cacheHaul = rollCache(this, p);
        p.pendingCaches += p.cacheHaul;
        this.runStats.bestHaul = Math.max(this.runStats.bestHaul, p.cacheHaul);
        if (p.cacheHaul > 1) this.events.push({ t: 'jackpot', n: p.cacheHaul, x: p.x, y: p.y, pid });
        break;
    }
    this.events.push({ t: 'pickup', kind: pk.kind, value: pk.value, pid });
  }

  /** Whether this is the captain with the ship's bell on their hull. */
  hasBell({ kind }: { kind: EnemyKind }): boolean {
    return !this.bellBack && kind === this.cfg.bell;
  }

  /** Nothing small stays in one piece this close to a ship's bell. */
  private ringBell({ pid, x, y, name }: NonNullable<World['ringing']>): void {
    this.ringing = null;
    this.sweepScreen(pid);
    this.events.push({ t: 'bell', x, y, name });
  }

  /** Clears the (zoomed) screen around the team centre. `pid` gets the credit. */
  bomb(pid = 0): void {
    const { x, y } = this.sweepScreen(pid);
    this.events.push({ t: 'bomb', x, y });
  }

  private sweepScreen(pid: number): { x: number; y: number } {
    const c = this.teamCenter();
    const cx = c.x;
    const cy = c.y;
    const hw = this.effHalfW() + 40;
    const hh = this.effHalfH() + 40;
    for (const e of this.enemies) {
      if (e.dead || Math.abs(e.x - cx) > hw || Math.abs(e.y - cy) > hh) continue;
      const d = hypot(e.x - cx, e.y - cy) || 1;
      const dmg = e.boss || e.elite ? e.maxHp * 0.1 : e.hp + 1;
      this.damageEnemy(e, dmg, false, (e.x - cx) / d, (e.y - cy) / d, 300, false, pid);
    }
    for (const b of this.bullets) b.dead = true;
    this.hitstop = Math.max(this.hitstop, 0.08);
    return c;
  }

  /** Team XP; the collector's xpGain applies. */
  addXp(amount: number, pid = 0): void {
    this.xp += amount * this.players[pid]!.stats.xpGain * this.routes.mods.xp;
    while (this.xp >= this.xpNext) {
      this.xp -= this.xpNext;
      this.levelUp();
    }
  }

  private xpNeed(level: number): number {
    return Math.round(xpForLevel(level) * this.scaling.xpReq * (this.pace > 1 && this.cfg.players.length > 1 ? RULE.coffee.squad.xp : 1));
  }

  private levelUp(): void {
    this.level++;
    this.xpNext = this.xpNeed(this.level);
    this.pendingLevelUps++;
    this.events.push({ t: 'levelup', level: this.level });
  }

  /** Levels for something other than shards. */
  promote(levels: number): void {
    for (let i = 0; i < levels; i++) this.levelUp();
  }

  /** The last captain of the row is down: whoever is left on the field goes with them. */
  finishRow(): void {
    this.victory = true;
    this.events.push({ t: 'victory' });
    for (const b of this.bullets) b.dead = true;
    for (const h of this.hazards) h.hurt = 0;
    if (this.engine) {
      // It was still out there. Somebody hands it in at the stage door.
      const p = this.players[0]!;
      this.engine = null;
      p.hp = p.stats.maxHp * OVERBOARD.hull;
    }
    const c = this.teamCenter();
    this.events.push({ t: 'ring', x: c.x, y: c.y, r: ROW.sweep, color: '#ffd86b' });
  }

  addScore(points: number): void {
    this.score += points;
    if (!this.newBestAnnounced && this.bestScore > 0 && this.score > this.bestScore) {
      this.newBestAnnounced = true;
      this.events.push({ t: 'newbest' });
    }
  }

  // ───────────────────────────── combo ─────────────────────────────

  addCombo(n: number): void {
    for (let i = 0; i < n; i++) {
      this.combo++;
      const m = milestoneAt(this.combo);
      if (m) this.triggerMilestone(m);
    }
    this.comboTimer = this.comboWindow();
    if (this.combo > this.runStats.maxCombo) this.runStats.maxCombo = this.combo;
    const tier = comboTier(this.combo);
    if (tier > this.comboTierIdx) this.events.push({ t: 'combo', tier, mult: comboMult(this.combo) });
    this.comboTierIdx = tier;
  }

  private triggerMilestone(name: 'MAGNET PULSE' | 'NOVA BURST' | 'OVERDRIVE'): void {
    if (name === 'MAGNET PULSE') this.magnetizeAll();
    else if (name === 'NOVA BURST') {
      // One ring per active pilot (solo: always the one pilot, exactly as before).
      for (const p of this.players) {
        if (this.coop && !this.isUp(p)) continue;
        this.addRing(p.x, p.y, 460, 0.55, 60, 500, true, '#ffffff', 0, p.pid);
      }
    } else this.overdriveT = 6;
    this.events.push({ t: 'milestone', name, combo: this.combo });
  }

  private updateCombo(dt: number): void {
    if (this.combo <= 0 || this.engine) return;
    this.comboTimer -= dt;
    if (this.comboTimer <= 0 && this.mates.length > 0 && savesCombo(this)) this.comboTimer = this.comboWindow();
    if (this.comboTimer <= 0) {
      this.events.push({ t: 'combobreak', combo: this.combo });
      this.combo = 0;
      this.comboTierIdx = 0;
    }
  }

  // ───────────────────────────── misc ─────────────────────────────

  slowmo(scale: number, duration: number): void {
    if (duration > this.slowmoT || scale < this.slowmoScale) {
      this.slowmoScale = scale;
      this.slowmoT = duration;
    }
  }

  /** How old the storm is: the run's clock, except on a Coffee Break or in Captains' Row. */
  get age(): number {
    return this.director.age(this.time);
  }

  /** Upcoming boss (for HUD), or null. */
  nextBoss(): { kind: EnemyKind; name: string; at: number } | null {
    return this.trial ? null : this.director.nextBossInfo(this.time);
  }

  private updateSector(): void {
    let target = this.director.row?.sector ?? 0;
    while (!this.director.row && target < BOSS_SCHEDULE.length) {
      const passedAt = BOSS_SCHEDULE[target + 1]?.at ?? VICTORY_TIME;
      if (!this.runStats.bossesKilled.includes(this.director.bossAt(target).kind) && this.age < passedAt) break;
      target++;
    }
    while (this.sector < target) {
      this.sector++;
      this.events.push({ t: 'sector', index: this.sector });
    }
  }

  bossSchedule(): typeof BOSS_SCHEDULE {
    return BOSS_SCHEDULE;
  }

  private cleanup(): void {
    compact(this.enemies);
    compact(this.projectiles);
    compact(this.bullets);
    compact(this.pickups);
  }
}

function compact<T extends { dead: boolean }>(arr: T[]): void {
  let w = 0;
  for (let i = 0; i < arr.length; i++) {
    const item = arr[i]!;
    if (!item.dead) arr[w++] = item;
  }
  arr.length = w;
}
