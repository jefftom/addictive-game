import { TAU, clamp } from '../core/math';
import { GAS, HOLE, THUNDER, WEATHER } from '../game/content/weather';
import type { Front } from '../game/types';
import type { World } from '../game/world';
import { seen, type ViewRect } from './view';

const CUE = '#7ff9ff';
const BITE = '#ff9f43';
/** Shades of a cloud: dusty, so the bright hulls inside it stay easy to see. */
const SHADES = ['168,92,96', '128,66,104', '206,138,112'] as const;

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.5, r), 0, TAU);
}

/** One painted cloud, many small puffs along a few loose curls. Stamped twice at different angles for depth. */
function paintCloud(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 320;
  const ctx = c.getContext('2d')!;
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 90; i++) {
    const curl = i % 5;
    const u = (i / 90 + curl * 0.13) % 1;
    const a = curl * 1.26 + u * 2.6 + Math.sin(i * 12.9) * 0.35;
    const d = 18 + 104 * Math.sqrt(u) + Math.sin(i * 7.7) * 14;
    const r = Math.min(156 - d, 16 + 26 * (0.5 + 0.5 * Math.sin(i * 4.1)));
    const x = 160 + Math.cos(a) * d;
    const y = 160 + Math.sin(a) * d;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${SHADES[i % 3]},0.2)`);
    g.addColorStop(1, `rgba(${SHADES[i % 3]},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  return c;
}

/** Local weather: gas, sinkholes, lightning and the charge a ship carries. Reads the sim, never changes it; the caller sets the world transform. */
export class WeatherFx {
  private cloud: HTMLCanvasElement | null = null;

  /** Under the ships. */
  drawGround(ctx: CanvasRenderingContext2D, world: World, time: number, view: ViewRect): void {
    const list = world.weather.list;
    if (list.length === 0) return;
    ctx.save();
    for (const f of list) {
      if (!seen(view, f.x, f.y, f.id === 'sinkhole' ? HOLE.reach : GAS.draw)) continue;
      if (f.id === 'gas') this.gas(ctx, world, f, time);
      else if (f.id === 'sinkhole') this.hole(ctx, f, time);
      else this.target(ctx, world, f);
    }
    ctx.restore();
  }

  private gas(ctx: CanvasRenderingContext2D, world: World, f: Front, time: number): void {
    this.cloud ??= paintCloud();
    const lit = f.lit >= 0;
    const k = lit ? clamp(f.lit / GAS.breath, 0, 1) : 0;
    const fade = clamp(Math.min(f.t / GAS.in, lit ? 1 : (GAS.life - f.t) / 2), 0, 1);
    ctx.globalCompositeOperation = 'lighter';
    // Drawing breath it pulls together and brightens.
    const size = f.r * 1.18 * (1 - 0.45 * k * k);
    for (const [turn, scale, alpha] of [[0.05, 1, 0.8], [-0.08, 0.76, 0.6]] as const) {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.n * 2.1 + time * turn);
      ctx.globalAlpha = Math.min(1, fade * alpha * (1 + k));
      ctx.drawImage(this.cloud, -size * scale, -size * scale, 2 * size * scale, 2 * size * scale);
      ctx.restore();
    }
    if (lit) {
      ctx.strokeStyle = '#ffd0a8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 22; i++) {
        const a = i * 2.4 + f.n;
        const u = (i * 0.37 + k * 1.4) % 1;
        const r = GAS.draw * 0.9 * (1 - u) + 20;
        ctx.moveTo(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r);
        ctx.lineTo(f.x + Math.cos(a) * (r + 34 * u + 8), f.y + Math.sin(a) * (r + 34 * u + 8));
      }
      ctx.globalAlpha = 0.25 + 0.5 * k;
      ctx.stroke();
    } else if (f.t >= GAS.in) this.cue(ctx, world, f, time, fade);
    ctx.globalCompositeOperation = 'source-over';
  }

  /** "Dash here": the ring a comet has, dotted because all of it will do. */
  private cue(ctx: CanvasRenderingContext2D, world: World, f: Front, time: number, fade: number): void {
    let near = Infinity;
    for (const p of world.players) if (world.isUp(p)) near = Math.min(near, Math.hypot(p.x - f.x, p.y - f.y));
    const k = clamp((f.r + 170 - near) / 120, 0, 1);
    if (k <= 0) return;
    ctx.strokeStyle = CUE;
    ctx.lineWidth = 1.8;
    ctx.globalAlpha = 0.6 * k * fade;
    ctx.setLineDash([3, 13]);
    ctx.lineDashOffset = -time * 18;
    circle(ctx, f.x, f.y, f.r);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  private hole(ctx: CanvasRenderingContext2D, f: Front, time: number): void {
    const open = clamp(f.t / HOLE.in, 0, 1);
    const shut = clamp((HOLE.life - f.t) / 0.8, 0, 1);
    const k = open * (2 - open) * shut;
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(f.x, f.y, HOLE.core * 0.8, f.x, f.y, HOLE.near * 1.25);
    g.addColorStop(0, 'rgba(150,110,255,0.42)');
    g.addColorStop(0.4, 'rgba(110,70,220,0.16)');
    g.addColorStop(1, 'rgba(90,50,200,0)');
    ctx.globalAlpha = k;
    ctx.fillStyle = g;
    circle(ctx, f.x, f.y, HOLE.near * 1.25);
    ctx.fill();
    // Arms winding in.
    ctx.strokeStyle = WEATHER.sinkhole.color;
    ctx.lineCap = 'round';
    for (let arm = 0; arm < 5; arm++) {
      const from = (arm / 5) * TAU - time * 1.5;
      ctx.beginPath();
      for (let i = 0; i <= 14; i++) {
        const u = i / 14;
        const r = (HOLE.core + (HOLE.near * 1.15 - HOLE.core) * u * u) * k;
        ctx.lineTo(f.x + Math.cos(from + u * 2.1) * r, f.y + Math.sin(from + u * 2.1) * r);
      }
      ctx.globalAlpha = 0.34 * k;
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#05030d';
    circle(ctx, f.x, f.y, HOLE.core * 0.94 * k);
    ctx.fill();
    // The one part that hurts, in the colour of everything that hurts.
    ctx.strokeStyle = BITE;
    ctx.lineWidth = 2.4;
    ctx.globalAlpha = 0.9 * k;
    ctx.stroke();
  }

  /** Where lightning will strike: a ring that closes onto the place to stand. */
  private target(ctx: CanvasRenderingContext2D, world: World, f: Front): void {
    const k = clamp(f.t / THUNDER.fuse, 0, 1);
    const inside = world.players.some((p) => world.isUp(p) && Math.hypot(p.x - f.x, p.y - f.y) < f.r + p.r);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.1 + (inside ? 0.14 : 0.05) * k;
    ctx.fillStyle = inside ? CUE : WEATHER.thunder.color;
    circle(ctx, f.x, f.y, f.r);
    ctx.fill();
    ctx.strokeStyle = CUE;
    ctx.lineWidth = inside ? 3 : 2;
    ctx.globalAlpha = clamp(k * 5, 0, 1) * 0.8;
    ctx.stroke();
    ctx.globalAlpha = 0.25 + 0.6 * k;
    ctx.lineWidth = 2;
    circle(ctx, f.x, f.y, f.r * (2.2 - 1.2 * k));
    ctx.stroke();
    // The bolt it is waiting for.
    ctx.globalAlpha = 0.35 + 0.5 * k;
    ctx.fillStyle = WEATHER.thunder.color;
    ctx.beginPath();
    for (const [x, y] of [[5, -24], [-11, 4], [-1, 4], [-6, 24], [11, -5], [1, -5]] as const) ctx.lineTo(f.x + x, f.y + y);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }

  /** Over the ships: the charge a pilot carries, and what is left of it. */
  drawOver(ctx: CanvasRenderingContext2D, world: World, time: number, flashes: boolean): void {
    for (const p of world.players) {
      const left = world.weather.charge[p.pid] ?? 0;
      if (left <= 0 || !world.isUp(p)) continue;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = WEATHER.thunder.color;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 40, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(left / THUNDER.charge, 0, 1));
      ctx.stroke();
      const tick = Math.floor(time * (flashes ? 18 : 5));
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = tick * 2.3 + i * 2.1;
        for (let s = 0; s <= 4; s++) {
          const r = 24 + ((tick * 7 + i * 5 + s * 3) % 5) * 3;
          const x = p.x + Math.cos(a + s * 0.28) * r;
          const y = p.y + Math.sin(a + s * 0.28) * r;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
      ctx.restore();
    }
  }
}
