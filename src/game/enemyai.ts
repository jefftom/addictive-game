import { atan2, exp, hypot, sin } from '../core/dmath';
import { TAU } from '../core/math';
import { burst, summonRing, type Beam } from './attacks';
import { COMMANDER } from './content/affixes';
import { BOSS_ARMOUR } from './content/enemies';
import { TARGET_HYSTERESIS } from './content/coop';
import { COURIER } from './content/signals';
import { specialistBeams, updateNeedler, updateParasol, updatePopper, updateTether } from './specialists';
import type { Enemy, Player } from './types';
import { loomBeams, updateLoom, updateMagpie, updateMetronome } from './understudies';
import type { World } from './world';

const KNOCK_DECAY = 9;
/** Captains are slow, so one that is left behind burns after its target: from `near`, at full `speed` by `far`. */
export const CHASE = { near: 430, far: 640, speed: 300 } as const;
const HYST2 = TARGET_HYSTERESIS * TARGET_HYSTERESIS;

/**
 * The pilot this enemy chases: the nearest active one, with hysteresis so an
 * enemy between two pilots doesn't jitter. Updates `e.tgt`.
 */
export function targetOf(world: World, e: Enemy): Player {
  const ps = world.players;
  if (ps.length === 1) return ps[0]!;
  let best: Player | null = null;
  let bestD2 = Infinity;
  for (const p of ps) {
    if (!world.isUp(p)) continue;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = p;
    }
  }
  // `cur` is undefined while the enemy has no target yet (tgt -1).
  const cur = ps[e.tgt];
  if (!best) return cur ?? ps[0]!; // Only after a team wipe (gameOver).
  if (cur && cur !== best && world.isUp(cur)) {
    const dx = cur.x - e.x;
    const dy = cur.y - e.y;
    if (bestD2 > (dx * dx + dy * dy) * HYST2) return cur;
  }
  e.tgt = best.pid;
  return best;
}

/** Every beam this enemy holds or announces. */
export function beamsOf(world: World, e: Enemy): Beam[] {
  if (e.dead || e.spawnT > 0) return [];
  return e.kind === 'loom' ? loomBeams(e) : specialistBeams(world, e);
}

export function updateEnemies(world: World, dt: number): void {
  // Chrono Field is team-wide (does not stack).
  const slow = world.teamHasRelic('chrono') ? 0.88 : 1;
  const farLimit = Math.max(world.effHalfW(), world.effHalfH()) * 1.5 + 350;
  const decay = exp(-KNOCK_DECAY * dt);
  const coop = world.coop;
  const center = world.teamCenter();
  const cx = center.x;
  const cy = center.y;
  world.parasols = world.enemies.filter((e) => !e.dead && e.kind === 'parasol');
  const commanders = world.enemies.filter((e) => !e.dead && e.affixes.includes('commander'));

  for (const e of world.enemies) {
    if (e.dead) continue;
    if (e.spawnT > 0) e.spawnT -= dt;
    if (e.flash > 0) e.flash -= dt;
    if (e.heat > 0) e.heat = Math.max(0, e.heat - e.maxHp * BOSS_ARMOUR.cool * dt);

    let p = targetOf(world, e);
    let dx = p.x - e.x;
    let dy = p.y - e.y;
    let d = hypot(dx, dy) || 1;

    // Enemies left far behind the team view are recycled ahead of the team.
    const far = coop ? hypot(e.x - cx, e.y - cy) : d;
    if (!e.boss && e.kind !== 'courier' && far > farLimit) {
      const sp = world.spawnPoint(60);
      e.x = sp.x;
      e.y = sp.y;
      e.kx = 0;
      e.ky = 0;
      if (coop) {
        // A recycled enemy starts fresh: its old target says nothing about its new spot.
        e.tgt = -1;
        p = targetOf(world, e);
      }
      dx = p.x - e.x;
      dy = p.y - e.y;
      d = hypot(dx, dy) || 1;
    }

    const ux = dx / d;
    const uy = dy / d;
    let speed = e.speed * slow * (e.spawnT > 0 ? 0.3 : 1);
    if (commanders.length > 0 && inCommand(commanders, e)) speed *= COMMANDER.speed;

    switch (e.kind) {
      case 'swarmling': {
        const wob = sin(world.time * 6 + e.id) * 0.45;
        const mx = ux - uy * wob;
        const my = uy + ux * wob;
        const m = hypot(mx, my) || 1;
        e.x += (mx / m) * speed * dt;
        e.y += (my / m) * speed * dt;
        e.angle = atan2(my, mx);
        break;
      }
      case 'dasher':
        updateDasher(e, ux, uy, d, speed, dt);
        break;
      case 'shooter':
        updateShooter(world, e, ux, uy, d, speed, dt);
        break;
      case 'courier':
        updateCourier(world, e, ux, uy, d, speed, dt);
        break;
      case 'popper':
        updatePopper(world, e, ux, uy, d, speed, dt);
        break;
      case 'needler':
        updateNeedler(world, e, ux, uy, d, speed, dt);
        break;
      case 'parasol':
        updateParasol(e, ux, uy, d, speed, dt);
        break;
      case 'tether':
        updateTether(world, e, p.x, p.y, ux, uy, speed, dt);
        break;
      case 'loom':
        updateLoom(world, e, ux, uy, speed, dt);
        break;
      case 'magpie':
        updateMagpie(world, e, ux, uy, d, speed, dt);
        break;
      case 'metronome':
        updateMetronome(world, e, ux, uy, speed, dt);
        break;
      case 'warden':
        updateWarden(world, e, ux, uy, speed, dt);
        break;
      case 'hydra':
        updateHydra(world, e, ux, uy, speed, dt);
        break;
      case 'voidheart':
        updateVoidHeart(world, e, ux, uy, speed, dt);
        break;
      default:
        e.x += ux * speed * dt;
        e.y += uy * speed * dt;
        if (e.kind === 'drifter') e.angle = atan2(uy, ux);
        else e.angle += e.spin * dt;
        break;
    }

    // `near` is outside every arm and beam, so an attack is never dragged onto the pilot.
    if (e.boss && d > CHASE.near && e.spawnT <= 0) {
      const burn = CHASE.speed * Math.min(1, (d - CHASE.near) / (CHASE.far - CHASE.near)) * dt;
      e.x += ux * burn;
      e.y += uy * burn;
    }

    e.x += e.kx * dt;
    e.y += e.ky * dt;
    e.kx *= decay;
    e.ky *= decay;
  }
}

/** True if a Commander's aura hurries this (ordinary) alien along. */
function inCommand(commanders: readonly Enemy[], e: Enemy): boolean {
  if (e.elite || e.boss || e.kind === 'courier') return false;
  const r2 = COMMANDER.radius * COMMANDER.radius;
  for (const c of commanders) {
    const dx = c.x - e.x;
    const dy = c.y - e.y;
    if (dx * dx + dy * dy <= r2) return true;
  }
  return false;
}

/** Time Out: frozen enemies only fade their hit flash and slide with knockback. */
export function driftFrozen(world: World, dt: number): void {
  const decay = exp(-KNOCK_DECAY * dt);
  for (const e of world.enemies) {
    if (e.dead) continue;
    if (e.flash > 0) e.flash -= dt;
    e.x += e.kx * dt;
    e.y += e.ky * dt;
    e.kx *= decay;
    e.ky *= decay;
  }
}

/** Soft separation so crowds read as a swarm instead of a single blob. */
export function separateEnemies(world: World): void {
  const buf = world.queryBuf;
  const list = world.enemies;
  for (let i = 0; i < list.length; i++) {
    const e = list[i]!;
    if (e.dead) continue;
    const n = world.grid.query(e.x, e.y, e.r + 30, buf);
    let px = 0;
    let py = 0;
    for (let k = 0; k < n; k++) {
      const j = buf[k]!;
      if (j === i) continue;
      const o = list[j]!;
      if (o.dead) continue;
      const dx = e.x - o.x;
      const dy = e.y - o.y;
      const min = e.r + o.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min) continue;
      if (d2 < 0.0001) {
        px += (i % 2 === 0 ? 1 : -1) * 0.5;
        continue;
      }
      const d = Math.sqrt(d2);
      const overlap = min - d;
      const share = o.mass / (e.mass + o.mass);
      px += (dx / d) * overlap * share;
      py += (dy / d) * overlap * share;
    }
    e.x += px * 0.5;
    e.y += py * 0.5;
  }
}

function updateDasher(e: Enemy, ux: number, uy: number, d: number, speed: number, dt: number): void {
  e.stateT -= dt;
  switch (e.state) {
    case 0: // approach
      e.x += ux * speed * dt;
      e.y += uy * speed * dt;
      e.angle = atan2(uy, ux);
      if (d < 270 && e.stateT <= 0 && e.spawnT <= 0) {
        e.state = 1;
        e.stateT = 0.6;
        e.aimX = ux;
        e.aimY = uy;
      }
      break;
    case 1: // telegraph: track the player, then lock in
      if (e.stateT > 0.2) {
        e.aimX = ux;
        e.aimY = uy;
      }
      e.angle = atan2(e.aimY, e.aimX);
      if (e.stateT <= 0) {
        e.state = 2;
        e.stateT = 0.42;
      }
      break;
    case 2: // charge
      e.x += e.aimX * speed * 4.6 * dt;
      e.y += e.aimY * speed * 4.6 * dt;
      if (e.stateT <= 0) {
        e.state = 3;
        e.stateT = 0.7;
      }
      break;
    default: // recover
      e.x += ux * speed * 0.3 * dt;
      e.y += uy * speed * 0.3 * dt;
      if (e.stateT <= 0) {
        e.state = 0;
        e.stateT = 1.2;
      }
      break;
  }
}

function updateShooter(world: World, e: Enemy, ux: number, uy: number, d: number, speed: number, dt: number): void {
  let mv = 0;
  if (d > 340) mv = 1;
  else if (d < 240) mv = -0.8;
  // Strafe sideways while holding range.
  const side = e.id % 2 === 0 ? 1 : -1;
  e.x += (ux * mv - uy * side * 0.5) * speed * dt;
  e.y += (uy * mv + ux * side * 0.5) * speed * dt;
  e.angle += dt * 1.5;
  e.fireT -= dt;
  if (e.fireT <= 0 && d < 560 && e.spawnT <= 0) {
    e.fireT = e.elite ? 1.4 : 2.4;
    const a = atan2(uy, ux);
    if (e.elite) {
      for (let i = -1; i <= 1; i++) world.fireBullet(e.x, e.y, a + i * 0.22, 220, 10);
    } else {
      world.fireBullet(e.x, e.y, a, 210, 10);
    }
    world.events.push({ t: 'enemyshoot', x: e.x, y: e.y });
  }
}

/** Loot Courier: circles just out of reach, shies away from a chase, then bolts when its time is up. */
function updateCourier(world: World, e: Enemy, ux: number, uy: number, d: number, speed: number, dt: number): void {
  e.stateT -= dt;
  const bolting = e.stateT <= 0;
  let mx = -ux;
  let my = -uy;
  let sp: number = COURIER.flee;
  if (!bolting) {
    // Radial pull back onto its circle, plus a weave so it never flies a clean arc.
    const pull = d > COURIER.orbit ? Math.min(1.4, (d - COURIER.orbit) / 90) : Math.max(-0.8, (d - COURIER.orbit) / 160);
    const weave = 1 + 0.35 * sin(world.time * 2.3 + e.id);
    mx = -uy * e.state * weave + ux * pull;
    my = ux * e.state * weave + uy * pull;
    sp = speed;
  }
  const m = hypot(mx, my) || 1;
  e.x += (mx / m) * sp * dt;
  e.y += (my / m) * sp * dt;
  e.angle = atan2(my, mx);
  if (bolting && d > Math.max(world.effHalfW(), world.effHalfH()) + 120) e.dead = true;
}

function updateWarden(world: World, e: Enemy, ux: number, uy: number, speed: number, dt: number): void {
  const enraged = e.hp < e.maxHp * 0.5;
  e.x += ux * speed * dt;
  e.y += uy * speed * dt;
  e.angle += dt * (enraged ? 0.9 : 0.5);
  if (e.spawnT > 0) return;
  e.fireT -= dt;
  if (e.fireT <= 0) {
    e.fireT = enraged ? 2.2 : 3.4;
    e.state = (e.state + 1) % 2;
    burst(world, e, enraged ? 22 : 16, 150, e.state * 0.2 + e.angle, 9);
  }
  e.summonT -= dt;
  if (e.summonT <= 0) {
    e.summonT = 9;
    summonRing(world, e, 'swarmling', 10, 210);
  }
}

function updateHydra(world: World, e: Enemy, ux: number, uy: number, speed: number, dt: number): void {
  const enraged = e.hp < e.maxHp * 0.5;
  e.stateT -= dt;
  e.angle += dt * 2;
  switch (e.state) {
    case 0: // chase
      e.x += ux * speed * dt;
      e.y += uy * speed * dt;
      if (e.stateT <= 0 && e.spawnT <= 0) {
        e.state = 1;
        e.stateT = enraged ? 0.6 : 0.85;
      }
      break;
    case 1: // telegraph
      e.aimX = ux;
      e.aimY = uy;
      if (e.stateT <= 0) {
        e.state = 2;
        e.stateT = 0.65;
      }
      break;
    case 2: // charge
      e.x += e.aimX * 640 * dt;
      e.y += e.aimY * 640 * dt;
      if (e.stateT <= 0) {
        e.state = 3;
        e.stateT = 1.4;
        e.fireT = 0;
      }
      break;
    default: {
      // spiral volley
      e.fireT -= dt;
      if (e.fireT <= 0) {
        e.fireT = 0.1;
        const arms = enraged ? 5 : 3;
        const base = e.stateT * 4;
        for (let i = 0; i < arms; i++) world.fireBullet(e.x, e.y, base + (i / arms) * TAU, 160, 11, 7);
      }
      if (e.stateT <= 0) {
        e.state = 0;
        e.stateT = 2.2;
      }
      break;
    }
  }
}

function updateVoidHeart(world: World, e: Enemy, ux: number, uy: number, speed: number, dt: number): void {
  const enraged = e.hp < e.maxHp * 0.5;
  e.x += ux * speed * dt;
  e.y += uy * speed * dt;
  e.angle += dt * 0.6;
  if (e.spawnT > 0) return;
  e.fireT -= dt;
  if (e.fireT <= 0) {
    e.fireT = 0.15;
    e.aimX += 0.27;
    for (let i = 0; i < 3; i++) world.fireBullet(e.x, e.y, e.aimX + (i / 3) * TAU, 150, 12, 7);
    if (enraged) for (let i = 0; i < 2; i++) world.fireBullet(e.x, e.y, -e.aimX * 1.3 + (i / 2) * TAU, 130, 12, 7);
  }
  e.summonT -= dt;
  if (e.summonT <= 0) {
    e.summonT = 7;
    summonRing(world, e, 'dasher', enraged ? 8 : 5, 260);
  }
}
