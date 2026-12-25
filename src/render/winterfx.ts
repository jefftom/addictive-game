import { TAU } from '../core/math';
import { mix } from './vessels';

/** Flakes per million CSS pixels, and the most there ever are. */
const DENSITY = 95;
const MOST = 150;
const WOOL = '#f6f2ff';

const frac = (n: number): number => n - Math.floor(n);
const spread = (i: number, salt: number): number => frac(Math.sin(i * 127.1 + salt * 311.7) * 43758.5453);

/** Snow behind the arena: three depths, blown a little sideways, wrapped round the screen. Never bright, never in front. */
export function drawSnow(ctx: CanvasRenderingContext2D, camX: number, camY: number, k: number, w: number, h: number, time: number, dpr: number): void {
  const n = Math.min(MOST, Math.round((w * h * DENSITY) / 1e6 / (dpr * dpr))), pad = 12 * dpr, W = w + pad * 2, H = h + pad * 2;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = WOOL;
  for (let depth = 0; depth < 3; depth++) {
    const par = 0.16 + depth * 0.16, r = (1.1 + depth * 0.8) * dpr;
    ctx.globalAlpha = 0.3 + depth * 0.12;
    ctx.beginPath();
    for (let i = depth; i < n; i += 3) {
      const fall = (13 + depth * 11 + spread(i, 3) * 9) * dpr;
      const x = spread(i, 1) * W + Math.sin(time * (0.5 + spread(i, 4) * 0.5) + i) * 9 * dpr + time * 5 * dpr - camX * k * par;
      const y = spread(i, 2) * H + time * fall - camY * k * par;
      const px = ((x % W) + W) % W - pad, py = ((y % H) + H) % H - pad;
      ctx.moveTo(px + r, py);
      ctx.arc(px, py, r, 0, TAU);
    }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** A knitted hat with a bobble on it, its brim across the origin, `s` units wide. */
export function paintHat(ctx: CanvasRenderingContext2D, s: number, color: string, flop: number): void {
  const u = s / 20;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.6 * u;
  ctx.strokeStyle = mix(color, '#ffffff', 0.35);
  ctx.fillStyle = mix(color, '#0b0920', 0.45);
  const tx = flop * 7 * u, ty = -15 * u;
  ctx.beginPath();
  ctx.moveTo(-8.5 * u, -1 * u);
  ctx.bezierCurveTo(-8 * u, -9 * u, tx - 5 * u, ty + 1 * u, tx, ty);
  ctx.bezierCurveTo(tx + 5 * u, ty + 1 * u, 8 * u, -9 * u, 8.5 * u, -1 * u);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Two rows of stitches.
  ctx.beginPath();
  for (const [y, half] of [[-5, 6.8], [-8.5, 5.2]] as const) for (let i = -2; i < 2; i++) {
    const a = (i / 2) * half * u, b = ((i + 1) / 2) * half * u, lean = flop * 7 * u * (-y / 15) * 0.6;
    ctx.moveTo(a + lean, y * u);
    ctx.lineTo((a + b) / 2 + lean, (y - 2) * u);
    ctx.lineTo(b + lean, y * u);
  }
  ctx.lineWidth = 0.9 * u;
  ctx.stroke();
  ctx.fillStyle = WOOL;
  ctx.beginPath();
  ctx.roundRect(-10 * u, -2.6 * u, 20 * u, 5.2 * u, 2.6 * u);
  ctx.moveTo(tx + 3.8 * u, ty - 1.5 * u);
  ctx.arc(tx, ty - 1.5 * u, 3.8 * u, 0, TAU);
  ctx.fill();
}

/** Ribbon and bow for a cache, round its middle. */
export function paintBow(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.strokeStyle = '#ff9ff3';
  ctx.fillStyle = '#5a2458';
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.8);
  ctx.lineTo(0, r * 0.8);
  ctx.stroke();
  ctx.beginPath();
  for (const s of [-1, 1]) {
    ctx.moveTo(0, -r * 0.8);
    ctx.bezierCurveTo(s * r * 0.35, -r * 1.75, s * r * 0.95, -r * 1.45, s * r * 0.75, -r * 0.95);
    ctx.quadraticCurveTo(s * r * 0.5, -r * 0.7, 0, -r * 0.8);
  }
  ctx.fill();
  ctx.stroke();
}
