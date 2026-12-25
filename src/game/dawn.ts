import { hypot } from '../core/dmath';
import { VICTORY_TIME } from './content/enemies';
import { OVERBOARD } from './overboard';
import type { World } from './world';

/**
 * Ten minutes are up, and the light holds. It rolls out from the ships: the swarm goes down in it, shots go out, nobody
 * can be hurt, and whatever is lying about comes home. Captains stand their ground. Then the storm carries on, or not.
 */
export const DAWN = {
  /** Seconds it takes, and how fast it spreads (px/s). */
  for: 2.2,
  sweep: 650,
  /** Seconds before the end when everything on the floor sets off for the ship. */
  home: 1,
  /** The run holds its breath as the light breaks, and starts again slowly (real seconds). */
  hold: 0.35,
  slow: 0.35,
  after: 1,
  /** The last seconds are counted down, and the last half minute is announced. */
  count: 10,
  soon: 30,
} as const;

/** Whole seconds of the pilot's clock until the light holds; null where nobody is waiting for it. */
export function untilDawn(world: World): number | null {
  if (world.victory || world.gameOver || world.trial || world.party || world.director.row) return null;
  return Math.ceil((VICTORY_TIME - world.age) / world.pace);
}

/** How far the light has come. */
export const dawnReach = (world: World): number => (world.dawn > 0 ? (DAWN.for - world.dawn) * DAWN.sweep : 0);

export function breakDawn(world: World): void {
  const c = world.teamCenter();
  world.victory = true;
  world.dawn = DAWN.for;
  world.dawnX = c.x;
  world.dawnY = c.y;
  world.hitstop = Math.max(world.hitstop, DAWN.hold);
  world.slowmo(DAWN.slow, DAWN.after);
  world.events.push({ t: 'victory' });
  if (world.engine) {
    // It was still out there, and in this light it is easy to find.
    const p = world.players[0]!;
    world.engine = null;
    p.hp = p.stats.maxHp * OVERBOARD.hull;
  }
  for (const p of world.players) if (p.alive && p.downed) world.standUp(p);
}

export function updateDawn(world: World, dt: number): void {
  const before = world.dawn;
  world.dawn = Math.max(0, before - dt);
  const reach = (DAWN.for - world.dawn) * DAWN.sweep;
  const lit = (o: { x: number; y: number }): boolean => hypot(o.x - world.dawnX, o.y - world.dawnY) < reach;
  for (const p of world.players) p.invuln = Math.max(p.invuln, 0.2);
  for (const e of [...world.enemies]) if (!e.dead && !e.boss && lit(e)) world.killEnemy(e, false, Math.max(0, e.tgt));
  for (const b of world.bullets) if (lit(b)) b.dead = true;
  for (const h of world.hazards) if (lit(h)) h.hurt = 0;
  if (before > DAWN.home && world.dawn <= DAWN.home) world.magnetizeAll();
}
