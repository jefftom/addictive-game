import { cos, hypot, sin } from '../core/dmath';
import { TAU, clamp } from '../core/math';
import { ULTS, ULT_BOSS_DAMAGE, ULT_CHARGE, ULT_COOP_NEED } from './content/ults';
import { endSwing, startSwing, swing } from './ball';
import { relicUltEnd, relicUltStart } from './relics';
import type { Enemy } from './types';
import type { PlayerState, World } from './world';

const FINALE_EVERY = 0.12;
const FINALE_BOLTS = 7;
const RAM_EVERY = 0.12;
const RAM_REACH = 46;
export const RAM_SPEED = 1.55;
const THUNDER_EVERY = 0.13;
const THUNDER_BLAST = 78;
export const HUG_RADIUS = 430;
const HUG_BLAST = 330;
const DOT_REACH = 640;
const DOT_SPEED = 330;
/** The dot never dances further from the ship than this, so the paw always lands in view. */
const DOT_LEASH = 210;
/** Where the paw lands. */
export const PAW_BLAST = 300;

/**
 * Charge points needed for a full meter. Kill rates climb steeply over a run, so
 * the price climbs with them: an ultimate stays a once-every-40-seconds event.
 */
export function ultNeed(world: World): number {
  const m = world.time / 60;
  const solo = 65 + 62 * m + 9.5 * m * m;
  return solo * (ULT_COOP_NEED[world.players.length - 1] ?? 1);
}

export function ultReady(p: PlayerState): boolean {
  return p.ultCharge >= 1 && p.ultT <= 0;
}

/** Adds charge points; nothing accrues while the ultimate is running. */
export function chargeUlt(world: World, p: PlayerState, points: number): void {
  if (p.ultT > 0 || p.ultCharge >= 1 || !world.isUp(p)) return;
  p.ultCharge = Math.min(1, p.ultCharge + (points * p.stats.ultGain * world.routes.mods.ult) / ultNeed(world));
  if (p.ultCharge >= 1) world.events.push({ t: 'ultready', pid: p.pid });
}

export function chargeForKill(world: World, p: PlayerState, e: Enemy): void {
  chargeUlt(world, p, e.boss ? ULT_CHARGE.boss : e.elite ? ULT_CHARGE.elite : ULT_CHARGE.kill);
}

/** Ultimates keep pace with enemy hulls, so a late one clears a screen just like an early one. */
export function hullScale(world: World): number {
  return world.director.hpMult(world.time) / world.scaling.hp;
}

export function strike(world: World, p: PlayerState, e: Enemy, base: number, dx: number, dy: number, knock: number): void {
  const [dmg, crit] = world.rollDamage(base * hullScale(world) * (e.boss ? ULT_BOSS_DAMAGE : 1), p.pid);
  world.damageEnemy(e, dmg, crit, dx, dy, knock, false, p.pid);
}

export function inReach(world: World, x: number, y: number, radius: number): Enemy[] {
  const buf = world.queryBuf;
  const n = world.grid.query(x, y, radius + 64, buf);
  const out: Enemy[] = [];
  for (let k = 0; k < n; k++) {
    const e = world.enemies[buf[k]!]!;
    if (e.dead) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const rr = radius + e.r;
    if (dx * dx + dy * dy <= rr * rr) out.push(e);
  }
  return out;
}

export function startUlt(world: World, p: PlayerState): void {
  const id = p.ult;
  p.ultCharge = 0;
  p.ultT = ULTS[id].duration;
  p.ultTick = 0;
  p.ultPhase = 0;
  p.run.ults++;
  world.runStats.ults++;
  p.invuln = Math.max(p.invuln, id === 'ram' ? p.ultT + 0.3 : id === 'hug' ? p.ultT + 0.5 : 0.7);
  if (id === 'reddot') {
    // It starts ahead of the ship, so the chase leads away from the pilot.
    const v = hypot(p.vx, p.vy);
    p.dotX = p.x + (v > 20 ? p.vx / v : 1) * 240;
    p.dotY = p.y + (v > 20 ? p.vy / v : 0) * 240;
  }
  if (id === 'swing') startSwing(p);
  if (id === 'timeout') world.freezeT = Math.max(world.freezeT, p.ultT);
  world.hitstop = Math.max(world.hitstop, world.coop ? 0.05 : 0.1);
  relicUltStart(world, p);
  world.events.push({ t: 'ult', id, x: p.x, y: p.y, pid: p.pid });
  if (world.coop) world.tag.fired(world, p);
}

/** Runs a pilot's active ultimate for one tick (after enemies moved and the grid was rebuilt). */
export function updateUlts(world: World, dt: number): void {
  if (world.freezeT > 0) world.freezeT = Math.max(0, world.freezeT - dt);
  for (const p of world.players) {
    if (p.ultT <= 0) continue;
    if (!world.isUp(p)) {
      p.ultT = 0;
      continue;
    }
    p.ultT -= dt;
    p.ultTick -= dt;
    switch (p.ult) {
      case 'finale':
        finale(world, p);
        break;
      case 'ram':
        ram(world, p);
        break;
      case 'thunder':
        thunder(world, p);
        break;
      case 'hug':
        hug(world, p, dt);
        break;
      case 'timeout':
        break;
      case 'reddot':
        redDot(world, p, dt);
        break;
      case 'swing':
        swing(world, p, ULTS.swing.duration, dt);
        break;
    }
    if (p.ultT <= 0) {
      relicUltEnd(world, p);
      const at = p.ult === 'reddot' ? { x: p.dotX, y: p.dotY } : p.ult === 'swing' ? p.ball! : p;
      world.events.push({ t: 'ultend', id: p.ult, x: at.x, y: at.y, pid: p.pid });
      if (p.ult === 'swing') endSwing(p);
    }
  }
}

function finale(world: World, p: PlayerState): void {
  if (p.ultTick > 0) return;
  p.ultTick += FINALE_EVERY;
  p.ultPhase += 0.21;
  const speed = 620 * p.stats.projSpeed;
  for (let i = 0; i < FINALE_BOLTS; i++) {
    const a = p.ultPhase + (i / FINALE_BOLTS) * TAU;
    world.projectiles.push({
      kind: 'bolt',
      weapon: 'pulse',
      x: p.x + cos(a) * 16,
      y: p.y + sin(a) * 16,
      vx: cos(a) * speed,
      vy: sin(a) * speed,
      r: 7 * Math.sqrt(p.stats.area),
      damage: 15 * hullScale(world),
      pierce: 4,
      life: 0.95,
      speed,
      turn: 0,
      splash: 0,
      targetId: -1,
      hits: [],
      evolved: true,
      dead: false,
      owner: p.pid,
      bossMult: ULT_BOSS_DAMAGE,
    });
  }
}

function ram(world: World, p: PlayerState): void {
  p.invuln = Math.max(p.invuln, 0.2);
  if (p.ultTick > 0) return;
  p.ultTick += RAM_EVERY;
  for (const e of inReach(world, p.x, p.y, RAM_REACH * Math.sqrt(p.stats.area))) {
    const d = hypot(e.x - p.x, e.y - p.y) || 1;
    strike(world, p, e, 40, (e.x - p.x) / d, (e.y - p.y) / d, 700);
  }
  for (const b of world.bullets) {
    if (!b.dead && hypot(b.x - p.x, b.y - p.y) < RAM_REACH + b.r) b.dead = true;
  }
}

/** Toughest living enemy in view that this storm has not struck in the last few bolts. */
function thunder(world: World, p: PlayerState): void {
  if (p.ultTick > 0) return;
  p.ultTick += THUNDER_EVERY;
  const hw = Math.min(world.effHalfW(), 760);
  const hh = Math.min(world.effHalfH(), 760);
  let best: Enemy | null = null;
  let bestW = -1;
  for (const e of world.enemies) {
    if (e.dead || Math.abs(e.x - p.x) > hw || Math.abs(e.y - p.y) > hh) continue;
    // One combat draw per candidate keeps the storm from hammering a single hull.
    const w = Math.sqrt(e.hp) * world.rng.range(0.25, 1) * (e.boss ? 0.35 : 1);
    if (w > bestW) {
      bestW = w;
      best = e;
    }
  }
  if (!best) return;
  const x = best.x;
  const y = best.y;
  world.events.push({ t: 'arc', points: [p.x, p.y, x, y], evolved: true });
  strike(world, p, best, 55, 0, 0, 0);
  for (const e of inReach(world, x, y, THUNDER_BLAST * p.stats.area)) {
    if (e === best) continue;
    const d = hypot(e.x - x, e.y - y) || 1;
    strike(world, p, e, 30, (e.x - x) / d, (e.y - y) / d, 180);
  }
  world.events.push({ t: 'explode', x, y, r: THUNDER_BLAST * p.stats.area, color: '#c9b8ff' });
}

function hug(world: World, p: PlayerState, dt: number): void {
  const radius = HUG_RADIUS * Math.sqrt(p.stats.area);
  if (p.ultT > 0) {
    for (const e of world.enemies) {
      if (e.dead || e.boss) continue;
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = hypot(dx, dy);
      if (d > radius || d < 46) continue;
      const pull = Math.min(d - 46, (760 * dt) / Math.sqrt(clamp(e.mass, 0.6, 6)));
      e.x += (dx / d) * pull;
      e.y += (dy / d) * pull;
    }
    return;
  }
  world.events.push({ t: 'ring', x: p.x, y: p.y, r: HUG_BLAST * p.stats.area, color: '#6fd2ff' });
  for (const e of inReach(world, p.x, p.y, HUG_BLAST * p.stats.area)) {
    const d = hypot(e.x - p.x, e.y - p.y) || 1;
    strike(world, p, e, 130, (e.x - p.x) / d, (e.y - p.y) / d, 620);
  }
  for (const b of world.bullets) if (hypot(b.x - p.x, b.y - p.y) < HUG_BLAST * p.stats.area) b.dead = true;
  world.heal(p.stats.maxHp * 0.25, p.pid);
}

/** Everything near the dot drops what it was doing and runs after it, until the paw lands on the lot. */
function redDot(world: World, p: PlayerState, dt: number): void {
  if (p.ultT > 0) {
    p.ultPhase += dt;
    const a = p.ultPhase * 2.1 + 1.5 * sin(p.ultPhase * 3.7);
    p.dotX += cos(a) * DOT_SPEED * dt;
    p.dotY += sin(a) * DOT_SPEED * dt;
    const off = hypot(p.dotX - p.x, p.dotY - p.y);
    if (off > DOT_LEASH) {
      p.dotX = p.x + ((p.dotX - p.x) / off) * DOT_LEASH;
      p.dotY = p.y + ((p.dotY - p.y) / off) * DOT_LEASH;
    }
    const reach = DOT_REACH * Math.sqrt(p.stats.area);
    for (const e of world.enemies) {
      if (e.dead || e.boss) continue;
      const dx = p.dotX - e.x;
      const dy = p.dotY - e.y;
      const d = hypot(dx, dy);
      if (d > reach || d < 30) continue;
      const step = Math.min(d - 30, (430 * dt) / Math.sqrt(clamp(e.mass, 0.6, 6)));
      e.x += (dx / d) * step;
      e.y += (dy / d) * step;
    }
    return;
  }
  const r = PAW_BLAST * p.stats.area;
  for (const e of inReach(world, p.dotX, p.dotY, r)) {
    const d = hypot(e.x - p.dotX, e.y - p.dotY) || 1;
    strike(world, p, e, 150, (e.x - p.dotX) / d, (e.y - p.dotY) / d, 420);
  }
  for (const b of world.bullets) if (hypot(b.x - p.dotX, b.y - p.dotY) < r) b.dead = true;
}
