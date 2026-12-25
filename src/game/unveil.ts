import { hypot } from '../core/dmath';
import type { World } from './world';

/**
 * A weapon has become something else: the biggest thing a card can do. The run holds its breath, everything close
 * by is thrown clear, and the first shots of the new weapon are fired in slow motion.
 */
export const UNVEIL = {
  /** Seconds the run stands still while the two parts meet. */
  hold: 0.55,
  /** How slowly it starts again, and for how long. */
  slow: 0.35,
  after: 0.7,
  /** Room for the ship to come back to: how far, and how hard aliens are thrown (as knockback). */
  reach: 340,
  push: 900,
} as const;

export function unveil(world: World, pid: number): void {
  const p = world.players[pid]!;
  world.hitstop = Math.max(world.hitstop, UNVEIL.hold);
  world.slowmo(UNVEIL.slow, UNVEIL.after);
  for (const e of world.enemies) {
    if (e.dead || e.boss) continue;
    const dx = e.x - p.x, dy = e.y - p.y, d = hypot(dx, dy);
    if (d > UNVEIL.reach || d === 0) continue;
    const k = (UNVEIL.push * (1 - (d / UNVEIL.reach) * 0.6)) / e.mass / d;
    e.kx += dx * k;
    e.ky += dy * k;
  }
  for (const b of world.bullets) if (hypot(b.x - p.x, b.y - p.y) < UNVEIL.reach) b.dead = true;
}
