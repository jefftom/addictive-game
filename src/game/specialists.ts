import { atan2, cos, hypot, sin } from '../core/dmath';
import { sear, type Beam } from './attacks';
import type { Enemy } from './types';
import type { World } from './world';

/**
 * The Lattice's specialists: from the first gate on, one new kind per stretch of
 * the run, each asking for a different answer. Fuse Pods want to be lured,
 * Parasols hunted first, Needlers sidestepped and Tether Twins split up.
 */

export const POPPER = {
  /** Lights its fuse this close to a pilot. */
  trigger: 96,
  fuse: 0.9,
  /** Shot down instead: a shorter fuse where it fell. */
  dropFuse: 0.5,
  radius: 92,
  hurt: 13,
  /** Damage to aliens, as a multiple of its own hull. */
  share: 4,
} as const;

export const NEEDLER = { range: 430, reach: 940, aim: 1.05, lock: 0.34, shot: 0.12, reload: 3.4, width: 6 } as const;

export const PARASOL = { radius: 128, /** Damage that still gets through the dome. */ through: 0.4, range: 270 } as const;

export const TETHER = { reach: 440, spread: 165, off: 1.5, warn: 0.8, on: 2, width: 5 } as const;

export const domeRadius = (e: Enemy): number => PARASOL.radius * (e.elite ? 1.3 : 1);

/** True under the dome of a living Parasol. Domes never cover each other or a capital ship. */
export function sheltered(world: World, e: Enemy): boolean {
  if (e.boss || e.kind === 'parasol') return false;
  for (const p of world.parasols) {
    if (p.dead || p.spawnT > 0) continue;
    const r = domeRadius(p);
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    if (dx * dx + dy * dy <= r * r) return true;
  }
  return false;
}

/** The other half of a Tether pair, or null once it is gone. */
export function mateOf(world: World, e: Enemy): Enemy | null {
  if (e.mate < 0) return null;
  for (const o of world.enemies) if (o.id === e.mate) return o.dead ? null : o;
  return null;
}

/** Beams (live or announced) of a Needler, or of the leading half of a Tether pair. */
export function specialistBeams(world: World, e: Enemy): Beam[] {
  if (e.kind === 'needler') {
    if (e.state !== 1 && e.state !== 2) return [];
    const live = e.state === 2;
    const k = live ? 1 : 1 - e.stateT / NEEDLER.aim;
    const a = atan2(e.aimY, e.aimX);
    return (e.elite ? [-0.2, 0, 0.2] : [0]).map((off) => ({
      x1: e.x, y1: e.y, x2: e.x + cos(a + off) * NEEDLER.reach, y2: e.y + sin(a + off) * NEEDLER.reach, w: NEEDLER.width, live, k,
    }));
  }
  if (e.kind === 'tether' && e.state > 0 && e.id < e.mate) {
    const o = mateOf(world, e);
    if (!o || hypot(o.x - e.x, o.y - e.y) > TETHER.reach) return [];
    const live = e.state === 2;
    return [{ x1: e.x, y1: e.y, x2: o.x, y2: o.y, w: TETHER.width, live, k: live ? 1 : 1 - e.stateT / TETHER.warn }];
  }
  return [];
}

/** Fuse Pod: runs in, stops short, and goes off. It takes its neighbours with it. */
export function updatePopper(world: World, e: Enemy, ux: number, uy: number, d: number, speed: number, dt: number): void {
  e.stateT -= dt;
  if (e.state === 1) {
    // Rooted while lit; its own blast finishes it. A warded one survives that and tries again.
    e.kx = 0;
    e.ky = 0;
    if (e.stateT <= -0.1) {
      e.state = 0;
      e.stateT = 1.2;
    }
    return;
  }
  e.x += ux * speed * dt;
  e.y += uy * speed * dt;
  e.angle += dt * 3;
  if (d < POPPER.trigger && e.spawnT <= 0 && e.stateT <= 1) {
    e.state = 1;
    e.stateT = POPPER.fuse;
    lightFuse(world, e, POPPER.fuse, Math.max(0, e.tgt));
  }
}

function lightFuse(world: World, e: Enemy, fuse: number, owner: number): void {
  world.addHazard({
    kind: 'popper', x: e.x, y: e.y, r: POPPER.radius * (e.elite ? 1.35 : 1), fuse,
    hurt: POPPER.hurt, damage: e.maxHp * POPPER.share, owner,
  });
}

/** Needler: keeps its distance, draws a line on a pilot, holds it still, fires along it. */
export function updateNeedler(world: World, e: Enemy, ux: number, uy: number, d: number, speed: number, dt: number): void {
  e.stateT -= dt;
  switch (e.state) {
    case 0: {
      const mv = d > NEEDLER.range ? 1 : d < NEEDLER.range * 0.7 ? -0.9 : 0;
      const side = e.id % 2 === 0 ? 1 : -1;
      e.x += (ux * mv - uy * side * 0.35) * speed * dt;
      e.y += (uy * mv + ux * side * 0.35) * speed * dt;
      e.angle = atan2(uy, ux);
      if (e.stateT > 0 || e.spawnT > 0 || d > NEEDLER.range * 1.35) break;
      // Only a few may aim at once, so there is always a way out.
      let aiming = 0;
      for (const o of world.enemies) if (!o.dead && o.kind === 'needler' && o.state === 1) aiming++;
      if (aiming >= 1 + world.players.length) {
        e.stateT = 0.4;
        break;
      }
      e.state = 1;
      e.stateT = NEEDLER.aim;
      e.aimX = ux;
      e.aimY = uy;
      break;
    }
    case 1:
      if (e.stateT > NEEDLER.lock) {
        e.aimX = ux;
        e.aimY = uy;
      }
      e.angle = atan2(e.aimY, e.aimX);
      if (e.stateT <= 0) {
        e.state = 2;
        e.stateT = NEEDLER.shot;
        const b = specialistBeams(world, e)[0]!;
        world.events.push({ t: 'needle', x: b.x1, y: b.y1, x2: b.x2, y2: b.y2 });
      }
      break;
    default:
      if (e.stateT <= 0) {
        e.state = 0;
        e.stateT = NEEDLER.reload;
      }
      break;
  }
  for (const b of specialistBeams(world, e)) sear(world, e, b, e.damage);
}

/** Parasol: floats behind the front line and keeps the rain off everyone near it. */
export function updateParasol(e: Enemy, ux: number, uy: number, d: number, speed: number, dt: number): void {
  const mv = d > PARASOL.range ? 1 : d < PARASOL.range * 0.75 ? -0.7 : 0;
  e.x += (ux * mv - uy * 0.25) * speed * dt;
  e.y += (uy * mv + ux * 0.25) * speed * dt;
  e.angle += dt * 0.8;
}

/** Tether Twins: flank a pilot and string a cutting beam between them. One alone just charges. */
export function updateTether(world: World, e: Enemy, tx: number, ty: number, ux: number, uy: number, speed: number, dt: number): void {
  const mate = mateOf(world, e);
  if (!mate) {
    e.mate = -1;
    e.state = 0;
    e.x += ux * speed * 1.25 * dt;
    e.y += uy * speed * 1.25 * dt;
    e.angle += dt * 6;
    return;
  }
  const lead = e.id < mate.id;
  // The pair turns slowly around its pilot; both halves derive the same line from the lead's id.
  const a = (lead ? e.id : mate.id) * 1.7 + world.time * 0.35;
  const side = lead ? 1 : -1;
  const dx = tx + cos(a) * TETHER.spread * side - e.x;
  const dy = ty + sin(a) * TETHER.spread * side - e.y;
  const d = hypot(dx, dy) || 1;
  const step = Math.min(d, speed * dt);
  e.x += (dx / d) * step;
  e.y += (dy / d) * step;
  e.angle = atan2(mate.y - e.y, mate.x - e.x);
  if (!lead || e.spawnT > 0) return;
  e.stateT -= dt;
  if (e.stateT <= 0) {
    e.state = (e.state + 1) % 3;
    e.stateT = e.state === 0 ? TETHER.off : e.state === 1 ? TETHER.warn : TETHER.on;
  }
  for (const b of specialistBeams(world, e)) sear(world, e, b, e.damage);
}

/** Everything a specialist does on the way out. */
export function specialistDeath(world: World, e: Enemy, owner: number): void {
  if (e.kind === 'popper' && e.state !== 1) lightFuse(world, e, POPPER.dropFuse, owner);
  else if (e.kind === 'parasol') world.events.push({ t: 'domebreak', x: e.x, y: e.y, r: domeRadius(e) });
}
