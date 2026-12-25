import { TAU, clamp } from '../core/math';
import { FUSION } from '../game/content/fusions';
import { WEAPONS } from '../game/content/weapons';
import { fused } from '../game/fusions';
import type { Mine, Patch, Projectile } from '../game/types';
import type { PlayerState, World } from '../game/world';
import { PAL } from './palette';
import { seen, type ViewRect } from './view';

const LOOP_TIME = 0.55;
/** How close to an old piece of trail the "close it here" mark shows up. */
const LOOP_HINT = 230;

interface Loop {
  points: readonly number[];
  x: number;
  y: number;
  color: string;
  t: number;
}

/** Whatever two fused weapons do that neither did before. Reads the sim, never changes it. */
export class FusionFx {
  private loops: Loop[] = [];

  clear(): void {
    this.loops = [];
  }

  loop(points: readonly number[], evolved: boolean): void {
    let x = 0, y = 0;
    for (let i = 0; i < points.length; i += 2) {
      x += points[i]!;
      y += points[i + 1]!;
    }
    const n = points.length / 2;
    this.loops.push({ points, x: x / n, y: y / n, color: evolved ? '#ffc46a' : WEAPONS.wake.color, t: 0 });
  }

  update(dt: number): void {
    for (const l of this.loops) l.t += dt;
    this.loops = this.loops.filter((l) => l.t < LOOP_TIME);
  }

  /** Under the enemies. */
  drawGround(ctx: CanvasRenderingContext2D, world: World, time: number, view: ViewRect, flashes: boolean): void {
    for (const l of this.loops) this.burning(ctx, l, flashes);
    for (const m of world.mines) if (m.giant && seen(view, m.x, m.y, m.radius * 1.4)) this.hole(ctx, m, time);
    for (const p of world.players) if (world.isUp(p) && fused(p.build, 'ringoffire')) this.closeHere(ctx, world, p, time);
  }

  /** Over the enemies. */
  drawOver(ctx: CanvasRenderingContext2D, world: World, time: number, view: ViewRect): void {
    this.tails(ctx, world, time, view);
    for (const pr of world.projectiles) if (pr.parcel && seen(view, pr.x, pr.y, 40)) this.crate(ctx, pr, time);
    ctx.globalAlpha = 1;
  }

  /** Ring of Fire: the outline falls in on itself three times over. */
  private burning(ctx: CanvasRenderingContext2D, l: Loop, flashes: boolean): void {
    const k = l.t / LOOP_TIME;
    const trace = (size: number): void => {
      ctx.beginPath();
      for (let i = 0; i < l.points.length; i += 2) ctx.lineTo(l.x + (l.points[i]! - l.x) * size, l.y + (l.points[i + 1]! - l.y) * size);
      ctx.closePath();
    };
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round';
    trace(1);
    ctx.fillStyle = l.color;
    ctx.globalAlpha = (flashes ? 0.3 : 0.1) * (1 - k) ** 2;
    ctx.fill();
    ctx.strokeStyle = l.color;
    for (let i = 0; i < 3; i++) {
      const u = clamp(k * 1.5 - i * 0.2, 0, 1);
      if (u >= 1) continue;
      trace(1 - u * u);
      ctx.globalAlpha = 0.8 * (1 - u);
      ctx.lineWidth = 5 - i;
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Where to steer to close the loop: a small mark on the trail, in the colour of "go here". */
  private closeHere(ctx: CanvasRenderingContext2D, world: World, p: PlayerState, time: number): void {
    let best: Patch | null = null;
    let bestD = LOOP_HINT;
    for (let i = world.patches.length - 1; i >= 0; i--) {
      const f = world.patches[i]!;
      if (f.owner !== p.pid || f.pool) continue;
      if (f.spent) break;
      if (f.max - f.life < FUSION.ringoffire.gap * 1.6 || f.life < 0.35) continue;
      const d = Math.hypot(f.x - p.x, f.y - p.y);
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    if (!best) return;
    const r = 10 + 2 * Math.sin(time * 10);
    ctx.save();
    ctx.globalAlpha = 0.85 * clamp((LOOP_HINT - bestD) / 60, 0, 1);
    ctx.strokeStyle = '#7ff9ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(best.x, best.y - r);
    ctx.lineTo(best.x + r, best.y);
    ctx.lineTo(best.x, best.y + r);
    ctx.lineTo(best.x - r, best.y);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  /** Special Delivery, opened: dark in the middle, with everything winding down into it. */
  private hole(ctx: CanvasRenderingContext2D, m: Mine, time: number): void {
    const left = clamp(m.pullT / FUSION.delivery.pull, 0, 1);
    const grow = Math.min(1, (1 - left) * 5);
    const reach = m.radius * 1.3 * grow;
    const core = m.radius * 0.17 * grow * (0.75 + 0.25 * left);
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.strokeStyle = WEAPONS.mines.color;
    ctx.lineCap = 'round';
    ctx.lineWidth = 2;
    for (let arm = 0; arm < 7; arm++) {
      const turn = (arm / 7) * TAU + time * 3.4;
      // Each arm is a streak sliding inwards along its spiral.
      const from = 1 - ((time * 1.3 + arm * 0.39) % 1);
      ctx.globalAlpha = 0.6 * Math.sin(Math.PI * clamp(from, 0, 1));
      ctx.beginPath();
      for (let i = 0; i <= 8; i++) {
        const u = from - i * 0.05;
        if (u <= 0) break;
        const r = core + (reach - core) * u;
        const a = turn - u * 3.2;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = '#04040c';
    ctx.beginPath();
    ctx.arc(0, 0, core, 0, TAU);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#eaffd0';
    ctx.stroke();
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 2;
    ctx.strokeStyle = WEAPONS.mines.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, core * 2.1, core * 0.6, -0.4, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  /** The Shoal: every bolt gets a tail to swim with. */
  private tails(ctx: CanvasRenderingContext2D, world: World, time: number, view: ViewRect): void {
    ctx.beginPath();
    let any = false;
    for (const pr of world.projectiles) {
      if (pr.bite === undefined || !seen(view, pr.x, pr.y, 30)) continue;
      any = true;
      const a = Math.atan2(pr.vy, pr.vx) + Math.PI;
      const wag = Math.sin(time * 26 + pr.x * 0.05) * 0.5;
      const bx = pr.x + Math.cos(a) * pr.r * 1.6, by = pr.y + Math.sin(a) * pr.r * 1.6;
      for (const side of [-0.55, 0.55]) {
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(a + wag + side) * pr.r * 2, by + Math.sin(a + wag + side) * pr.r * 2);
      }
    }
    if (!any) return;
    ctx.globalAlpha = 0.65;
    ctx.strokeStyle = PAL.bolt;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  /** A present, with a ribbon. */
  private crate(ctx: CanvasRenderingContext2D, pr: Projectile, time: number): void {
    const s = pr.r;
    ctx.save();
    ctx.translate(pr.x, pr.y);
    ctx.rotate(Math.sin(time * 7) * 0.25);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#3a2f5e';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.rect(-s, -s * 0.8, s * 2, s * 1.7);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = WEAPONS.mines.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.8);
    ctx.lineTo(0, s * 0.9);
    ctx.moveTo(-s, 0);
    ctx.lineTo(s, 0);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(-s * 0.4, -s * 1.05, s * 0.4, s * 0.24, 0.4, 0, TAU);
    ctx.ellipse(s * 0.4, -s * 1.05, s * 0.4, s * 0.24, -0.4, Math.PI, Math.PI + TAU);
    ctx.stroke();
    ctx.restore();
  }
}
