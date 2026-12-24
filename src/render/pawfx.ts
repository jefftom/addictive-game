import { TAU, clamp } from '../core/math';
import { PAW_BLAST } from '../game/ultimates';
import type { World } from '../game/world';

const CREAM = '#ffe9c4';
/** Pixels the box travels between two prints, and how long one stays. */
const STEP = 46;
const FADE = 1.6;
const MAX_PRINTS = 40;

interface Slam {
  x: number;
  y: number;
  r: number;
  t: number;
}

interface Print {
  x: number;
  y: number;
  a: number;
  t: number;
}

/** The big pad: three lobes at the heel. */
const PAD: readonly (readonly [number, number, number, number, number, number])[] = [
  [0.3, -0.1, 0.58, 0.28, 0.62, 0.48],
  [0.66, 0.76, 0.36, 0.84, 0.18, 0.72],
  [0.08, 0.66, -0.08, 0.66, -0.18, 0.72],
  [-0.36, 0.84, -0.66, 0.76, -0.62, 0.48],
  [-0.58, 0.28, -0.3, -0.1, 0, -0.1],
];

/** A cat's paw of radius 1, toes up. */
export function pawPath(path: Path2D | CanvasRenderingContext2D, x: number, y: number, r: number, turn = 0): void {
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const blob = (bx: number, by: number, rx: number, ry: number, a: number): void => {
    const px = x + (bx * cos - by * sin) * r;
    const py = y + (bx * sin + by * cos) * r;
    path.moveTo(px + Math.cos(a + turn) * rx * r, py + Math.sin(a + turn) * rx * r);
    path.ellipse(px, py, rx * r, ry * r, a + turn, 0, TAU);
  };
  const pt = (px: number, py: number): [number, number] => [x + (px * cos - py * sin) * r, y + (px * sin + py * cos) * r];
  path.moveTo(...pt(0, -0.1));
  for (const [a, b, c, d, e, f] of PAD) path.bezierCurveTo(...pt(a, b), ...pt(c, d), ...pt(e, f));
  path.closePath();
  blob(-0.7, -0.08, 0.17, 0.25, -0.45);
  blob(-0.27, -0.5, 0.19, 0.28, -0.12);
  blob(0.27, -0.5, 0.19, 0.28, 0.12);
  blob(0.7, -0.08, 0.17, 0.25, 0.45);
}

/** The Red Dot, the paw that follows it, and the prints a cardboard box leaves behind. Reads the sim, never changes it. */
export class PawFx {
  private slams: Slam[] = [];
  private prints: Print[] = [];
  private last: { x: number; y: number; side: number }[] = [];

  clear(): void {
    this.slams = [];
    this.prints = [];
    this.last = [];
  }

  slam(x: number, y: number, r: number): void {
    this.slams.push({ x, y, r, t: 0 });
  }

  update(world: World, dt: number): void {
    for (const s of this.slams) s.t += dt;
    this.slams = this.slams.filter((s) => s.t < 0.8);
    for (const p of this.prints) p.t += dt;
    this.prints = this.prints.filter((p) => p.t < FADE);
    for (const p of world.players) {
      if (p.ship !== 'carton' || !world.isUp(p)) continue;
      const last = (this.last[p.pid] ??= { x: p.x, y: p.y, side: 1 });
      const dx = p.x - last.x;
      const dy = p.y - last.y;
      const d = Math.hypot(dx, dy);
      if (d < STEP) continue;
      last.x = p.x;
      last.y = p.y;
      last.side = -last.side;
      // A jump is not a walk.
      if (d > STEP * 4 || this.prints.length >= MAX_PRINTS) continue;
      const a = Math.atan2(dy, dx);
      this.prints.push({ x: p.x - Math.cos(a) * 20 - Math.sin(a) * 9 * last.side, y: p.y - Math.sin(a) * 20 + Math.cos(a) * 9 * last.side, a: a + Math.PI / 2, t: 0 });
    }
  }

  drawGround(ctx: CanvasRenderingContext2D, world: World): void {
    ctx.save();
    ctx.fillStyle = CREAM;
    for (const p of this.prints) {
      ctx.globalAlpha = 0.34 * (1 - p.t / FADE);
      ctx.beginPath();
      pawPath(ctx, p.x, p.y, 8, p.a);
      ctx.fill();
    }
    for (const p of world.players) {
      if (p.ult !== 'reddot' || p.ultT <= 0 || !p.alive) continue;
      // Where the paw will land: a friend's mark, so it is thin and only ever shrinks.
      const left = clamp(p.ultT / 3.4, 0, 1);
      ctx.strokeStyle = CREAM;
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = 0.25 + 0.5 * (1 - left);
      ctx.beginPath();
      ctx.arc(p.dotX, p.dotY, PAW_BLAST * p.stats.area * (1 + 0.8 * left), 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 0.16 * (1 - left);
      ctx.beginPath();
      pawPath(ctx, p.dotX, p.dotY, PAW_BLAST * p.stats.area * 0.9 * (1.5 - 0.5 * (1 - left)));
      ctx.fill();
    }
    ctx.restore();
  }

  drawOver(ctx: CanvasRenderingContext2D, world: World, time: number, flashes: boolean): void {
    for (const p of world.players) if (p.ult === 'reddot' && p.ultT > 0 && p.alive) this.dot(ctx, p.dotX, p.dotY, time);
    if (this.slams.length === 0) return;
    ctx.save();
    ctx.lineJoin = 'round';
    for (const s of this.slams) {
      // Down in a blink, a moment to admire it, gone.
      const drop = clamp(s.t / 0.09, 0, 1);
      const fade = 1 - clamp((s.t - 0.28) / 0.52, 0, 1);
      const paw = new Path2D();
      pawPath(paw, s.x, s.y, s.r * 0.92 * (1.7 - 0.7 * drop));
      ctx.fillStyle = CREAM;
      ctx.globalAlpha = (flashes ? 0.5 : 0.2) * fade * drop;
      ctx.fill(paw);
      ctx.strokeStyle = CREAM;
      ctx.globalAlpha = 0.22 * fade * drop;
      ctx.lineWidth = 16;
      ctx.stroke(paw);
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.9 * fade * drop;
      ctx.lineWidth = 3;
      ctx.stroke(paw);
    }
    ctx.restore();
  }

  private dot(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): void {
    ctx.save();
    const wobble = 1 + 0.15 * Math.sin(time * 21);
    ctx.fillStyle = '#ff2d55';
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.arc(x, y, 24 * wobble, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(x, y, 10 * wobble, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}
