import { TAU, clamp } from '../core/math';
import { HOLE } from '../game/content/weather';
import { beamsOf } from '../game/enemyai';
import { READING, reading, verseLines } from '../game/facetius';
import type { World } from '../game/world';
import { chargeLane } from './entityfx';
import { seen, type ViewRect } from './view';

/** Black next to yellow is the strongest pair there is for every kind of eye, and nothing else in the game is striped. */
const TAPE = '#ffe94d';
const INK = '#0a0710';

/**
 * Danger marks (Settings): what is about to hurt is told by shape and by light and dark, not by its colour. A ring with a
 * dark heart on every alien shot, hazard tape along everything else. Drawn after the bloom, so nothing outshines it.
 * Reads the sim, never changes it; the caller sets the world transform.
 */
export class MarksFx {
  draw(ctx: CanvasRenderingContext2D, world: World, time: number, view: ViewRect): void {
    ctx.save();
    ctx.lineCap = 'butt';
    for (const h of world.hazards) {
      if (!seen(view, h.x, h.y, h.r)) continue;
      const k = clamp(1 - h.fuse / h.fuseMax, 0, 1);
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r, 0, TAU);
      this.tape(ctx, 3 + 2 * k, 0);
      // How far the fuse is: it goes off when the two meet.
      ctx.beginPath();
      ctx.arc(h.x, h.y, Math.max(1, h.r * k), 0, TAU);
      this.edge(ctx, 1.5);
    }
    for (const f of world.weather.list) {
      if (f.id !== 'sinkhole' || !seen(view, f.x, f.y, HOLE.core)) continue;
      ctx.beginPath();
      ctx.arc(f.x, f.y, HOLE.core * Math.min(clamp(f.t / HOLE.in, 0, 1), clamp((HOLE.life - f.t) / 0.8, 0, 1)), 0, TAU);
      this.tape(ctx, 3, 0);
    }
    for (const e of world.enemies) {
      if (e.dead) continue;
      const lane = chargeLane(e);
      if (lane) {
        const nx = -e.aimY * lane.half, ny = e.aimX * lane.half;
        ctx.beginPath();
        for (const s of [1, -1]) {
          ctx.moveTo(e.x + nx * s, e.y + ny * s);
          ctx.lineTo(e.x + e.aimX * lane.reach + nx * s, e.y + e.aimY * lane.reach + ny * s);
        }
        this.tape(ctx, lane.locked ? 3.5 : 2, time * 60);
      }
      for (const b of beamsOf(world, e)) {
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        // One that does not cut yet is a thin line, and thicker the closer it comes.
        this.tape(ctx, b.live ? Math.max(5, b.w * 1.1) : 1.5 + 1.5 * clamp(b.k, 0, 1), time * 60);
      }
      const poem = reading(e);
      if (poem) for (const l of verseLines(poem)) {
        if (l.y < poem.y - READING.reach || l.y > poem.y + READING.below) continue;
        for (const y of [l.y - READING.width, l.y + READING.width]) {
          ctx.beginPath();
          ctx.moveTo(view.x, y);
          ctx.lineTo(l.x - l.gap, y);
          ctx.moveTo(l.x + l.gap, y);
          ctx.lineTo(view.x + view.w, y);
          this.tape(ctx, 2.5, 0);
        }
      }
    }
    this.shots(ctx, world, view);
    ctx.restore();
  }

  /** Strokes the path: yellow dashes on black. */
  private tape(ctx: CanvasRenderingContext2D, w: number, run: number): void {
    ctx.strokeStyle = INK;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = w + 3;
    ctx.stroke();
    ctx.strokeStyle = TAPE;
    ctx.globalAlpha = 1;
    ctx.lineWidth = w;
    ctx.setLineDash([14, 10]);
    ctx.lineDashOffset = -run;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  private edge(ctx: CanvasRenderingContext2D, w: number): void {
    ctx.strokeStyle = INK;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = w + 2.5;
    ctx.stroke();
    ctx.strokeStyle = TAPE;
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = w;
    ctx.stroke();
  }

  private shots(ctx: CanvasRenderingContext2D, world: World, view: ViewRect): void {
    const discs = (grow: number): void => {
      ctx.beginPath();
      for (const b of world.bullets) {
        if (!seen(view, b.x, b.y, 20)) continue;
        ctx.moveTo(b.x + b.r + grow, b.y);
        ctx.arc(b.x, b.y, b.r + grow, 0, TAU);
      }
    };
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = INK;
    discs(4.5);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = TAPE;
    ctx.lineWidth = 2.6;
    discs(1.6);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (const b of world.bullets) {
      if (!seen(view, b.x, b.y, 20)) continue;
      ctx.moveTo(b.x + b.r * 0.4, b.y);
      ctx.arc(b.x, b.y, b.r * 0.4, 0, TAU);
    }
    ctx.fill();
  }
}
