import { TAU, clamp } from '../core/math';
import { PLAYER_COLORS } from '../game/content/coop';
import { TAG } from '../game/content/ults';
import type { World } from '../game/world';
import { ULT_COLOR } from './arenahud';
import { FONT_DISPLAY } from './palette';

const STEPS = 22;
/** The rope hangs behind when it is swung, but never further than it reaches. */
const SLACK = TAG.reach * 0.9;

interface Sway {
  x: number;
  y: number;
  off: number;
  v: number;
}

/** The rope of a tag team, and the call to join one. Reads the sim, never changes it. */
export class TagFx {
  private sway = new Map<string, Sway>();

  clear(): void {
    this.sway.clear();
  }

  draw(ctx: CanvasRenderingContext2D, world: World, time: number, dt: number, flashes: boolean): void {
    const ropes = world.tag.ropes();
    if (ropes.length === 0) this.sway.clear();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const [i, j] of ropes) {
      const a = world.players[i]!;
      const b = world.players[j]!;
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const nx = -(b.y - a.y) / len;
      const ny = (b.x - a.x) / len;
      const off = this.swing(`${i}-${j}`, (a.x + b.x) / 2, (a.y + b.y) / 2, nx, ny, dt);
      const age = TAG.duration - world.tag.t;
      // It shoots across, burns, and shakes harder as it is about to go.
      const grown = clamp(age / 0.18, 0, 1);
      const last = clamp(1 - world.tag.t / 0.8, 0, 1);
      const strand = (amp: number, phase: number): void => {
        ctx.beginPath();
        for (let s = 0; s <= STEPS * grown; s++) {
          const k = s / STEPS;
          const pin = Math.sin(Math.PI * k);
          const w = pin * off + Math.min(1, pin * 3) * amp * Math.sin(k * len * 0.035 - time * 13 + phase);
          const x = a.x + (b.x - a.x) * k + nx * w;
          const y = a.y + (b.y - a.y) * k + ny * w;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      };
      strand(3, 0);
      ctx.globalAlpha = 0.16;
      ctx.strokeStyle = ULT_COLOR;
      ctx.lineWidth = TAG.reach * 1.7;
      ctx.stroke();
      const shake = flashes ? 4 * last : 0;
      for (const [pid, phase] of [[i, 0], [j, Math.PI]] as const) {
        strand(7 + shake, phase);
        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = PLAYER_COLORS[pid % PLAYER_COLORS.length]!;
        ctx.lineWidth = 4;
        ctx.stroke();
      }
      strand(2 + shake, 1.3);
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = '#fff6d8';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.restore();
    this.call(ctx, world);
  }

  /** A ready captain sees how long the invitation stands. */
  private call(ctx: CanvasRenderingContext2D, world: World): void {
    if (!world.coop) return;
    ctx.save();
    ctx.textAlign = 'center';
    for (const p of world.players) {
      if (p.ultCharge < 1 || p.ultT > 0 || !world.isUp(p)) continue;
      const q = world.tag.calling(world, p.pid);
      if (!q) continue;
      const left = clamp(1 - (world.time - q.ultAt) / TAG.window, 0, 1);
      ctx.strokeStyle = ULT_COLOR;
      ctx.globalAlpha = 0.3;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 46, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 46, -Math.PI / 2, -Math.PI / 2 + TAU * left);
      ctx.stroke();
      ctx.font = `800 24px ${FONT_DISPLAY}`;
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#1c1300';
      ctx.strokeText('NOW!', p.x, p.y - 60);
      ctx.fillStyle = ULT_COLOR;
      ctx.fillText('NOW!', p.x, p.y - 60);
    }
    ctx.restore();
  }

  /** A damped spring across the rope, dragged along by how fast its middle moves sideways. */
  private swing(key: string, x: number, y: number, nx: number, ny: number, dt: number): number {
    let s = this.sway.get(key);
    if (!s) this.sway.set(key, (s = { x, y, off: 0, v: 0 }));
    const side = (x - s.x) * nx + (y - s.y) * ny;
    s.x = x;
    s.y = y;
    const h = Math.min(dt, 0.05);
    s.v += (-90 * s.off - 9 * s.v) * h;
    s.off = clamp(s.off - side * 0.5 + s.v * h, -SLACK, SLACK);
    return s.off;
  }
}
