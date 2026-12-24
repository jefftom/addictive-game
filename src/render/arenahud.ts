import { TAU, clamp } from '../core/math';
import { PLAYER_COLORS } from '../game/content/coop';
import { BOSS_KINDS, ENEMIES } from '../game/content/enemies';
import { SIGNALS } from '../game/content/signals';
import { ULTS } from '../game/content/ults';
import type { PlayerState, World } from '../game/world';
import type { Enemy, Signal } from '../game/types';
import { coopPanelLayout, type HudState } from './hud';
import { edgeIndicator } from './pilots';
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
  return clamp(p.ultT > 0 ? p.ultT / ULTS[p.ult].duration : p.ultCharge, 0, 1);
}

function signalCount(s: Signal): { k: number; text: string } {
  switch (s.id) {
    case 'hunt':
    case 'slipstream':
      return { k: s.progress / s.goal, text: `${s.progress} / ${s.goal}` };
    case 'beacon':
      return { k: s.progress / s.goal, text: s.progress > 0 ? `${Math.floor((s.progress / s.goal) * 100)}%` : 'REACH IT' };
    case 'courier':
      return { k: s.progress, text: `HULL ${Math.ceil((1 - s.progress) * 100)}%` };
    case 'meteors':
      return { k: s.progress / s.goal, text: s.hits === 0 ? 'UNTOUCHED' : 'HOLD ON' };
  }
}

/** Storm Level 10 sends two captains at once: the second one's hull goes under the classic boss bar. */
function secondCaptain(world: World): Enemy | null {
  if (!world.boss || world.boss.dead) return null;
  return world.enemies.find((e) => !e.dead && e !== world.boss && BOSS_KINDS.has(e.kind)) ?? null;
}

function secondBossBar(ctx: CanvasRenderingContext2D, e: Enemy, w: number, h: number, ui: number, st: HudState): void {
  const portrait = !!st.stickRadius && w < h;
  const bw = Math.min(460 * ui, portrait ? w - 232 * ui : w * 0.5);
  // Portrait phones keep the score right below, so the bar tucks in tight and goes without a name.
  const cx = portrait ? (w + 200 * ui) / 2 : w / 2;
  const x = cx - bw / 2, y = (portrait ? 83 : 97) * ui, bh = (portrait ? 5 : 7) * ui;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 ${11 * ui}px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#ffb27a';
  if (!portrait) ctx.fillText(ENEMIES[e.kind].name.toUpperCase(), cx, y - 4 * ui, bw);
  ctx.fillStyle = 'rgba(255,140,66,0.18)';
  ctx.fillRect(x, y, bw, bh);
  ctx.fillStyle = '#ff8c42';
  ctx.fillRect(x, y, bw * clamp(e.hp / e.maxHp, 0, 1), bh);
}

/** The running signal: a strip under the timer, and an arrow at the screen edge when its target is out of view. */
function signalStrip(ctx: CanvasRenderingContext2D, world: World, w: number, h: number, ui: number, st: HudState): void {
  const s = world.signals.active;
  if (!s) return;
  const def = SIGNALS[s.id];
  const portrait = !!st.stickRadius && w < h;
  const slide = clamp(s.t / 0.35, 0, 1);
  const bw = Math.min((portrait ? 250 : 300) * ui, w * 0.5);
  // Portrait phones: under the build rows on the left, clear of the combo and the comms panel.
  const cx = portrait ? 16 * ui + bw / 2 : w / 2;
  const y = (portrait ? 146 : world.boss ? (secondCaptain(world) ? 112 : 96) : 72) * ui - (1 - slide) * 14 * ui;
  const { k, text } = signalCount(s);
  const left = Math.max(0, s.limit - s.t);
  ctx.globalAlpha = slide;
  ctx.fillStyle = 'rgba(8,7,26,0.72)';
  ctx.fillRect(cx - bw / 2, y, bw, 34 * ui);
  ctx.fillStyle = def.color;
  ctx.fillRect(cx - bw / 2, y, 3 * ui, 34 * ui);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `800 ${12 * ui}px ${FONT_DISPLAY}`;
  ctx.fillText(`${def.icon}  ${def.name.toUpperCase()}`, cx - bw / 2 + 11 * ui, y + 12 * ui, bw * 0.6);
  ctx.textAlign = 'right';
  ctx.font = `700 ${12 * ui}px ${FONT_MONO}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, cx + bw / 2 - 8 * ui, y + 12 * ui);
  const bx = cx - bw / 2 + 11 * ui;
  const bwIn = bw - 19 * ui;
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(bx, y + 22 * ui, bwIn, 4 * ui);
  ctx.fillStyle = def.color;
  ctx.fillRect(bx, y + 22 * ui, bwIn * clamp(k, 0, 1), 4 * ui);
  if (s.id !== 'meteors') {
    // Time left: a thin line that turns red for the last five seconds.
    ctx.fillStyle = left < 5 ? '#ff6b8a' : 'rgba(255,255,255,0.5)';
    ctx.fillRect(bx, y + 28 * ui, bwIn * clamp(left / Math.max(def.limit, 0.1), 0, 1), 1.5 * ui);
  }

  if (s.id === 'hunt' || s.id === 'meteors' || !st.view) return;
  const { k: zk, ox, oy } = st.view;
  const edge = edgeIndicator(s.x * zk + ox, s.y * zk + oy, w, h, 46 * ui);
  if (!edge) return;
  ctx.save();
  ctx.translate(edge.x, edge.y);
  ctx.beginPath();
  ctx.arc(0, 0, 17 * ui, 0, TAU);
  ctx.fillStyle = 'rgba(8,7,26,0.8)';
  ctx.fill();
  ctx.lineWidth = 2 * ui;
  ctx.strokeStyle = def.color;
  ctx.stroke();
  ctx.fillStyle = def.color;
  ctx.textAlign = 'center';
  ctx.font = `800 ${16 * ui}px ${FONT_BODY}`;
  ctx.fillText(def.icon, 0, 1 * ui);
  ctx.rotate(edge.angle);
  ctx.beginPath();
  ctx.moveTo(33 * ui, 0);
  ctx.lineTo(21 * ui, -8 * ui);
  ctx.lineTo(21 * ui, 8 * ui);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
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
  ctx.fillText(ULTS[p.ult].icon, x, y + r * 0.06);
}

/**
 * The running signal and the ultimate meters, drawn over the classic HUD: a badge beside the hull bar in
 * solo, the button itself on touch, and a strip inside each co-op panel.
 */
export function drawArenaHud(ctx: CanvasRenderingContext2D, world: World, w: number, h: number, ui: number, st: HudState, arena: ArenaHudState): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  const flashes = st.flashes !== false;
  const second = secondCaptain(world);
  if (second) secondBossBar(ctx, second, w, h, ui, st);
  signalStrip(ctx, world, w, h, ui, st);
  ctx.globalAlpha = 1;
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
