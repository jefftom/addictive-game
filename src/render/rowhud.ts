import { clamp } from '../core/math';
import { ENEMIES } from '../game/content/enemies';
import type { World } from '../game/world';
import { rowClock } from '../meta/row';
import type { HudState } from './hud';
import { FONT_DISPLAY, FONT_MONO, PAL } from './palette';

/** Seconds a split stays up after a captain falls. */
const SPLIT = 5;

/** How far ahead (below zero) or behind the best attempt the last captain fell; null where that one never got this far. */
export function rowGap(falls: readonly number[], best: readonly number[] | null): number | null {
  const i = falls.length - 1;
  return i >= 0 && best && best[i] !== undefined ? falls[i]! - best[i] : null;
}

/** Captains' Row: a crown for everyone in line, and the split when one of them falls. `y`: where the strip starts. */
export function drawRow(ctx: CanvasRenderingContext2D, world: World, w: number, h: number, ui: number, st: HudState, y: number, best: readonly number[] | null): void {
  const row = world.director.row;
  if (!row) return;
  const portrait = !!st.stickRadius && w < h;
  const step = 22 * ui, wide = step * (row.bouts.length - 1);
  const x0 = portrait ? 26 * ui : w / 2 - wide / 2;
  const cy = y + 9 * ui;
  const calm = st.flashes === false;
  row.bouts.forEach((b, i) => {
    const x = x0 + i * step;
    const color = ENEMIES[b.cast[0]!.kind].color;
    const now = i === row.beaten;
    const beat = now && row.fighting && !calm ? 0.75 + 0.25 * Math.sin(world.time * 5) : 1;
    ctx.globalAlpha = i < row.beaten ? 1 : now ? beat : 0.55;
    crown(ctx, x, cy, (now ? 8.5 : 7) * ui);
    if (i < row.beaten) {
      ctx.fillStyle = PAL.gold;
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(8,7,26,0.72)';
      ctx.fill();
      ctx.strokeStyle = now ? color : 'rgba(255,255,255,0.7)';
      ctx.lineWidth = (now ? 2 : 1.2) * ui;
      ctx.stroke();
    }
  });
  const fell = row.falls.at(-1);
  const age = fell === undefined ? Infinity : world.time - fell;
  if (age < SPLIT) {
    const gap = rowGap(row.falls, best);
    ctx.globalAlpha = clamp(age / 0.2, 0, 1) * clamp((SPLIT - age) / 0.5, 0, 1);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const at = rowClock(fell!), by = gap === null ? (best && row.falls.length > best.length ? 'FURTHEST YET' : '') : `${gap <= 0 ? '▲' : '▼'}${Math.abs(gap).toFixed(1)}s`;
    ctx.font = `700 ${15 * ui}px ${FONT_MONO}`;
    const a = ctx.measureText(at).width;
    ctx.font = `800 ${14 * ui}px ${FONT_DISPLAY}`;
    const b = by ? ctx.measureText(by).width + 10 * ui : 0;
    const x = portrait ? x0 - 8 * ui : w / 2 - (a + b) / 2, ty = cy + 22 * ui;
    ctx.fillStyle = 'rgba(8,7,26,0.72)';
    ctx.fillRect(x - 8 * ui, ty - 11 * ui, a + b + 16 * ui, 22 * ui);
    ctx.font = `700 ${15 * ui}px ${FONT_MONO}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(at, x, ty);
    ctx.font = `800 ${14 * ui}px ${FONT_DISPLAY}`;
    ctx.fillStyle = gap !== null && gap > 0 ? '#ff9fb5' : PAL.xp;
    ctx.fillText(by, x + a + 10 * ui, ty);
  }
  ctx.globalAlpha = 1;
}

/** Three points and a flat base, `r` from the middle to the side. */
function crown(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x - r, y + r * 0.75);
  ctx.lineTo(x - r, y - r * 0.55);
  ctx.lineTo(x - r * 0.45, y);
  ctx.lineTo(x, y - r * 0.95);
  ctx.lineTo(x + r * 0.45, y);
  ctx.lineTo(x + r, y - r * 0.55);
  ctx.lineTo(x + r, y + r * 0.75);
  ctx.closePath();
}
