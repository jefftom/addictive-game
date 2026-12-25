import { atan2, cos, hypot, sin } from '../core/dmath';
import { TAU } from '../core/math';
import { burst, sear, summonRing, type Beam } from './attacks';
import type { Enemy } from './types';
import type { World } from './world';

/** Every scheduled captain keeps one trick for the second half of its hull. */
const mad = (e: Enemy): boolean => e.hp < e.maxHp * 0.5;

/** Warden, state 1 = bars announced, 2 = bars shut. It closes the gate twice, the second time across the first gaps. */
export const GATE = { arms: 6, reach: 620, inner: 46, width: 8, warn: 1.15, again: 0.8, shut: 0.45, rest: 5.5, first: 1.2, hurt: 0.7 } as const;
/** Hydra: charges in a row once it is angry, how long it points before the later ones, and how long before each its aim is set. */
export const TRIPLE = { charges: 3, again: 0.45, lock: 0.25 } as const;
/** Void Heart, state 1 = breathing in. */
export const INHALE = { time: 1.7, radius: 235, reach: 640, pull: 95, hurt: 17, rest: 8, first: 2, ring: 26 } as const;

/** Rooted: a captain in the middle of these does not drift, burn or turn. */
export const planted = (e: Enemy): boolean => (e.kind === 'warden' || e.kind === 'voidheart' || e.kind === 'facetius') && e.state > 0;

export function gateBars(e: Enemy): Beam[] {
  if (e.kind !== 'warden' || e.state === 0) return [];
  const live = e.state === 2;
  const k = live ? 1 : 1 - e.stateT / (e.aimY > 0 ? GATE.again : GATE.warn);
  const out: Beam[] = [];
  for (let i = 0; i < GATE.arms; i++) {
    const a = e.aimX + (i / GATE.arms) * TAU;
    out.push({
      x1: e.x + cos(a) * GATE.inner, y1: e.y + sin(a) * GATE.inner,
      x2: e.x + cos(a) * GATE.reach, y2: e.y + sin(a) * GATE.reach, w: GATE.width, live, k,
    });
  }
  return out;
}

/** The Warden: rings of shots and drones. Below half, it plants itself and shuts the gate. */
export function updateWarden(world: World, e: Enemy, ux: number, uy: number, speed: number, dt: number): void {
  const angry = mad(e);
  if (e.state > 0) {
    e.kx = 0;
    e.ky = 0;
    e.stateT -= dt;
    if (e.stateT <= 0) {
      if (e.state === 1) {
        e.state = 2;
        e.stateT = GATE.shut;
        const b = gateBars(e)[0]!;
        world.events.push({ t: 'needle', x: b.x1, y: b.y1, x2: b.x2, y2: b.y2 });
      } else if (e.aimY === 0) {
        // Again, across the gaps it just left.
        e.aimY = 1;
        e.aimX += Math.PI / GATE.arms;
        e.state = 1;
        e.stateT = GATE.again;
      } else {
        e.state = 0;
        e.stateT = GATE.rest;
        e.fireT = 0.8;
      }
    }
    for (const b of gateBars(e)) sear(world, e, b, e.damage * GATE.hurt);
    return;
  }
  e.x += ux * speed * dt;
  e.y += uy * speed * dt;
  e.angle += dt * (angry ? 0.9 : 0.5);
  if (e.spawnT > 0) return;
  if (!angry) e.stateT = GATE.first;
  else e.stateT -= dt;
  if (e.stateT <= 0) {
    e.state = 1;
    e.stateT = GATE.warn;
    // One bar always points at the pilot: standing still is never the answer.
    e.aimX = atan2(uy, ux);
    e.aimY = 0;
    return;
  }
  e.fireT -= dt;
  if (e.fireT <= 0) {
    e.fireT = angry ? 2.2 : 3.4;
    burst(world, e, angry ? 22 : 16, 150, e.angle, 9);
  }
  e.summonT -= dt;
  if (e.summonT <= 0) {
    e.summonT = 9;
    summonRing(world, e, 'swarmling', 10, 210);
  }
}

/** The Hydra: chases, points, charges, sprays. Below half, all three heads want a turn. */
export function updateHydra(world: World, e: Enemy, ux: number, uy: number, speed: number, dt: number): void {
  const angry = mad(e);
  e.stateT -= dt;
  e.angle += dt * 2;
  switch (e.state) {
    case 0: // chase
      e.x += ux * speed * dt;
      e.y += uy * speed * dt;
      if (e.stateT <= 0 && e.spawnT <= 0) {
        e.state = 1;
        e.stateT = angry ? 0.6 : 0.85;
        // Charges still to come after this one.
        e.summonT = angry ? TRIPLE.charges - 1 : 0;
      }
      break;
    case 1: // telegraph: track the pilot, then lock in
      if (e.stateT > TRIPLE.lock) {
        e.aimX = ux;
        e.aimY = uy;
      }
      if (e.stateT <= 0) {
        e.state = 2;
        e.stateT = 0.65;
      }
      break;
    case 2: // charge
      e.x += e.aimX * 640 * dt;
      e.y += e.aimY * 640 * dt;
      if (e.stateT <= 0) {
        if (e.summonT > 0) {
          e.summonT--;
          e.state = 1;
          e.stateT = TRIPLE.again;
          break;
        }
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
        const arms = angry ? 5 : 3;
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

/** The Void Heart: a turning spiral and packs of darts. Below half, it breathes everything in and lets go. */
export function updateVoidHeart(world: World, e: Enemy, ux: number, uy: number, speed: number, dt: number): void {
  const angry = mad(e);
  e.angle += dt * 0.6;
  if (e.state === 1) {
    e.kx = 0;
    e.ky = 0;
    e.stateT -= dt;
    inhale(world, e, dt);
    if (e.stateT <= 0) {
      e.state = 0;
      e.stateT = INHALE.rest;
      e.fireT = 0.6;
      burst(world, e, INHALE.ring, 170, e.angle, 12);
    }
    return;
  }
  e.x += ux * speed * dt;
  e.y += uy * speed * dt;
  if (e.spawnT > 0) return;
  if (!angry) e.stateT = INHALE.first;
  else e.stateT -= dt;
  if (e.stateT <= 0) {
    e.state = 1;
    e.stateT = INHALE.time;
    world.addHazard({
      kind: 'inhale', x: e.x, y: e.y, r: INHALE.radius, fuse: INHALE.time,
      hurt: INHALE.hurt, damage: world.director.hpMult(world.time) * 30, owner: Math.max(0, e.tgt),
    });
    world.events.push({ t: 'inhale', x: e.x, y: e.y });
    return;
  }
  e.fireT -= dt;
  if (e.fireT <= 0) {
    e.fireT = 0.15;
    e.aimX += 0.27;
    for (let i = 0; i < 3; i++) world.fireBullet(e.x, e.y, e.aimX + (i / 3) * TAU, 150, 12, 7);
    if (angry) for (let i = 0; i < 2; i++) world.fireBullet(e.x, e.y, -e.aimX * 1.3 + (i / 2) * TAU, 130, 12, 7);
  }
  e.summonT -= dt;
  if (e.summonT <= 0) {
    e.summonT = 7;
    summonRing(world, e, 'dasher', angry ? 8 : 5, 260);
  }
}

/** Draws pilots in, weaker with distance and always slower than a ship can fly. A dash ignores it. */
function inhale(world: World, e: Enemy, dt: number): void {
  for (const p of world.players) {
    if (!world.isUp(p) || p.dashT > 0) continue;
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    const d = hypot(dx, dy) || 1;
    if (d > INHALE.reach || d < e.r) continue;
    const step = INHALE.pull * (1 - (0.6 * d) / INHALE.reach) * dt;
    p.x += (dx / d) * step;
    p.y += (dy / d) * step;
  }
}
