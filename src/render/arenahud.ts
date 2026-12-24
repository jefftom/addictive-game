import { TAU, clamp } from '../core/math';
import { PLAYER_COLORS } from '../game/content/coop';
import { SHIP_ULT, ULTS } from '../game/content/ults';
import type { PlayerState, World } from '../game/world';
import { coopPanelLayout, type HudState } from './hud';
import { FONT_BODY, FONT_DISPLAY, FONT_MONO, PAL } from './palette';

export const ULT_COLOR = '#ffe08a';

/** What the arena HUD needs on top of the classic HUD's state. */
export interface ArenaHudState {
  /** Touch: the on-screen ultimate button. */
  ultButton: { x: number; y: number; r: number };
  /** The key or button that fires each pilot's ultimate (index = pid). */
  ultKeys: string[];
}

/** 0..1: charge while filling, time left while running. */
export function ultGauge(p: PlayerState): number {
  return clamp(p.ultT > 0 ? p.ultT / ULTS[SHIP_ULT[p.ship]].duration : p.ultCharge, 0, 1);
}

function gauge(ctx: CanvasRenderingContext2D, p: PlayerState, x: number, y: number, r: number, ui: number, time: number, flashes: boolean): void {
  const ready = p.ultCharge >= 1;
  const lit = ready || p.ultT > 0;
  const pulse = ready && flashes ? 0.5 + 0.5 * Math.sin(time * 6) : 0;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = lit ? `rgba(120,90,20,${0.6 + 0.25 * pulse})` : 'rgba(10,8,30,0.7)';
  ctx.fill();
  ctx.lineWidth = 2 * ui;
  ctx.strokeStyle = 'rgba(255,224,138,0.22)';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * ultGauge(p));
  ctx.lineWidth = (lit ? 3.5 : 2.5) * ui;
  ctx.strokeStyle = lit ? ULT_COLOR : 'rgba(255,224,138,0.7)';
  if (ready) {
    ctx.shadowColor = ULT_COLOR;
    ctx.shadowBlur = (8 + 6 * pulse) * ui;
  }
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${r * 0.95}px ${FONT_BODY}`;
  ctx.fillStyle = lit ? '#ffffff' : 'rgba(255,224,138,0.6)';
  ctx.fillText(ULTS[SHIP_ULT[p.ship]].icon, x, y + r * 0.06);
}

/**
 * Ultimate meters, drawn over the classic HUD: a badge beside the hull bar in
 * solo, the button itself on touch, and a strip inside each co-op panel.
 */
export function drawArenaHud(ctx: CanvasRenderingContext2D, world: World, w: number, h: number, ui: number, st: HudState, arena: ArenaHudState): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  const flashes = st.flashes !== false;
  if (world.coop) {
    const panels = coopPanelLayout(world.players.length, w, h, ui);
    for (const p of world.players) {
      const panel = panels[p.pid]!;
      const left = panel.x + 8 * ui, width = panel.w - 16 * ui, y = panel.y + 20.5 * ui;
      const lit = p.ultCharge >= 1 || p.ultT > 0;
      ctx.globalAlpha = p.downed ? 0.4 : 1;
      ctx.fillStyle = 'rgba(255,224,138,0.14)';
      ctx.fillRect(left, y, width, 3 * ui);
      ctx.fillStyle = lit ? ULT_COLOR : 'rgba(255,224,138,0.6)';
      ctx.fillRect(left, y, width * ultGauge(p), 3 * ui);
      if (p.ultCharge >= 1 && !p.downed) {
        // A tab on top of the panel: visible from the couch, clear of the build row.
        const text = panel.mode === 'compact' ? arena.ultKeys[p.pid] ?? '' : `${arena.ultKeys[p.pid] ?? ''} ULTIMATE`;
        ctx.font = `800 ${10 * ui}px ${FONT_DISPLAY}`;
        const tab = Math.min(panel.w, ctx.measureText(text).width + 14 * ui);
        ctx.fillStyle = ULT_COLOR;
        ctx.fillRect(panel.x, panel.y - 16 * ui, tab, 15 * ui);
        ctx.fillStyle = '#241a00';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, panel.x + 7 * ui, panel.y - 8 * ui);
        ctx.fillStyle = PLAYER_COLORS[p.pid % 4]!;
        ctx.fillRect(panel.x, panel.y - 1.5 * ui, tab, 1.5 * ui);
      }
    }
  } else {
    const p = world.players[0]!;
    if (st.touch) gauge(ctx, p, arena.ultButton.x, arena.ultButton.y, arena.ultButton.r, ui, world.time, flashes);
    else {
      const x = 232 * ui, y = 50 * ui, r = 19 * ui;
      gauge(ctx, p, x, y, r, ui, world.time, flashes);
      ctx.textBaseline = 'top';
      ctx.font = `700 ${11 * ui}px ${FONT_MONO}`;
      ctx.fillStyle = p.ultCharge >= 1 ? ULT_COLOR : PAL.textDim;
      ctx.fillText(p.ultCharge >= 1 ? arena.ultKeys[0] ?? 'Q' : p.ultT > 0 ? `${Math.max(0, p.ultT).toFixed(1)}s` : `${Math.floor(p.ultCharge * 100)}%`, x, y + r + 6 * ui);
    }
  }
  ctx.restore();
}
