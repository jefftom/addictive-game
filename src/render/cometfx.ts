import { TAU, clamp } from '../core/math';
import { COMET } from '../game/content/comets';
import type { Comet } from '../game/types';
import type { World } from '../game/world';
import { seen, type ViewRect } from './view';

/** Brighter with every hit in a row. */
export const COMET_COLORS = ['#cfeaff', '#a6ecff', '#c4b5ff', '#ffc9f4', '#fff2b0'] as const;
export const cometColor = (hits: number): string => COMET_COLORS[clamp(hits - 1, 0, COMET_COLORS.length - 1)]!;

/** Corners of the lump, as angle and share of the radius. */
const LUMP: readonly (readonly [number, number])[] = [[0, 1], [0.8, 0.86], [1.5, 1.04], [2.3, 0.88], [3.1, 1], [3.9, 0.9], [4.7, 1.06], [5.5, 0.84]];
const TRAIL = 16;

/** Stray comets. Reads the sim, never changes it; the caller sets the world transform. */
export class CometFx {
  private trails = new Map<number, { x: number; y: number }[]>();

  draw(ctx: CanvasRenderingContext2D, world: World, time: number, view: ViewRect): void {
    const list = world.comets.list;
    for (const id of this.trails.keys()) if (!list.some((c) => c.id === id)) this.trails.delete(id);
    if (list.length === 0) return;
    ctx.save();
    for (const c of list) {
      const trail = this.follow(c);
      if (!seen(view, c.x, c.y, 260)) continue;
      ctx.globalCompositeOperation = 'lighter';
      if (c.state === 'drift') this.tail(ctx, c);
      else this.streak(ctx, trail, cometColor(c.hits));
      this.halo(ctx, c);
      this.cue(ctx, world, c, time);
      ctx.globalCompositeOperation = 'source-over';
      this.lump(ctx, c, time);
    }
    ctx.restore();
  }

  private follow(c: Comet): { x: number; y: number }[] {
    let t = this.trails.get(c.id);
    const last = t?.[t.length - 1];
    if (!t || c.state === 'drift' || (last && Math.hypot(last.x - c.x, last.y - c.y) > 240)) this.trails.set(c.id, (t = []));
    if (!last || last.x !== c.x || last.y !== c.y) t.push({ x: c.x, y: c.y });
    if (t.length > TRAIL) t.shift();
    return t;
  }

  /** Vapour behind a comet that is only passing through. */
  private tail(ctx: CanvasRenderingContext2D, c: Comet): void {
    const v = Math.hypot(c.vx, c.vy) || 1;
    const fade = clamp(Math.min(c.t / 0.6, (COMET.life - c.t) / 1.5), 0, 1);
    const x = c.x - (c.vx / v) * 120;
    const y = c.y - (c.vy / v) * 120;
    const nx = (-c.vy / v) * COMET.radius * 0.85;
    const ny = (c.vx / v) * COMET.radius * 0.85;
    const g = ctx.createLinearGradient(c.x, c.y, x, y);
    g.addColorStop(0, 'rgba(159,217,255,0.42)');
    g.addColorStop(1, 'rgba(159,217,255,0)');
    ctx.globalAlpha = fade;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(c.x + nx, c.y + ny);
    ctx.lineTo(x, y);
    ctx.lineTo(c.x - nx, c.y - ny);
    ctx.fill();
  }

  /** One tapering ribbon along the way it came. */
  private streak(ctx: CanvasRenderingContext2D, t: readonly { x: number; y: number }[], color: string): void {
    const n = t.length;
    if (n < 3) return;
    const head = t[n - 1]!;
    const g = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, Math.max(60, Math.hypot(head.x - t[0]!.x, head.y - t[0]!.y)));
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(120,190,255,0)');
    ctx.fillStyle = g;
    for (const [wide, alpha] of [[1, 0.35], [0.45, 0.6]] as const) {
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      for (let j = 0; j < 2 * n; j++) {
        const i = j < n ? j : 2 * n - 1 - j;
        const p = t[Math.max(0, i - 1)]!;
        const q = t[Math.min(n - 1, i + 1)]!;
        const d = Math.hypot(q.x - p.x, q.y - p.y) || 1;
        const w = (j < n ? 1 : -1) * COMET.radius * wide * (i / (n - 1));
        ctx.lineTo(t[i]!.x - ((q.y - p.y) / d) * w, t[i]!.y + ((q.x - p.x) / d) * w);
      }
      ctx.fill();
    }
  }

  private halo(ctx: CanvasRenderingContext2D, c: Comet): void {
    const r = COMET.radius * (c.state === 'drift' ? 2 : 2.7);
    const g = ctx.createRadialGradient(c.x, c.y, COMET.radius * 0.5, c.x, c.y, r);
    g.addColorStop(0, cometColor(c.hits));
    g.addColorStop(1, 'rgba(120,190,255,0)');
    ctx.globalAlpha = c.state === 'drift' ? 0.26 : 0.5;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, TAU);
    ctx.fill();
  }

  /** A thin ring for "dash into this": it shows up as a pilot comes near, and closes in as a comet comes back. */
  private cue(ctx: CanvasRenderingContext2D, world: World, c: Comet, time: number): void {
    if (c.state === 'fly') return;
    let near = Infinity;
    for (const p of world.players) if (world.isUp(p)) near = Math.min(near, Math.hypot(p.x - c.x, p.y - c.y));
    const back = c.state === 'back';
    const reach = back ? 520 : 300;
    if (near > reach) return;
    const r = COMET.radius + (back ? 9 + near * 0.16 : 11 + 2 * Math.sin(time * 5));
    ctx.strokeStyle = back ? '#ffffff' : '#7ff9ff';
    ctx.lineWidth = back ? 2.5 : 1.8;
    ctx.globalAlpha = back ? 0.85 : 0.8 * Math.min(1, (reach - near) / 120);
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, TAU);
    ctx.stroke();
  }

  private lump(ctx: CanvasRenderingContext2D, c: Comet, time: number): void {
    const fade = c.state === 'drift' ? clamp(Math.min(c.t / 0.6, (COMET.life - c.t) / 1.5), 0, 1) : 1;
    const a = c.id * 1.7 + time * (c.state === 'drift' ? 0.5 : 11);
    const at = (i: number, k = 1): [number, number] => {
      const [t, r] = LUMP[i % LUMP.length]!;
      return [c.x + Math.cos(a + t) * r * COMET.radius * k, c.y + Math.sin(a + t) * r * COMET.radius * k];
    };
    ctx.globalAlpha = fade;
    ctx.beginPath();
    for (let i = 0; i < LUMP.length; i++) ctx.lineTo(...at(i));
    ctx.closePath();
    ctx.fillStyle = '#2b5f86';
    ctx.fill();
    // Three lit facets round an off-centre peak.
    const peak = at(1, 0.25);
    for (const [i, color] of [[0, '#8fcdf2'], [2, '#5e9fce'], [7, '#d8f1ff']] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(...peak);
      ctx.lineTo(...at(i));
      ctx.lineTo(...at(i + 1));
      ctx.lineTo(...at(i + 2));
      ctx.fill();
    }
    ctx.strokeStyle = cometColor(c.hits);
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < LUMP.length; i++) ctx.lineTo(...at(i));
    ctx.closePath();
    ctx.stroke();
  }
}
