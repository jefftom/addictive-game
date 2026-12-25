import { cos, sin } from '../core/dmath';
import { TAU } from '../core/math';
import type { Rng } from '../core/rng';
import type { Enemy, ShapeId } from './types';
import type { World } from './world';

export const PARADE = {
  /** On the run's clock. The first surge comes at 0:40 of the storm, and from there on there is enough to shoot at. */
  at: [7, 15, 23, 31],
  before: 38,
  /** Between two of them, and beyond the edge of the view. */
  gap: 44,
  beyond: 90,
  /** They hurry while they are in step, and break up this close to a pilot. */
  hurry: 1.5,
  break: 230,
  /** Seconds to get them all, counted from their arrival. Then they march off again, this much faster than they fly. */
  time: 15,
  leave: 4.5,
  /** Of the XP to the next level, and score for each of them. */
  xp: 0.25,
  score: 40,
} as const;

const MARCHING = 1, LEAVING = 2;

/** Places on the grid, x to the right and y down. `turns`: the top leads the way in; the others stay upright, to be seen. */
export const SHAPES: Record<ShapeId, { turns: boolean; at: readonly (readonly [number, number])[] }> = {
  arrow: { turns: true, at: [[0, -1.5], [-1, -0.5], [1, -0.5], [-2, 0.5], [2, 0.5], [-3, 1.5], [3, 1.5]] },
  line: { turns: true, at: [[0, -3], [0.35, -2], [0, -1], [-0.35, 0], [0, 1], [0.35, 2], [0, 3]] },
  smile: { turns: false, at: [[-1, -1.6], [1, -1.6], [-2.1, 0.4], [-1.2, 1.3], [0, 1.7], [1.2, 1.3], [2.1, 0.4]] },
  heart: { turns: false, at: [[0, -0.7], [-1, -1.5], [1, -1.5], [-2, -0.8], [2, -0.8], [-1.6, 0.4], [1.6, 0.4], [-0.8, 1.3], [0.8, 1.3], [0, 2.1]] },
  ring: { turns: false, at: Array.from({ length: 8 }, (_, i): [number, number] => [1.6 * cos((i / 8) * TAU), 1.6 * sin((i / 8) * TAU)]) },
};

interface Squad {
  id: number;
  shape: ShapeId;
  left: number;
  until: number;
}

/**
 * The aliens arrive in step: a few drifters in a shape, before the storm gets going. Whoever destroys all of one gets a
 * bonus; ignoring them costs nothing. They run on their own seeded stream and to the clock, so that everybody who flies
 * the same seed meets the same ones.
 */
export class Parades {
  private readonly shapes: ShapeId[];
  private readonly squads: Squad[] = [];
  private n = 0;
  private seq = 0;

  constructor(private readonly rng: Rng, private readonly on: boolean) {
    this.shapes = rng.shuffle(Object.keys(SHAPES) as ShapeId[]);
  }

  update(world: World): void {
    // A pilot who cannot cope with one is not left with all of them.
    while (this.squads.length > 0 && world.time > this.squads[0]!.until) {
      const { id } = this.squads.shift()!;
      for (const e of world.enemies) if (e.parade === id) e.state = LEAVING;
    }
    if (!this.on || this.n >= PARADE.at.length || world.time < PARADE.at[this.n]! || world.age > PARADE.before) return;
    const shape = this.shapes[this.n++]!;
    // A squad gets one from either side.
    const a = this.rng.next() * TAU;
    this.send(world, shape, a);
    if (world.coop) this.send(world, shape, a + TAU / 2);
  }

  private send(world: World, shape: ShapeId, a: number): void {
    const c = world.teamCenter();
    const ux = cos(a), uy = sin(a);
    const edge = Math.min(world.effHalfW() / Math.max(1e-6, Math.abs(ux)), world.effHalfH() / Math.max(1e-6, Math.abs(uy)));
    const d = world.clearRadius(c.x, c.y, a, edge + PARADE.beyond);
    const x = c.x + ux * d, y = c.y + uy * d;
    const { at, turns } = SHAPES[shape];
    const squad: Squad = { id: ++this.seq, shape, left: 0, until: world.time + PARADE.time };
    for (const [gx, gy] of at) {
      // Up on the grid is the way in: towards the pilots, against (ux, uy).
      const ox = PARADE.gap * (turns ? uy * -gx + ux * gy : gx);
      const oy = PARADE.gap * (turns ? ux * gx + uy * gy : gy);
      const e = world.spawnEnemy('drifter', x + ox, y + oy);
      if (!e) continue;
      e.parade = squad.id;
      e.state = MARCHING;
      e.aimX = ox;
      e.aimY = oy;
      squad.left++;
    }
    if (squad.left > 0) this.squads.push(squad);
  }

  /** One of them was destroyed. */
  fell(world: World, e: Enemy, pid: number): void {
    const i = this.squads.findIndex((s) => s.id === e.parade);
    const squad = this.squads[i];
    if (!squad || --squad.left > 0) return;
    this.squads.splice(i, 1);
    const n = SHAPES[squad.shape].at.length;
    world.runStats.parades++;
    world.addScore(Math.round(PARADE.score * n * world.scoreMult()));
    for (let k = 0; k < 6; k++) world.dropXp(e.x, e.y, (world.xpNext * PARADE.xp) / 6);
    world.events.push({ t: 'parade', shape: squad.shape, x: e.x, y: e.y, n, pid });
  }
}

/** In step they fly at their own place beside the pilot, so the shape holds; `d` away from one, they break it up. */
export function inStep(e: Enemy, d: number): boolean {
  if (e.parade === 0 || e.state !== MARCHING) return false;
  if (d < PARADE.break) e.state = 0;
  return e.state === MARCHING;
}

/** Nobody got them all in time, and the parade is over. */
export const leaving = (e: Enemy): boolean => e.parade > 0 && e.state === LEAVING;
