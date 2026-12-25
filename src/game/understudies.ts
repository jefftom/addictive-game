import { atan2, cos, hypot, sin } from '../core/dmath';
import { TAU } from '../core/math';
import { fan, sear, summonRing, type Beam } from './attacks';
import type { Enemy } from './types';
import type { World } from './world';

/**
 * Three more capital ships. Any gate can be held by its usual keeper or by its
 * understudy, and each understudy is beaten with a different habit: walk with
 * the Loom's arms, keep off the Magpie's flight path, march with the Metronome's gap.
 */

export const LOOM = { arms: 3, armsMad: 4, reach: 430, inner: 40, width: 7, rest: 2.6, warn: 1.1, live: 3.6, turn: 0.46, turnMad: 0.62 } as const;
export const MAGPIE = { orbit: 270, perch: 3, warn: 0.8, swoop: 1.25, speed: 640, eggEvery: 0.15, eggRadius: 60, eggFuse: 1.05, eggHurt: 13, pull: 210, greed: 320, interest: 1.5 } as const;
export const METRONOME = { tempo: 1.5, tempoMad: 1.15, bullets: 32, gap: 1, gapMad: 0.85, step: 0.62, markRadius: 74, markFuse: 1.25, markHurt: 15 } as const;

const mad = (e: Enemy): boolean => e.hp < e.maxHp * 0.5;

export function loomBeams(e: Enemy): Beam[] {
  if (e.state === 0) return [];
  const live = e.state === 2;
  const n = mad(e) ? LOOM.armsMad : LOOM.arms;
  const k = live ? 1 : 1 - e.stateT / LOOM.warn;
  const out: Beam[] = [];
  for (let i = 0; i < n; i++) {
    const a = e.angle + (i / n) * TAU;
    out.push({
      x1: e.x + cos(a) * LOOM.inner, y1: e.y + sin(a) * LOOM.inner,
      x2: e.x + cos(a) * LOOM.reach, y2: e.y + sin(a) * LOOM.reach, w: LOOM.width, live, k,
    });
  }
  return out;
}

/** Madame Loom: throws a fan of pins, then plants herself and sweeps long cutting arms. */
export function updateLoom(world: World, e: Enemy, ux: number, uy: number, speed: number, dt: number): void {
  const angry = mad(e);
  if (e.spawnT > 0) return;
  e.stateT -= dt;
  switch (e.state) {
    case 0:
      e.x += ux * speed * dt;
      e.y += uy * speed * dt;
      e.angle += dt * 0.9;
      e.fireT -= dt;
      if (e.fireT <= 0) {
        e.fireT = angry ? 0.9 : 1.2;
        fan(world, e, angry ? 7 : 5, 190, atan2(uy, ux), 0.2, 9);
      }
      if (e.stateT <= 0) {
        e.state = 1;
        e.stateT = LOOM.warn;
        // Sweep the other way every time.
        e.aimX = e.aimX > 0 ? -1 : 1;
      }
      break;
    case 1:
      if (e.stateT <= 0) {
        e.state = 2;
        e.stateT = LOOM.live;
      }
      break;
    default:
      e.angle += e.aimX * (angry ? LOOM.turnMad : LOOM.turn) * dt;
      if (e.stateT <= 0) {
        e.state = 0;
        e.stateT = LOOM.rest;
        e.fireT = 0.7;
      }
      break;
  }
  for (const b of loomBeams(e)) sear(world, e, b, e.damage * 0.6);
  e.summonT -= dt;
  if (e.summonT <= 0) {
    e.summonT = 10;
    summonRing(world, e, 'swarmling', 9, 210);
  }
}

/** The Magpie: circles, hoovers up your shards, then swoops past laying a line of eggs that go off behind it. */
export function updateMagpie(world: World, e: Enemy, ux: number, uy: number, d: number, speed: number, dt: number): void {
  const angry = mad(e);
  steal(world, e, dt);
  e.stateT -= dt;
  switch (e.state) {
    case 0: {
      const pull = Math.max(-0.9, Math.min(1.4, (d - MAGPIE.orbit) / 110));
      const mx = -uy * 0.9 + ux * pull;
      const my = ux * 0.9 + uy * pull;
      const m = hypot(mx, my) || 1;
      e.x += (mx / m) * speed * dt;
      e.y += (my / m) * speed * dt;
      e.angle = atan2(my, mx);
      if (e.spawnT > 0) break;
      e.fireT -= dt;
      if (e.fireT <= 0) {
        e.fireT = angry ? 1 : 1.35;
        fan(world, e, angry ? 5 : 3, 210, atan2(uy, ux), 0.24, 10);
      }
      if (e.stateT <= 0) {
        e.state = 1;
        e.stateT = MAGPIE.warn;
        // Passes in this attack run.
        e.summonT = angry ? 2 : 1;
      }
      break;
    }
    case 1:
      if (e.stateT > 0.2) {
        e.aimX = ux;
        e.aimY = uy;
      }
      e.angle = atan2(e.aimY, e.aimX);
      if (e.stateT <= 0) {
        e.state = 2;
        e.stateT = MAGPIE.swoop;
        e.fireT = 0;
      }
      break;
    default:
      e.x += e.aimX * MAGPIE.speed * dt;
      e.y += e.aimY * MAGPIE.speed * dt;
      e.fireT -= dt;
      if (e.fireT <= 0) {
        e.fireT = MAGPIE.eggEvery;
        world.addHazard({
          kind: 'egg', x: e.x, y: e.y, r: MAGPIE.eggRadius, fuse: MAGPIE.eggFuse,
          hurt: MAGPIE.eggHurt, damage: world.director.hpMult(world.time) * 30, owner: Math.max(0, e.tgt),
        });
      }
      if (e.stateT <= 0) {
        e.summonT--;
        e.state = e.summonT > 0 ? 1 : 0;
        e.stateT = e.summonT > 0 ? MAGPIE.warn : MAGPIE.perch;
        e.fireT = 0.8;
      }
      break;
  }
}

/** Draws loose shards in and swallows them. They all come back, with interest, when it falls. */
function steal(world: World, e: Enemy, dt: number): void {
  for (const pk of world.pickups) {
    if (pk.dead || pk.kind !== 'xp' || pk.magnetized) continue;
    const dx = e.x - pk.x;
    const dy = e.y - pk.y;
    const d = hypot(dx, dy) || 1;
    if (d > MAGPIE.greed) continue;
    if (d < e.r) {
      e.hoard += pk.value;
      pk.dead = true;
      continue;
    }
    pk.x += (dx / d) * MAGPIE.pull * dt;
    pk.y += (dy / d) * MAGPIE.pull * dt;
  }
}

/** Signed turn from angle `a` to the middle of the nearest gap the Metronome will leave open next. */
export function gapCentre(e: Enemy, a: number): number {
  let best = Infinity;
  for (let g = 0; g < (mad(e) ? 2 : 1); g++) {
    let diff = e.aimX + g * Math.PI - a;
    while (diff > Math.PI) diff -= TAU;
    while (diff < -Math.PI) diff += TAU;
    if (Math.abs(diff) < Math.abs(best)) best = diff;
  }
  return best;
}

export const gapDistance = (e: Enemy, a: number): number => Math.abs(gapCentre(e, a));

export const gapWidth = (e: Enemy): number => (mad(e) ? METRONOME.gapMad : METRONOME.gap);

/** The Metronome: a wall of notes on every beat with one gap that walks round, and marked ground on every fourth. */
export function updateMetronome(world: World, e: Enemy, ux: number, uy: number, speed: number, dt: number): void {
  const angry = mad(e);
  e.x += ux * speed * dt;
  e.y += uy * speed * dt;
  if (e.spawnT > 0) return;
  e.fireT -= dt;
  if (e.fireT <= 0) {
    e.fireT += angry ? METRONOME.tempoMad : METRONOME.tempo;
    e.state = (e.state + 1) % 16;
    const accent = e.state % 4 === 0;
    world.events.push({ t: 'beat', x: e.x, y: e.y, accent });
    if (accent) markGround(world, e);
    else {
      const half = gapWidth(e) / 2;
      for (let i = 0; i < METRONOME.bullets; i++) {
        const a = (i / METRONOME.bullets) * TAU + e.state * 0.05;
        if (gapDistance(e, a) > half) world.fireBullet(e.x, e.y, a, 155, 11, 7);
      }
    }
    // Two bars one way, two bars back.
    e.aimX += (e.state < 8 ? 1 : -1) * METRONOME.step;
  }
  e.summonT -= dt;
  if (e.summonT <= 0) {
    e.summonT = 11;
    summonRing(world, e, 'dasher', angry ? 6 : 4, 260);
  }
}

/** The accent: a cross of blasts centred on every pilot. */
function markGround(world: World, e: Enemy): void {
  const damage = world.director.hpMult(world.time) * 30;
  for (const p of world.players) {
    if (!world.isUp(p)) continue;
    for (const [ox, oy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      world.addHazard({
        kind: 'beat', x: p.x + ox * 165, y: p.y + oy * 165, r: METRONOME.markRadius, fuse: METRONOME.markFuse,
        hurt: METRONOME.markHurt, damage, owner: Math.max(0, e.tgt),
      });
    }
  }
}

/** Opening move of the capital ships that count rather than chase. */
export function primeUnderstudy(e: Enemy, toPilot: number): void {
  if (e.kind === 'metronome') e.aimX = toPilot;
  else if (e.kind === 'loom') e.aimX = 1;
  else if (e.kind === 'magpie') e.stateT = MAGPIE.perch;
}
