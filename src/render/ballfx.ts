import { clamp } from '../core/math';
import { BALL } from '../game/content/ships';
import { ballRadius } from '../game/ball';
import type { PlayerState, World } from '../game/world';
import { mix, paintBall, rgba } from './vessels';

const TRAIL = 9;
const LINK = 13;

interface Tow {
  /** Where the ball has just been, newest last. */
  trail: number[];
  /** Which way a slack chain hangs, eased between -1 and 1. */
  sag: number;
  /** Drawn size against the ball's own: the ultimate's is far bigger. */
  size: number;
  /** A moment of light after a hit. */
  ring: number;
}

/** The Wide Load's wrecking ball and its chain. Reads the sim, never changes it. */
export class BallFx {
  private tows: Tow[] = [];

  clear(): void {
    this.tows = [];
  }

  /** The ball hit something. */
  hit(pid: number, v: number): void {
    const tow = this.tows[pid];
    if (tow) tow.ring = Math.max(tow.ring, clamp(v / BALL.max, 0.25, 1));
  }

  update(world: World, dt: number): void {
    for (const p of world.players) {
      const b = p.ball;
      if (!b) {
        delete this.tows[p.pid];
        continue;
      }
      const big = p.ult === 'swing' && p.ultT > 0;
      const tow = (this.tows[p.pid] ??= { trail: [], sag: 0, size: 1, ring: 0 });
      tow.trail.push(b.x, b.y);
      if (tow.trail.length > TRAIL * 2) tow.trail.splice(0, tow.trail.length - TRAIL * 2);
      const side = Math.sign((b.x - p.x) * b.vy - (b.y - p.y) * b.vx) || 1;
      tow.sag += (-side - tow.sag) * Math.min(1, dt * 7);
      tow.size += ((big ? BALL.swell : 1) - tow.size) * Math.min(1, dt * 9);
      tow.ring = Math.max(0, tow.ring - dt * 4.5);
    }
  }

  /** Under the ships, over the aliens. */
  draw(ctx: CanvasRenderingContext2D, world: World, colors: (p: PlayerState) => string): void {
    for (const p of world.players) {
      const b = p.ball;
      const tow = this.tows[p.pid];
      if (!b || !tow || !p.alive) continue;
      const color = colors(p);
      const r = ballRadius(p) * tow.size;
      const v = Math.hypot(b.vx, b.vy);
      const heat = clamp((v - BALL.swat) / (BALL.max * 0.75 - BALL.swat), 0, 1);
      ctx.save();
      if (p.downed) ctx.globalAlpha = 0.35;
      this.streak(ctx, tow.trail, r, color, clamp((v - BALL.floor) / 500, 0, 1));
      this.chain(ctx, p.x, p.y, b.x, b.y, b.len, tow.sag, color);

      paintBall(ctx, b.x, b.y, r, color, Math.max(heat, tow.ring));
      ctx.restore();
    }
  }

  /** One tapering ribbon through the last few positions. */
  private streak(ctx: CanvasRenderingContext2D, trail: readonly number[], r: number, color: string, k: number): void {
    const n = trail.length / 2;
    if (k <= 0 || n < 3) return;
    const left: number[] = [];
    const right: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1) * 2;
      const b = Math.min(n - 1, i + 1) * 2;
      const dx = trail[b]! - trail[a]!;
      const dy = trail[b + 1]! - trail[a + 1]!;
      const d = Math.hypot(dx, dy) || 1;
      const w = r * 0.92 * Math.sqrt(i / (n - 1));
      left.push(trail[i * 2]! - (dy / d) * w, trail[i * 2 + 1]! + (dx / d) * w);
      right.push(trail[i * 2]! + (dy / d) * w, trail[i * 2 + 1]! - (dx / d) * w);
    }
    const g = ctx.createLinearGradient(trail[0]!, trail[1]!, trail[n * 2 - 2]!, trail[n * 2 - 1]!);
    g.addColorStop(0, rgba(color, 0));
    g.addColorStop(1, rgba(color, 0.42 * k));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(left[0]!, left[1]!);
    for (let i = 1; i < n; i++) ctx.lineTo(left[i * 2]!, left[i * 2 + 1]!);
    for (let i = n - 1; i >= 0; i--) ctx.lineTo(right[i * 2]!, right[i * 2 + 1]!);
    ctx.closePath();
    ctx.fill();
  }

  private chain(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, len: number, sag: number, color: string): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const d = Math.hypot(dx, dy) || 1;
    const drop = Math.min(46, Math.sqrt(Math.max(0, len * len - d * d)) * 0.55) * sag;
    const cx = (x0 + x1) / 2 - (dy / d) * drop;
    const cy = (y0 + y1) / 2 + (dx / d) * drop;
    ctx.lineCap = 'butt';
    for (const [w, style, dash] of [[5, '#0b1020', []], [3.4, mix(color, '#31405c', 0.45), [LINK * 0.62, LINK * 0.38]], [1.2, '#dfe8f7', [LINK * 0.62, LINK * 0.38]]] as const) {
      ctx.lineWidth = w;
      ctx.strokeStyle = style;
      ctx.setLineDash(dash as unknown as number[]);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(cx, cy, x1, y1);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
}
