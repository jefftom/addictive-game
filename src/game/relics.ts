import { hypot } from '../core/dmath';
import { RESONANCES } from './content/resonances';
import { comboTier } from './combo';
import type { Enemy, ResonanceId } from './types';
import type { PlayerState, World } from './world';

const TROPHY_KILLS = 100;
const TROPHY_CAP = 0.4;
const MUSEUM_CAP = 0.6;
const STATIC_REACH = 230;
const SPARK_DELAY = 0.07;
const MAX_SPARKS = 40;
export const ENCORE_RATE = 1.6;

/** Cache jackpots: chance of three picks, of at least two, and dry caches before one is certain. */
export const JACKPOT = { three: 0.05, two: 0.2, pity: 4 };

export function resonates(p: PlayerState, id: ResonanceId): boolean {
  const [a, b] = RESONANCES[id].needs;
  return p.build.relics.includes(a) && p.build.relics.includes(b);
}

/** Damage multiplier from relics that depend on the moment. */
export function relicDamage(world: World, p: PlayerState): number {
  const relics = p.build.relics;
  if (relics.length === 0) return 1;
  let m = 1;
  if (relics.includes('trophy')) m += trophyBonus(p);
  if (relics.includes('pristine') && p.hp > p.stats.maxHp * 0.9) m += 0.25;
  if (relics.includes('redalert')) m += 0.7 * (1 - Math.max(0, p.hp) / p.stats.maxHp);
  if (relics.includes('crowd')) m += 0.05 * comboTier(world.combo);
  return m;
}

export function trophyBonus(p: PlayerState): number {
  const fast = resonates(p, 'museum');
  return Math.min(fast ? MUSEUM_CAP : TROPHY_CAP, (0.01 * p.trophies * (fast ? 2 : 1)) / TROPHY_KILLS);
}

/** Chance that a weapon fires a second time at once. */
export function echoChance(p: PlayerState): number {
  if (!p.build.relics.includes('echo')) return 0;
  return resonates(p, 'doublevision') ? 0.4 : 0.2;
}

export function shieldRecharge(p: PlayerState): number {
  return resonates(p, 'glasshouse') ? 10 : 20;
}

function spark(world: World, p: PlayerState, x: number, y: number, r: number, damage: number, color: string): void {
  if (world.sparks.length >= MAX_SPARKS) return;
  world.sparks.push({ x, y, r, t: SPARK_DELAY, damage, color, owner: p.pid });
}

/** After a kill: `crit` and `executed` say how the last blow landed. */
export function relicKill(world: World, p: PlayerState, e: Enemy, crit: boolean, executed: boolean): void {
  const relics = p.build.relics;
  if (relics.length === 0) return;
  if (relics.includes('trophy')) p.trophies++;
  if (relics.includes('vamp')) {
    const low = resonates(p, 'bloodmoon') && p.hp < p.stats.maxHp * 0.5;
    if (world.rng.chance(low ? 0.24 : 0.08)) world.heal(2, p.pid);
  }
  if (e.boss) return;
  if (relics.includes('shrapnel') && (crit || (executed && resonates(p, 'chainreact')))) {
    spark(world, p, e.x, e.y, 72 + e.r, 10 + e.maxHp * 0.15, '#ffe9a8');
  }
}

/** Salvage Crew works for whoever owns it, not only the one who landed the kill. */
export function relicBigKill(world: World): void {
  for (const p of world.players) {
    if (world.isUp(p) && p.build.relics.includes('medic')) world.heal(p.stats.maxHp * 0.2, p.pid);
  }
}

export function relicPerfect(world: World, p: PlayerState): void {
  if (!p.build.relics.includes('showoff')) return;
  world.addRing(p.x, p.y, 170 * p.stats.area, 0.3, 34 * p.stats.dashDamage, 300, false, '#ffe9a8', 0, p.pid);
}

export function relicDashHit(world: World, p: PlayerState, e: Enemy): void {
  if (!p.build.relics.includes('static')) return;
  const road = resonates(p, 'thunderroad');
  const used = new Set<number>([e.id]);
  let from = { x: e.x, y: e.y };
  const points = [e.x, e.y];
  const hits: Enemy[] = [];
  for (let i = 0; i < (road ? 6 : 3); i++) {
    const t = world.nearestEnemy(from.x, from.y, STATIC_REACH, used);
    if (!t) break;
    used.add(t.id);
    hits.push(t);
    points.push(t.x, t.y);
    from = { x: t.x, y: t.y };
  }
  if (hits.length === 0) return;
  for (const t of hits) {
    const [dmg, crit] = world.rollDamage(24 * p.stats.dashDamage * (road ? 2 : 1), p.pid);
    const d = hypot(t.x - p.x, t.y - p.y) || 1;
    world.damageEnemy(t, dmg, crit, (t.x - p.x) / d, (t.y - p.y) / d, 80, false, p.pid);
  }
  world.events.push({ t: 'arc', points, evolved: road });
}

/** A hit landed on the pilot, or their shield ate it. */
export function relicHurt(world: World, p: PlayerState): void {
  if (!p.build.relics.includes('grudge')) return;
  const love = resonates(p, 'toughlove');
  const radius = 230 * p.stats.area * (love ? 1.5 : 1);
  if (love) {
    let caught = 0;
    for (const e of world.enemies) if (!e.dead && hypot(e.x - p.x, e.y - p.y) < radius) caught++;
    world.heal(Math.min(caught, 20), p.pid);
  }
  world.addRing(p.x, p.y, radius, 0.32, 45 * (world.director.hpMult(world.time) / world.scaling.hp), 480, false, '#ff9f8a', 0, p.pid);
}

export function relicUltStart(world: World, p: PlayerState): void {
  if (resonates(p, 'borrowed')) for (const b of world.bullets) b.dead = true;
}

export function relicUltEnd(world: World, p: PlayerState): void {
  if (!p.build.relics.includes('encore')) return;
  p.encoreT = resonates(p, 'extendedcut') ? 12 : 6;
  if (resonates(p, 'borrowed')) for (const b of world.bullets) b.dead = true;
}

export function updateRelics(world: World, dt: number): void {
  for (const p of world.players) if (p.encoreT > 0) p.encoreT -= dt;
  if (world.sparks.length === 0) return;
  // Blasts queued by this batch wait their own turn.
  const due = world.sparks;
  world.sparks = [];
  for (const s of due) {
    s.t -= dt;
    if (s.t > 0) world.sparks.push(s);
    else world.explode(s.x, s.y, s.r, s.damage, s.color, -1, s.owner);
  }
}

/** Opens a cache: 1 pick, or a jackpot of 2 or 3. A run of plain ones guarantees the next. */
export function rollCache(world: World, p: PlayerState): number {
  const lucky = resonates(p, 'highroller') ? 2 : 1;
  const roll = world.lootRng.next();
  let n = 1;
  if (roll < JACKPOT.three * lucky) n = 3;
  else if (roll < JACKPOT.two * lucky || world.dryCaches >= JACKPOT.pity) n = 2;
  world.dryCaches = n > 1 ? 0 : world.dryCaches + 1;
  return n;
}
