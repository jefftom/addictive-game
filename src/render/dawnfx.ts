import { TAU, clamp, ease } from '../core/math';
import { DAWN, dawnReach } from '../game/dawn';
import type { World } from '../game/world';
import { FONT_DISPLAY } from './palette';

const GOLD = '255,216,107';
const RAYS = 18;

/** The last seconds before the light holds, and the light itself. */
export class DawnFx {
  /** Seconds left on the last picture, and real seconds since that number came up. */
  private n = Infinity;
  private since = 0;
  private spin = 0;

  clear(): void {
    this.n = Infinity;
    this.spin = 0;
  }

  /** Real seconds. True when the last half minute has just begun. */
  update(dt: number, left: number | null): boolean {
    this.since += dt;
    this.spin += dt * 0.35;
    const n = left ?? Infinity;
    if (n === this.n) return false;
    const soon = this.n > DAWN.soon && this.n < Infinity && n <= DAWN.soon && n > DAWN.count;
    this.n = n;
    this.since = 0;
    return soon;
  }

  /** On the floor of the arena, under everybody: ten, nine, eight. `w`, `h` in px of this canvas. */
  drawCount(ctx: CanvasRenderingContext2D, w: number, h: number, flashes: boolean): void {
    if (this.n > DAWN.count || this.n < 1) return;
    const k = clamp(this.since / 0.9, 0, 1), px = Math.min(w * 0.62, h * 0.66) * (1.16 - 0.16 * ease.outCubic(clamp(this.since / 0.25, 0, 1)));
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, w / 2, h * 0.54);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${px}px ${FONT_DISPLAY}`;
    // Brighter as it gets closer.
    const near = 1 - this.n / (DAWN.count + 4), a = flashes ? 1 - 0.45 * k : 0.65;
    ctx.fillStyle = `rgba(${GOLD},${(0.07 + 0.1 * near) * a})`;
    ctx.fillText(String(this.n), 0, 0);
    ctx.strokeStyle = `rgba(${GOLD},${(0.25 + 0.35 * near) * a})`;
    ctx.lineWidth = px * 0.012;
    ctx.strokeText(String(this.n), 0, 0);
    ctx.restore();
  }

  /** In world units, on top of the swarm it rolls over. */
  draw(ctx: CanvasRenderingContext2D, world: World, flashes: boolean): void {
    const r = dawnReach(world);
    if (world.dawn <= 0 || r <= 0) return;
    const fade = clamp(world.dawn / 0.7, 0, 1), soft = flashes ? 1 : 0.5;
    ctx.save();
    ctx.translate(world.dawnX, world.dawnY);
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, `rgba(${GOLD},${0.16 * fade * soft})`);
    g.addColorStop(0.8, `rgba(${GOLD},${0.05 * fade * soft})`);
    g.addColorStop(0.97, `rgba(255,240,200,${0.34 * fade * soft})`);
    g.addColorStop(1, `rgba(${GOLD},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    // The beams of the beacon, turning.
    const beam = ctx.createRadialGradient(0, 0, 30, 0, 0, r);
    beam.addColorStop(0, `rgba(255,240,200,${0.34 * fade * soft})`);
    beam.addColorStop(1, `rgba(${GOLD},0)`);
    ctx.fillStyle = beam;
    for (let i = 0; i < RAYS; i++) {
      const a = (i / RAYS) * TAU + this.spin, wide = i % 3 ? 0.035 : 0.075;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, a - wide, a + wide);
      ctx.fill();
    }
    ctx.strokeStyle = `rgba(255,246,220,${0.9 * fade})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = `rgba(${GOLD},${0.4 * fade})`;
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(0, r - 10), 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
}
