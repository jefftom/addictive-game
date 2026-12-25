import { atan2, cos, hypot, sin } from '../core/dmath';
import { TAU } from '../core/math';
import { REFIT } from './content/refits';
import type { Enemy, Mine, Projectile, RefitId, WeaponInstance } from './types';
import type { PlayerState, World } from './world';

export const hasRefit = (w: WeaponInstance, id: RefitId): boolean => w.refits.includes(id);

/** The pilot carries this refit on any weapon. */
export const carries = (p: PlayerState, id: RefitId): boolean => p.build.weapons.some((w) => hasRefit(w, id));

/** Slows an enemy for `t` seconds. Captains are too big to notice. */
export function chill(e: Enemy, t: number): void {
  if (!e.boss) e.chillT = Math.max(e.chillT, t);
}

/** Bank Shot: a spent bolt turns to someone it has not hit yet, or gives up. */
export function bankShot(world: World, pr: Projectile): void {
  const next = world.nearestEnemy(pr.x, pr.y, REFIT.bankReach, new Set(pr.hits));
  if (!next) {
    pr.dead = true;
    return;
  }
  const a = atan2(next.y - pr.y, next.x - pr.x);
  pr.vx = cos(a) * pr.speed;
  pr.vy = sin(a) * pr.speed;
  pr.bounce = false;
  pr.pierce = 0;
  pr.life = Math.max(pr.life, 0.6);
}

/** Party Popper: three sparks out of a missile's blast, away from whoever it hit. */
export function popSparks(world: World, pr: Projectile, hitId: number): void {
  const { count, damage, life, speed } = REFIT.sparks;
  const base = atan2(pr.vy, pr.vx);
  for (let i = 0; i < count; i++) {
    const a = base + ((i - (count - 1) / 2) / count) * TAU;
    world.projectiles.push({
      kind: 'bolt', weapon: 'seeker', x: pr.x, y: pr.y, vx: cos(a) * speed, vy: sin(a) * speed, r: 4.5,
      damage: pr.damage * damage, pierce: 1, life, speed, turn: 0, splash: 0, targetId: -1, hits: hitId >= 0 ? [hitId] : [], evolved: false, dead: false, owner: pr.owner,
    });
  }
}

/** Round Trip: a caught disc is thrown at the next enemy instead of being put away. */
export function throwAgain(world: World, pr: Projectile): void {
  const next = world.nearestEnemy(pr.x, pr.y, 520);
  const a = next ? atan2(next.y - pr.y, next.x - pr.x) : atan2(pr.vy, pr.vx);
  pr.vx = cos(a) * pr.speed;
  pr.vy = sin(a) * pr.speed;
  pr.again = false;
  pr.back = false;
  pr.hits.length = 0;
  pr.turn = pr.splash;
  pr.life = 6;
}

/** Mines With Legs. */
export function crawl(world: World, m: Mine, dt: number): void {
  const e = world.nearestEnemy(m.x, m.y, REFIT.crawl.reach);
  if (!e) return;
  const d = hypot(e.x - m.x, e.y - m.y) || 1;
  const step = Math.min(d, REFIT.crawl.speed * dt);
  m.x += ((e.x - m.x) / d) * step;
  m.y += ((e.y - m.y) / d) * step;
}

/** Scorched Space. */
export function scorch(world: World, m: Mine): void {
  const { r, damage, life, every } = REFIT.scorch;
  world.patches.push({ x: m.x, y: m.y, r: m.radius * r, life, max: life, tickT: 0, every, damage: m.damage * damage, evolved: false, owner: m.owner, pool: true });
}

/** Fly Swatter: one enemy shot that meets a blade, then a breather. Without it a pilot could ignore every gun in the armada. */
export function swat(world: World, w: WeaponInstance, pid: number, dt: number): void {
  w.timer -= dt;
  if (w.timer > 0) return;
  for (const b of world.bullets) {
    if (b.dead || !world.blades.some((blade) => blade.pid === pid && hypot(b.x - blade.x, b.y - blade.y) <= blade.r + b.r)) continue;
    b.dead = true;
    w.timer = REFIT.swatEvery;
    world.events.push({ t: 'swat', x: b.x, y: b.y });
    return;
  }
}

/** Repair Dock: everyone on the team can use it, and two buoys repair no faster than one. */
export function updateDocks(world: World, dt: number): void {
  const docks = world.sentries.filter((b) => b.life > 0 && carries(world.players[b.owner]!, 'repairdock'));
  if (docks.length === 0) return;
  for (const p of world.players) {
    if (!world.isUp(p) || p.hp >= p.stats.maxHp) continue;
    if (docks.some((b) => hypot(b.x - p.x, b.y - p.y) < REFIT.dock.reach)) p.hp = Math.min(p.stats.maxHp, p.hp + REFIT.dock.heal * dt);
  }
}
