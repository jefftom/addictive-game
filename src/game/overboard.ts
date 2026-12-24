import { atan2, cos, exp, hypot, sin } from '../core/dmath';
import { TAU } from '../core/math';
import type { DamageCause, PlayerState, World } from './world';

/**
 * Engine overboard: the first time a lone pilot's hull gives out, the engine is thrown clear of the ship. The guns go
 * quiet and nothing can hurt a hull that is gone, only shove it about. Catch the engine before it goes cold and the
 * run flies on; miss it and it ends the way it would have. Squads pull each other out, and a Trial is one attempt.
 */
export const OVERBOARD = {
  /** Seconds until it has gone cold. */
  time: 3.7,
  /** How far it is thrown, and how quickly it slows down. */
  reach: 640,
  drag: 1.6,
  /** Seconds before it can be caught: it has to be out of the door first. */
  leave: 0.45,
  radius: 40,
  /** Hull it comes back with, and what every second to spare adds to that. Seconds of hot guns, and what a hit does meanwhile. */
  hull: 0.3,
  early: 0.1,
  hot: 4,
  shove: 340,
} as const;

/** Directions looked at, and half the width of the lane an alien must stay out of. */
const LANES = 12;
const LANE = 80;

export interface LooseEngine {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Seconds since it left. */
  t: number;
  cause: DamageCause;
}

/** Takes the place of the pilot's defeat. False if that stands. */
export function throwEngine(world: World, p: PlayerState, sx: number, sy: number, cause: DamageCause): boolean {
  if (world.coop || world.trial || world.engineSpent) return false;
  world.engineSpent = true;
  p.hp = 0;
  const a = clearLane(world, p, atan2(p.y - sy, p.x - sx));
  const v = OVERBOARD.reach * OVERBOARD.drag;
  world.engine = { x: p.x, y: p.y, vx: cos(a) * v, vy: sin(a) * v, t: 0, cause };
  world.returnDash(p);
  world.slowmo(0.25, 0.9);
  world.events.push({ t: 'overboard', x: p.x, y: p.y, dx: cos(a), dy: sin(a), pid: p.pid });
  return true;
}

/** The direction with the least in the way, away from what hit the ship if there is a choice. */
function clearLane(world: World, p: PlayerState, away: number): number {
  let best = away;
  let least = Infinity;
  for (let i = 0; i < LANES; i++) {
    // Straight away first, then ever further round on either side.
    const a = away + ((i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * TAU) / LANES;
    const ux = cos(a), uy = sin(a);
    let n = 0;
    for (const e of world.enemies) {
      if (e.dead) continue;
      const dx = e.x - p.x, dy = e.y - p.y;
      const along = dx * ux + dy * uy;
      if (along < 0 || along > OVERBOARD.reach + LANE || Math.abs(dx * uy - dy * ux) > LANE + e.r) continue;
      n += e.boss ? 8 : 1;
    }
    if (n < least) {
      least = n;
      best = a;
    }
  }
  return best;
}

export function updateEngine(world: World, dt: number): void {
  const g = world.engine;
  if (!g) return;
  const p = world.players[0]!;
  p.hp = 0;
  g.t += dt;
  const k = exp(-OVERBOARD.drag * dt);
  g.x += (g.vx * (1 - k)) / OVERBOARD.drag;
  g.y += (g.vy * (1 - k)) / OVERBOARD.drag;
  g.vx *= k;
  g.vy *= k;
  if (g.t > OVERBOARD.leave && hypot(g.x - p.x, g.y - p.y) < OVERBOARD.radius + p.r) {
    world.restart(p, OVERBOARD.time - g.t);
    return;
  }
  // A beat on every half second, for the ears and the hands.
  if (Math.floor(g.t * 2) > Math.floor((g.t - dt) * 2)) world.events.push({ t: 'cooling', left: OVERBOARD.time - g.t });
  if (g.t >= OVERBOARD.time) world.engineCold(p, g.cause);
}
