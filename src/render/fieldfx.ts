import { TAU, clamp } from '../core/math';
import { SHIP_ULT, ULTS } from '../game/content/ults';
import { HUG_RADIUS, ultReady } from '../game/ultimates';
import type { PlayerState, World } from '../game/world';
import { ULT_COLOR } from './arenahud';
import { PAL } from './palette';

const FROST = '#bfe9ff';

function ring(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.5, r), 0, TAU);
  ctx.stroke();
}

function hexPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, a: number): void {
  for (let i = 0; i <= 6; i++) {
    const t = a + (i / 6) * TAU;
    if (i === 0) ctx.moveTo(x + Math.cos(t) * r, y + Math.sin(t) * r);
    else ctx.lineTo(x + Math.cos(t) * r, y + Math.sin(t) * r);
  }
}

/** World-space dressing for ultimates. Reads the sim, never changes it; the caller sets the world transform. */
export class FieldFx {
  /** Under the enemies: fields, pull zones, the frozen-time wash. */
  drawGround(ctx: CanvasRenderingContext2D, world: World, time: number, view: { x: number; y: number; w: number; h: number }): void {
    ctx.save();
    if (world.freezeT > 0) {
      const left = clamp(world.freezeT / 0.6, 0, 1);
      ctx.globalAlpha = 0.13 * left;
      ctx.fillStyle = '#4fa8ff';
      ctx.fillRect(view.x, view.y, view.w, view.h);
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const p of world.players) {
      if (p.ultT <= 0 || !p.alive) continue;
      const id = SHIP_ULT[p.ship];
      const total = ULTS[id].duration;
      if (id === 'hug') {
        const R = HUG_RADIUS * Math.sqrt(p.stats.area);
        ctx.strokeStyle = '#6fd2ff';
        for (let i = 0; i < 4; i++) {
          const k = (time * 1.6 + i / 4) % 1;
          ctx.globalAlpha = 0.5 * k;
          ctx.lineWidth = 1 + 4 * k;
          ring(ctx, p.x, p.y, R * (1 - k) + 30);
        }
      } else if (id === 'finale') {
        ctx.strokeStyle = ULT_COLOR;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        for (let i = 0; i < 7; i++) {
          const a = p.ultPhase + (i / 7) * TAU;
          ctx.moveTo(p.x + Math.cos(a) * 26, p.y + Math.sin(a) * 26);
          ctx.lineTo(p.x + Math.cos(a) * 64, p.y + Math.sin(a) * 64);
        }
        ctx.stroke();
      } else if (id === 'timeout') {
        const k = 1 - p.ultT / total;
        ctx.strokeStyle = FROST;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.35;
        // A clock face around the pilot: the hand sweeps once over the whole freeze.
        ring(ctx, p.x, p.y, 58);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + Math.cos(-Math.PI / 2 + k * TAU) * 54, p.y + Math.sin(-Math.PI / 2 + k * TAU) * 54);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU;
          ctx.moveTo(p.x + Math.cos(a) * 52, p.y + Math.sin(a) * 52);
          ctx.lineTo(p.x + Math.cos(a) * 58, p.y + Math.sin(a) * 58);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /** Over the enemies, under the pilots' bullets: frost shells and the ramming shell. */
  drawOver(ctx: CanvasRenderingContext2D, world: World, time: number, flashes: boolean): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (world.freezeT > 0) {
      ctx.strokeStyle = FROST;
      ctx.lineWidth = 1.4;
      // Shells tremble just before time starts again, so the thaw never surprises anyone.
      const warn = world.freezeT < 0.9;
      ctx.globalAlpha = warn && flashes ? 0.3 + 0.25 * Math.sin(time * 26) : 0.5;
      ctx.beginPath();
      for (const e of world.enemies) if (!e.dead) hexPath(ctx, e.x, e.y, e.r * 1.3, e.id);
      ctx.stroke();
    }
    for (const p of world.players) {
      if (!world.isUp(p)) continue;
      if (p.ultT > 0 && SHIP_ULT[p.ship] === 'ram') this.ramShell(ctx, p, time, flashes);
      else if (ultReady(p)) this.readyHalo(ctx, p, time, flashes);
      if (p.ultT > 0) {
        ctx.globalAlpha = 0.75;
        ctx.strokeStyle = ULT_COLOR;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 34, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(p.ultT / ULTS[SHIP_ULT[p.ship]].duration, 0, 1));
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private ramShell(ctx: CanvasRenderingContext2D, p: PlayerState, time: number, flashes: boolean): void {
    const ending = p.ultT < 1;
    const a = Math.atan2(p.vy, p.vx);
    ctx.globalAlpha = ending && flashes ? 0.45 + 0.35 * Math.sin(time * 24) : 0.75;
    ctx.strokeStyle = PAL.gold;
    ctx.lineWidth = 3;
    ctx.beginPath();
    hexPath(ctx, p.x, p.y, 46, a);
    ctx.stroke();
    ctx.globalAlpha *= 0.4;
    ctx.fillStyle = PAL.gold;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(a) * 66, p.y + Math.sin(a) * 66);
    ctx.lineTo(p.x + Math.cos(a + 0.9) * 48, p.y + Math.sin(a + 0.9) * 48);
    ctx.lineTo(p.x + Math.cos(a) * 34, p.y + Math.sin(a) * 34);
    ctx.lineTo(p.x + Math.cos(a - 0.9) * 48, p.y + Math.sin(a - 0.9) * 48);
    ctx.closePath();
    ctx.fill();
  }

  /** A quiet orbiting pair of sparks: the ultimate is ready. */
  private readyHalo(ctx: CanvasRenderingContext2D, p: PlayerState, time: number, flashes: boolean): void {
    const spin = flashes ? time * 3 : time;
    ctx.strokeStyle = ULT_COLOR;
    ctx.lineWidth = 2.2;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    for (let i = 0; i < 2; i++) {
      const a = spin + i * Math.PI;
      ctx.moveTo(p.x + Math.cos(a) * 30, p.y + Math.sin(a) * 30);
      ctx.arc(p.x, p.y, 30, a, a + 0.8);
    }
    ctx.stroke();
  }
}
