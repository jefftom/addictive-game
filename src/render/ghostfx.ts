import { TAU, clamp } from '../core/math';
import type { World } from '../game/world';
import type { Ghost } from '../meta/ghosts';
import type { EntityFx } from './entityfx';

/** Nobody else in the arena wears it: paler than any paint, and cool, because it does no harm. */
export const GHOST_COLOR = '#b9c8ff';
const TAIL = { seconds: 0.5, points: 6 } as const;
/** Seconds the ship takes to dissolve where its path ends. */
const FADE = 0.9;

/** The pilot's own best attempt, flying along: a pale ship under everything that matters. */
export class GhostFx {
  private ghost: Ghost | null = null;
  private world: World | null = null;
  private ended = false;

  set(ghost: Ghost | null, world: World): void {
    this.ghost = ghost;
    this.world = world;
    this.ended = false;
  }

  /** Returns where and how the path ended, once, on the frame it does. */
  draw(ctx: CanvasRenderingContext2D, fx: EntityFx, world: World, scale: number): { x: number; y: number; result: number | null } | null {
    const g = this.ghost;
    if (!g || world !== this.world) return null;
    const over = world.time - g.length;
    if (over > FADE) return null;
    const pose = g.at(world.time), p = world.players[0]!;
    const fade = over > 0 ? 1 - over / FADE : 1;
    // On top of each other, only one of the two is flown.
    const near = clamp(Math.hypot(pose.x - p.x, pose.y - p.y) / 70, 0.25, 1);
    const alpha = fade * near;
    ctx.save();
    ctx.strokeStyle = GHOST_COLOR;
    ctx.lineCap = 'round';
    let from = pose;
    for (let i = 1; i <= TAIL.points && over <= 0; i++) {
      const to = g.at(world.time - (i / TAIL.points) * TAIL.seconds);
      ctx.globalAlpha = 0.35 * alpha * (1 - (i - 1) / TAIL.points);
      ctx.lineWidth = 4 * (1 - i / (TAIL.points + 1));
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
      from = to;
    }
    if (over > 0) {
      ctx.globalAlpha = 0.6 * fade;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pose.x, pose.y, 14 + 46 * (1 - fade), 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
    fx.drawVessel(ctx, g.ship, pose.x, pose.y, pose.angle, { accent: GHOST_COLOR, alpha: 0.5 * alpha, scale, thrust: clamp(pose.speed / 300, 0.2, 1.4) });
    if (over <= 0 || this.ended) return null;
    this.ended = true;
    return { x: pose.x, y: pose.y, result: g.result };
  }
}
