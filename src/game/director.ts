import { atan2, cos, pow, sin } from '../core/dmath';
import { TAU, clamp } from '../core/math';
import { rollAffixes } from './affixes';
import { coopScaling, type CoopScaling } from './content/coop';
import { BOSS_SCHEDULE, ENEMIES, ENTRANCE, SPAWNABLE, VICTORY_TIME } from './content/enemies';
import { ROW, RULE, paceOf } from './content/rules';
import { TRIALS } from './content/trials';
import { STORM, stormToughness } from './content/storm';
import { Rng } from '../core/rng';
import { OVERLORD_AT } from './facetius';
import { Row } from './row';
import type { EnemyKind, RunConfig } from './types';
import { primeUnderstudy } from './understudies';
import type { World } from './world';

/** From 15:00 on, hits double every three minutes. */
const DEEP = { from: 900, doubles: 180 };
/** The first rematch leaves the Overlord his evening. */
const OVERTIME_BOSS_FIRST = 180;
const OVERTIME_BOSS_INTERVAL = 120;
/** Bosses are cast from their own stream, so who holds a gate never shifts the spawn timeline. */
const CASTING_SALT = 0x5eedb055;
/** Weapons take their refits from about here on, so hulls thicken with them until the finish. */
const REFIT_AGE = { from: 330, hulls: 0.8 } as const;

/** True for each gate held by its understudy this run. */
function castUnderstudies(cfg: RunConfig): boolean[] {
  const rng = new Rng((cfg.seed ^ CASTING_SALT) >>> 0);
  return BOSS_SCHEDULE.map((s) => {
    const drawn = rng.chance(0.5) && cfg.understudies;
    // Whoever has the ship's bell turns up to be asked about it.
    return cfg.bell === s.kind ? false : cfg.bell === s.understudy.kind || drawn;
  });
}

/**
 * Decides what spawns and when. Spawn *timing and composition* come only from
 * the seeded spawn stream and the run clock, so a Daily Run plays out the
 * same way for everyone.
 */
export class Director {
  private budget = 0;
  private openingDone = false;
  /** The next enemy to spawn; the director saves budget until it can afford it. */
  private pendingKind: EnemyKind | null = null;
  private packSize = 6;
  private surgeT = 40;
  private eliteT = 45;
  private eliteCount = 0;
  private bossIdx = 0;
  private overtimeCycle = 0;
  private nextOvertimeBoss = VICTORY_TIME + OVERTIME_BOSS_FIRST;
  private overlordCame = false;
  private readonly cfg: RunConfig;
  private readonly stoodIn: readonly boolean[];
  /** Co-op difficulty row (all 1 in solo). */
  private readonly scale: CoopScaling;
  /** Seconds of storm to one of flying. The schedule below is in storm time; callers pass the run's own clock. */
  private readonly pace: number;
  /** Captains' Row has a timetable of its own. */
  readonly row: Row | null;

  constructor(cfg: RunConfig) {
    this.cfg = cfg;
    this.stoodIn = castUnderstudies(cfg);
    this.scale = coopScaling(cfg.players.length);
    this.pace = paceOf(cfg);
    this.row = cfg.rules.includes('row') ? new Row(cfg, new Rng((cfg.seed ^ CASTING_SALT) >>> 0)) : null;
    this.eliteT = 45 * this.eliteGap();
  }

  /** Storm time at `t` on the run's clock. */
  age(t: number): number {
    return this.row ? this.row.age(t) : t * this.pace;
  }

  /** How far the clock the spawner believes in is ahead of the run's (Storm Level 9, and a trial's age). */
  private head(t: number): number {
    if (this.cfg.trial) return TRIALS[this.cfg.trial].age;
    return this.cfg.storm >= STORM.early ? STORM.headStart * clamp(t / STORM.headBy, 0, 1) : 0;
  }

  /** Multiplier on the time between elites. */
  private eliteGap(): number {
    return this.scale.eliteEvery * (this.cfg.storm >= STORM.promotions ? STORM.eliteEvery : 1);
  }

  /** Threat points per second. */
  rate(t: number): number {
    t = this.age(t);
    t += this.head(t);
    let r = 1.2 + 0.03 * t + 0.45 * pow(t / 60, 2);
    if (this.cfg.storm >= STORM.crowd) r *= STORM.rate;
    const { rules } = this.cfg;
    if (rules.includes('swarm')) r *= 1.6;
    if (rules.includes('giants')) r *= 0.5;
    if (rules.includes('popcorn')) r *= RULE.popcorn.rate;
    if (rules.includes('arsenal')) r *= RULE.arsenal.rate;
    if (rules.includes('ice')) r *= RULE.ice.rate;
    if (this.cfg.hardMode) r *= 1.15;
    if (this.row) r *= ROW.crowd;
    return r * this.scale.spawn;
  }

  hpMult(t: number): number {
    t = this.age(t);
    const age = t + this.head(t);
    let m = 1 + age / 75 + pow(age / 180, 2.5);
    m *= 1 + REFIT_AGE.hulls * clamp((t - REFIT_AGE.from) / (VICTORY_TIME - REFIT_AGE.from), 0, 1);
    // Overtime has to end: hulls double every 100 s, faster than any build can grow.
    if (t > VICTORY_TIME) m *= pow(2, (t - VICTORY_TIME) / 100);
    return m * this.scale.hp * stormToughness(this.cfg.storm);
  }

  speedMult(t: number): number {
    t = this.age(t);
    return (1 + Math.min(0.25, (t + this.head(t)) / 1200)) * (this.cfg.storm >= STORM.breeze ? STORM.speed : 1);
  }

  dmgMult(t: number): number {
    t = this.age(t);
    // Late in Overtime they hit harder and harder too: a ship that repairs itself fast enough would never go down.
    const late = pow(2, Math.max(0, t - DEEP.from) / DEEP.doubles);
    return (1 + (t + this.head(t)) / 300 + Math.max(0, t - VICTORY_TIME) / 120) * late * stormToughness(this.cfg.storm);
  }

  bossHpMult(): number {
    return (1 + this.overtimeCycle * 0.8) * this.scale.bossHp * stormToughness(this.cfg.storm) * (this.pace > 1 ? RULE.coffee.captain : 1) * (this.row ? this.row.hull : 1);
  }

  nextBossInfo(t: number): { kind: EnemyKind; name: string; at: number } | null {
    const due = (kind: EnemyKind, at: number): { kind: EnemyKind; name: string; at: number } => ({ kind, name: ENEMIES[kind].name, at });
    if (this.row) return this.row.done || this.row.fighting ? null : due(this.row.bouts[this.row.beaten]!.cast[0]!.kind, this.row.nextAt);
    const next = BOSS_SCHEDULE[this.bossIdx];
    if (next) return due(this.bossAt(this.bossIdx).kind, next.at / this.pace);
    if (t * this.pace >= VICTORY_TIME) {
      if (!this.overlordCame) return due('facetius', OVERLORD_AT / this.pace);
      return due(this.overtimeBoss(this.overtimeCycle).kind, this.nextOvertimeBoss / this.pace);
    }
    return null;
  }

  /** Who holds gate `slot` this run. */
  bossAt(slot: number): { kind: EnemyKind; title: string } {
    const s = BOSS_SCHEDULE[slot]!;
    return this.stoodIn[slot] ? s.understudy : s;
  }

  /** Overtime opens with everyone the run has not met yet, then alternates. */
  private overtimeBoss(cycle: number): { kind: EnemyKind; title: string } {
    const slot = cycle % BOSS_SCHEDULE.length;
    const s = BOSS_SCHEDULE[slot]!;
    if (!this.cfg.understudies) return s;
    const swapped = Math.floor(cycle / BOSS_SCHEDULE.length) % 2 === 0;
    return swapped !== this.stoodIn[slot] ? s.understudy : s;
  }

  update(world: World, dt: number): void {
    const t = this.age(world.time);
    const { brisk } = world;
    const rng = world.spawnRng;
    world.parades.update(world);

    // Opening wave: a loose ring just off the team so the first kills (and level-up) come fast.
    if (!this.openingDone && world.time * this.pace >= 0.6) {
      this.openingDone = true;
      const c = world.teamCenter();
      const p = { x: c.x, y: c.y };
      const n = Math.round(12 * this.scale.opening);
      const offset = rng.next() * TAU;
      for (let i = 0; i < n; i++) {
        const a = offset + (i / n) * TAU;
        const d = 330 + rng.range(-30, 60);
        world.spawnEnemy('drifter', p.x + cos(a) * d, p.y + sin(a) * d);
      }
    }

    // Bosses.
    const scheduled = BOSS_SCHEDULE[this.bossIdx];
    if (this.row) {
      this.row.update(world, dt);
      if (this.row.done) return;
    } else if (scheduled && t >= scheduled.at) {
      const slot = this.bossIdx++;
      const { kind, title } = this.bossAt(slot);
      this.spawnBoss(world, kind, title);
      if (this.cfg.rules.includes('double') || (this.cfg.storm >= STORM.double && slot === BOSS_SCHEDULE.length - 1)) {
        const partner = this.stoodIn[slot] ? scheduled : scheduled.understudy;
        this.spawnBoss(world, partner.kind, partner.title);
      }
    } else if (!this.overlordCame && t >= OVERLORD_AT) {
      this.overlordCame = true;
      this.spawnBoss(world, 'facetius', 'He Finished the Poem');
    } else if (!scheduled && t >= this.nextOvertimeBoss) {
      const entry = this.overtimeBoss(this.overtimeCycle++);
      this.nextOvertimeBoss += OVERTIME_BOSS_INTERVAL;
      this.spawnBoss(world, entry.kind, 'Overtime');
      if (this.cfg.rules.includes('double')) {
        const s = BOSS_SCHEDULE.find((b) => b.kind === entry.kind || b.understudy.kind === entry.kind)!;
        this.spawnBoss(world, s.kind === entry.kind ? s.understudy.kind : s.kind, 'Overtime');
      }
    }

    // Continuous budget.
    const bossFactor = !world.boss ? 1 : world.boss.kind === 'facetius' ? 0.25 : 0.4;
    this.budget = Math.min(60 * this.scale.spawn, this.budget + this.rate(world.time) * world.routes.mods.rate * bossFactor * dt);
    if (this.pendingKind === null) this.pendingKind = this.chooseKind(t, rng);
    let guard = 0;
    while (this.pendingKind !== null && guard++ < 40) {
      const kind: EnemyKind = this.pendingKind;
      const def = ENEMIES[kind];
      const pack = kind === 'swarmling' ? this.packSize : kind === 'tether' ? 2 : 1;
      const cost = def.cost * pack;
      if (this.budget < cost) break;
      this.budget -= cost;
      if (pack > 1) {
        const pt = world.spawnPoint(80);
        const px = pt.x;
        const py = pt.y;
        const made = [];
        for (let i = 0; i < pack; i++) made.push(world.spawnEnemy(kind, px + rng.range(-40, 40), py + rng.range(-40, 40)));
        if (kind === 'tether' && made[0] && made[1]) {
          made[0].mate = made[1].id;
          made[1].mate = made[0].id;
        }
      } else {
        const pt = world.spawnPoint(70);
        world.spawnEnemy(kind, pt.x, pt.y);
      }
      this.pendingKind = this.chooseKind(t, rng);
    }

    if (this.row) return;

    // Surges: a ring of enemies closing in from every side.
    this.surgeT -= dt * brisk;
    if (this.surgeT <= 0) {
      this.surgeT = this.cfg.storm >= STORM.surges ? STORM.surgeEvery : 45;
      // Draw from the seeded stream unconditionally so the sequence never depends on play.
      const kind: EnemyKind = t + this.head(t) > 150 && rng.chance(0.5) ? 'swarmling' : 'drifter';
      const offset = rng.next() * TAU;
      if (!world.boss) {
        const n = Math.round((12 + t / 10) * (this.cfg.rules.includes('giants') ? 0.5 : 1) * this.scale.surge);
        const radius = Math.max(world.effHalfW(), world.effHalfH()) * 0.95 + 40;
        const c = world.teamCenter();
        const cx = c.x;
        const cy = c.y;
        for (let i = 0; i < n; i++) {
          const a = offset + (i / n) * TAU;
          // Co-op: points that would land on an edge pilot are pushed outward.
          const r = world.clearRadius(cx, cy, a, radius);
          world.spawnEnemy(kind, cx + cos(a) * r, cy + sin(a) * r);
        }
        world.events.push({ t: 'surge' });
      }
    }

    // Elites.
    this.eliteT -= dt * brisk * world.routes.mods.elites;
    if (this.eliteT <= 0) {
      this.eliteT = (this.cfg.rules.includes('bounty') ? 25 : 50) * this.eliteGap();
      const pt = world.spawnPoint(80);
      this.spawnElite(world, pt.x, pt.y);
    }
  }

  private spawnElite(world: World, x: number, y: number): void {
    const rng = world.spawnRng;
    const t = this.age(world.time);
    const options = SPAWNABLE.filter((k) => k !== 'swarmling' && k !== 'tether' && ENEMIES[k].unlockAt <= t + this.head(t));
    const kind = options.length > 0 ? rng.pick(options) : 'drifter';
    world.spawnEnemy(kind, x, y, true, rollAffixes(rng, this.eliteCount++, t, this.cfg.hardMode, this.cfg.storm >= STORM.twists));
  }

  private chooseKind(t: number, rng: Rng): EnemyKind | null {
    const idx = rng.weightedIndex(SPAWNABLE.map((k) => this.weightFor(k, t)));
    if (idx < 0) return null;
    const kind = SPAWNABLE[idx]!;
    if (kind === 'swarmling') this.packSize = rng.int(5, 8);
    return kind;
  }

  private weightFor(kind: EnemyKind, t: number): number {
    const def = ENEMIES[kind];
    t += this.head(t);
    if (t < def.unlockAt) return 0;
    // Ramp new enemy types in over 30 seconds.
    const ramp = clamp((t - def.unlockAt) / 30, 0.25, 1);
    let w = def.weight * ramp;
    if (kind === 'drifter') w *= clamp(1.2 - t / 400, 0.35, 1);
    // Gunships make room for the specialists: late waves ask new questions, not just for more bullets.
    if (kind === 'shooter') w *= clamp(1.3 - t / 500, 0.45, 1);
    if (kind === 'swarmling' && this.cfg.rules.includes('swarm')) w *= 2;
    return w;
  }

  spawnBoss(world: World, kind: EnemyKind, title: string): void {
    const c = world.teamCenter();
    const cx = c.x;
    const cy = c.y;
    const a = world.spawnRng.next() * TAU;
    const d = world.clearRadius(cx, cy, a, Math.min(world.effHalfW(), world.effHalfH()) * 0.9 + 120);
    const e = world.spawnEnemy(kind, cx + cos(a) * d, cy + sin(a) * d);
    if (e) {
      e.fireT = 2;
      e.summonT = 5;
      e.stateT = 2;
      primeUnderstudy(e, atan2(cy - e.y, cx - e.x));
      if (this.cfg.storm >= STORM.guards) {
        for (let i = 0; i < STORM.escort; i++) {
          const b = a + (i === 0 ? 0.35 : -0.35);
          this.spawnElite(world, cx + cos(b) * d, cy + sin(b) * d);
        }
      }
    }
    world.hitstop = Math.max(world.hitstop, ENTRANCE.hold);
    world.slowmo(ENTRANCE.slow, ENTRANCE.after);
    world.events.push({ t: 'boss', name: ENEMIES[kind].name, title, ...(world.hasBell({ kind }) ? { bell: true } : {}) });
  }
}
