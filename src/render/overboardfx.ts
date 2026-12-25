import { TAU, clamp } from '../core/math';
import { OVERBOARD } from '../game/overboard';
import type { World } from '../game/world';
import { DOWNED_ACCENT } from './entityfx';
import { FONT_MONO } from './palette';
import { mix } from './vessels';

/** "Fly here": the same cool colour as a spot to stand in. */
export const ENGINE_COLOR = '#7ff9ff';
const HOT = '#ffe08a';
const LAST = '#ff9fb5';
/** How far the rest of the arena steps back. */
const VEIL = 0.42;

/** A pump on top, a bell below and a pipe down either side, round the origin, nozzle down. */
export function paintEngine(ctx: CanvasRenderingContext2D, heat: string): void {
  ctx.fillStyle = '#141230';
  ctx.strokeStyle = heat;
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  // The fire it still has in it.
  ctx.save();
  ctx.fillStyle = heat;
  ctx.globalAlpha *= 0.75;
  ctx.beginPath();
  ctx.moveTo(-6.5, 13);
  ctx.quadraticCurveTo(-4, 21, 0, 27);
  ctx.quadraticCurveTo(4, 21, 6.5, 13);
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  for (const s of [-1, 1]) {
    ctx.moveTo(s * 6, -11);
    ctx.bezierCurveTo(s * 15, -10, s * 14, 1, s * 6.5, 3);
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-3.5, -3);
  ctx.quadraticCurveTo(-5, 7, -12, 14);
  ctx.lineTo(12, 14);
  ctx.quadraticCurveTo(5, 7, 3.5, -3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-6.6, 8.5);
  ctx.lineTo(6.6, 8.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -10, 8, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = heat;
  ctx.beginPath();
  ctx.arc(0, -10, 3.6, 0, TAU);
  ctx.fill();
}

/** The ship's engine, out in the open: the one thing on screen that matters for four seconds. */
export class OverboardFx {
  private veil = 0;
  /** It went up the screen, where the call-outs are. */
  above = false;

  clear(): void {
    this.veil = 0;
  }

  /** Over the armada, under every shot. */
  drawVeil(ctx: CanvasRenderingContext2D, world: World, dt: number, v: { x: number; y: number; w: number; h: number }): void {
    this.veil += ((world.engine ? 1 : 0) - this.veil) * (1 - Math.exp(-(world.engine ? 9 : 5) * dt));
    if (this.veil < 0.01) return;
    ctx.save();
    ctx.globalAlpha = VEIL * this.veil;
    ctx.fillStyle = '#04030f';
    ctx.fillRect(v.x, v.y, v.w, v.h);
    ctx.restore();
  }

  draw(ctx: CanvasRenderingContext2D, world: World, time: number, scale: number): void {
    const g = world.engine;
    if (!g) return;
    const p = world.players[0]!;
    const left = clamp(1 - g.t / OVERBOARD.time, 0, 1);
    const seconds = Math.max(0, OVERBOARD.time - g.t);
    const line = seconds < 1.5 ? LAST : ENGINE_COLOR;
    const dx = g.x - p.x, dy = g.y - p.y, d = Math.hypot(dx, dy) || 1, a = Math.atan2(dy, dx);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // The way there: chevrons running out from the ship.
    ctx.strokeStyle = line;
    ctx.lineWidth = 3;
    const from = 34, to = d - OVERBOARD.radius - 14, gap = 34;
    for (let s = from + ((time * 90) % gap); s < to; s += gap) {
      ctx.globalAlpha = 0.65 * clamp((s - from) / 40, 0, 1) * clamp((to - s) / 40, 0, 1);
      ctx.save();
      ctx.translate(p.x + (dx / d) * s, p.y + (dy / d) * s);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(-5, -7);
      ctx.lineTo(3, 0);
      ctx.lineTo(-5, 7);
      ctx.stroke();
      ctx.restore();
    }

    // Time left: a ring that runs down round the reach of a catch.
    ctx.translate(g.x, g.y);
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, OVERBOARD.radius + 12, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, OVERBOARD.radius + 12, -Math.PI / 2, -Math.PI / 2 + TAU * left);
    ctx.stroke();

    // The engine itself, tumbling and losing its heat.
    const heat = mix(DOWNED_ACCENT, HOT, clamp(left * 1.3, 0, 1));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 58);
    glow.addColorStop(0, heat);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.25 + 0.55 * left;
    ctx.fillStyle = glow;
    ctx.fillRect(-58, -58, 116, 116);
    ctx.restore();
    ctx.rotate(g.t * 5 * Math.exp(-g.t * 0.6) + 0.4);
    ctx.scale(scale, scale);
    paintEngine(ctx, heat);
    ctx.restore();

    ctx.save();
    ctx.fillStyle = line;
    ctx.font = `700 ${17 * scale}px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // On the far side from the ship.
    ctx.fillText(seconds.toFixed(1), g.x, g.y + (dy < 0 ? -1 : 1) * (OVERBOARD.radius + 28));
    ctx.restore();
  }
}
