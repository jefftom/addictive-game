import { COMBO_MULTS, COMBO_TIERS, comboMult, comboTier } from '../game/combo';
import { PLAYER_COLORS } from '../game/content/coop';
import { SHIPS } from '../game/content/ships';
import { paintBell } from './bell';
import type { View } from './camera';
import { drawPilotMark } from './pilots';
import { ENEMIES } from '../game/content/enemies';
import { PASSIVES } from '../game/content/passives';
import { WEAPONS } from '../game/content/weapons';
import type { EnemyKind, PassiveId } from '../game/types';
import type { World } from '../game/world';
import { TAU, clamp, formatNumber, formatTime } from '../core/math';
import { FONT_BODY, FONT_DISPLAY, FONT_MONO, PAL } from './palette';
import { shoutName } from '../meta/names';

export interface HudState {
  /** Small passive ranks remain legible at the Deck's 1280×800 resolution. */
  minTextPx?: number;
  bestScore: number;
  touch: boolean;
  fps: number;
  showFps: boolean;
  fxLabel: string;
  xpFlash: number;
  hpFlash: number[];
  view?: View;
  flashes?: boolean;
  comboBreak: { value: number; t: number } | null;
  /** How far a captain's hull bar has filled up while it makes its entrance (absent = all the way). */
  bossFill?: number;
  dashButton: { x: number; y: number; r: number };
  /** The key that dashes, when it is one of the pilot's own. */
  dashKey?: string;
  stickRadius?: number;
  stick: { active: boolean; ox: number; oy: number; x: number; y: number };
  /** Reserved space at the top-right for the DOM pause button (device px). */
  pauseInset: number;
}

function bar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, k: number, fill: string, back: string, glow = 0): void {
  ctx.fillStyle = back;
  ctx.fillRect(x, y, w, h);
  if (k > 0) {
    if (glow > 0) {
      ctx.shadowColor = fill;
      ctx.shadowBlur = glow;
    }
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w * clamp(k, 0, 1), h);
    ctx.shadowBlur = 0;
  }
}

export function drawHud(ctx: CanvasRenderingContext2D, world: World, w: number, h: number, ui: number, st: HudState): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  if (world.coop) drawCoopHud(ctx, world, w, h, ui, st);
  else drawSoloHud(ctx, world, w, h, ui, st);
}

function drawSoloHud(ctx: CanvasRenderingContext2D, world: World, w: number, h: number, ui: number, st: HudState): void {
  if (!world.trial) xpBar(ctx, world, w, ui, st);
  soloStatus(ctx, world, ui, st);
  topCentre(ctx, world, w, ui, st, !!st.stickRadius && w < h);
  topRight(ctx, world, w, ui, st, !!st.stickRadius && w < h);
  touchControls(ctx, world, ui, st);
  fpsLine(ctx, world, ui, st, h - 8 * ui);
}

function xpBar(ctx: CanvasRenderingContext2D, world: World, w: number, ui: number, st: HudState): void {
  // ── XP bar (full width, top) ──
  const xpH = 6 * ui;
  bar(ctx, 0, 0, w, xpH, world.xp / world.xpNext, PAL.xp, 'rgba(69,232,255,0.12)', 12 * ui);
  if (st.xpFlash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${st.xpFlash * 0.8})`;
    ctx.fillRect(0, 0, w, xpH);
  }

}

function soloStatus(ctx: CanvasRenderingContext2D, world: World, ui: number, st: HudState): void {
  const m = 16 * ui, xpH = 6 * ui;
  const p = world.players[0]!, stats = p.stats;
  // ── Top-left: level, HP, dash ──
  let y = xpH + 12 * ui;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = `800 ${13 * ui}px ${FONT_DISPLAY}`;
  ctx.fillStyle = PAL.xp;
  ctx.fillText(world.trial ? world.trial.def.name.toUpperCase() : `LV ${world.level}`, m, y);
  y += 20 * ui;

  const hpW = 190 * ui;
  const hpH = 12 * ui;
  const hpK = p.hp / stats.maxHp;
  const low = hpK < 0.3;
  bar(ctx, m, y, hpW, hpH, hpK, low ? '#ff2d55' : PAL.hp, PAL.hpBack, 10 * ui);
  if (st.hpFlash[0]! > 0) {
    ctx.fillStyle = `rgba(255,255,255,${st.hpFlash[0]!})`;
    ctx.fillRect(m, y, hpW, hpH);
  }
  ctx.font = `700 ${10 * ui}px ${FONT_MONO}`;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.ceil(p.hp)} / ${stats.maxHp}`, m + hpW - 4 * ui, y + 1.5 * ui);
  ctx.textAlign = 'left';
  y += hpH + 8 * ui;

  // Dash charges.
  const pip = 9 * ui;
  for (let i = 0; i < stats.dashCharges; i++) {
    const cx = m + pip + i * pip * 2.6;
    const cy = y + pip;
    const ready = i < p.dashCharges;
    ctx.beginPath();
    ctx.moveTo(cx, cy - pip);
    ctx.lineTo(cx + pip, cy);
    ctx.lineTo(cx, cy + pip);
    ctx.lineTo(cx - pip, cy);
    ctx.closePath();
    ctx.lineWidth = 1.5 * ui;
    ctx.strokeStyle = '#c9b8ff';
    ctx.stroke();
    if (ready) {
      ctx.shadowColor = '#c9b8ff';
      ctx.shadowBlur = 10 * ui;
      ctx.fillStyle = '#e6deff';
      ctx.fill();
      ctx.shadowBlur = 0;
    } else if (i === Math.floor(p.dashCharges) && stats.dashCooldown > 0) {
      const k = 1 - Math.max(0, p.dashRecharge) / stats.dashCooldown;
      ctx.save();
      ctx.clip();
      ctx.fillStyle = 'rgba(201,184,255,0.45)';
      ctx.fillRect(cx - pip, cy + pip - pip * 2 * k, pip * 2, pip * 2 * k);
      ctx.restore();
    }
  }
  ctx.font = `600 ${10 * ui}px ${FONT_BODY}`;
  ctx.fillStyle = PAL.textDim;
  ctx.fillText(st.touch ? 'DASH' : `${st.dashKey ?? 'SPACE'}  DASH`, m + stats.dashCharges * pip * 2.6 + 4 * ui, y + pip * 0.45);
  if (world.hasRelic('shield', p.pid)) {
    ctx.fillStyle = p.shieldReady ? '#7ff9ff' : 'rgba(127,249,255,0.3)';
    ctx.fillText(p.shieldReady ? '⬡ SHIELD' : `⬡ ${Math.ceil(20 - p.shieldT)}s`, m + 110 * ui, y + pip * 0.45);
  }
  y += pip * 2 + 10 * ui;

  // Build icons.
  const box = 26 * ui;
  let x = m;
  for (const wpn of p.build.weapons) {
    const def = WEAPONS[wpn.id];
    ctx.fillStyle = 'rgba(10,8,30,0.7)';
    ctx.fillRect(x, y, box, box);
    ctx.lineWidth = 1.5 * ui;
    ctx.strokeStyle = wpn.evolved ? PAL.gold : def.color;
    ctx.strokeRect(x + 0.5, y + 0.5, box - 1, box - 1);
    ctx.font = `700 ${15 * ui}px ${FONT_BODY}`;
    ctx.fillStyle = wpn.evolved ? PAL.gold : def.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(def.icon, x + box / 2, y + box / 2 + 1 * ui);
    // level pips
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = wpn.evolved || i < wpn.level ? (wpn.evolved ? PAL.gold : def.color) : 'rgba(255,255,255,0.15)';
      ctx.fillRect(x + 2 * ui + i * ((box - 4 * ui) / 5), y + box + 2 * ui, (box - 4 * ui) / 5 - 1.5 * ui, 2.5 * ui);
    }
    x += box + 6 * ui;
  }
  x = m;
  y += box + 9 * ui;
  const pbox = 19 * ui;
  for (const id of Object.keys(p.build.passives) as PassiveId[]) {
    const def = PASSIVES[id];
    const lvl = p.build.passives[id] ?? 0;
    ctx.fillStyle = 'rgba(10,8,30,0.7)';
    ctx.fillRect(x, y, pbox, pbox);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1 * ui;
    ctx.strokeRect(x + 0.5, y + 0.5, pbox - 1, pbox - 1);
    ctx.font = `700 ${11 * ui}px ${FONT_BODY}`;
    ctx.fillStyle = def.color;
    ctx.fillText(def.icon, x + pbox / 2, y + pbox / 2);
    ctx.font = `700 ${Math.max(8 * ui, st.minTextPx ?? 0)}px ${FONT_MONO}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(lvl), x + pbox - 3 * ui, y + pbox - 3 * ui);
    x += pbox + 4 * ui;
  }
  for (const id of p.build.relics) {
    ctx.font = `700 ${12 * ui}px ${FONT_BODY}`;
    ctx.fillStyle = PAL.gold;
    ctx.fillText('◆', x + pbox / 2, y + pbox / 2);
    x += pbox * 0.8;
    void id;
  }

}

/** Marks whoever has the ship's bell, in front of their (centred) name. */
function bellBeside(ctx: CanvasRenderingContext2D, text: string, cx: number, top: number, ui: number): void {
  ctx.save();
  ctx.translate(cx - ctx.measureText(text).width / 2 - 13 * ui, top);
  paintBell(ctx, 8.5 * ui);
  ctx.restore();
}

function topCentre(ctx: CanvasRenderingContext2D, world: World, w: number, ui: number, st: HudState, portrait = false): void {
  const xpH = 6 * ui;
  const cx = portrait ? (w + 200 * ui) / 2 : w / 2;
  // ── Top-centre: timer / boss ──
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `700 ${28 * ui}px ${FONT_MONO}`;
  ctx.fillStyle = world.victory ? PAL.gold : PAL.text;
  // The Row is timed to its last captain, not to the end of the bow.
  const row = world.director.row;
  if (!world.trial) ctx.fillText(formatTime(row?.done ? row.falls.at(-1)! : world.time), cx, xpH + 10 * ui);
  const boss = world.boss;
  if (boss && !boss.dead) {
    const bw = Math.min(460 * ui, portrait ? w - 232 * ui : w * 0.5);
    // A trial keeps its medal track above the captain's hull.
    const by = xpH + (world.trial ? 80 : 64) * ui;
    ctx.font = `800 ${12 * ui}px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#ff6b8a';
    ctx.fillText(nameOf(boss.kind).toUpperCase(), cx, by - 18 * ui);
    if (world.hasBell(boss)) bellBeside(ctx, nameOf(boss.kind).toUpperCase(), cx, by - 19 * ui, ui);
    bar(ctx, cx - bw / 2, by, bw, 9 * ui, (boss.hp / boss.maxHp) * (st.bossFill ?? 1), '#ff2d55', 'rgba(255,45,85,0.15)', 14 * ui);
  } else {
    const next = world.nextBoss();
    if (next) {
      const left = next.at - world.time;
      ctx.font = `600 ${11 * ui}px ${FONT_MONO}`;
      const bell = world.hasBell(next);
      const text = `${next.name.replace('The ', '').toUpperCase()} IN ${formatTime(left)}`;
      ctx.fillStyle = left < 20 ? '#ff6b8a' : bell ? PAL.gold : PAL.textDim;
      ctx.fillText(text, cx, xpH + 44 * ui);
      if (bell) bellBeside(ctx, text, cx, xpH + 42 * ui, ui);
    }
  }

}

function topRight(ctx: CanvasRenderingContext2D, world: World, w: number, ui: number, st: HudState, stacked = false): void {
  // Portrait phones put score below the timer and pause control, alongside the build.
  const m = 16 * ui, xpH = (stacked ? 86 : 6) * ui;
  // ── Top-right: score, best, combo ──
  const rx = w - m - (stacked ? 0 : st.pauseInset);
  ctx.textAlign = 'right';
  ctx.font = `700 ${24 * ui}px ${FONT_MONO}`;
  const beating = st.bestScore > 0 && world.score > st.bestScore;
  ctx.fillStyle = beating ? PAL.gold : PAL.text;
  if (beating) {
    ctx.shadowColor = PAL.gold;
    ctx.shadowBlur = 12 * ui;
  }
  if (!world.trial) ctx.fillText(formatNumber(world.score), rx, xpH + 10 * ui);
  ctx.shadowBlur = 0;
  ctx.font = `600 ${11 * ui}px ${FONT_MONO}`;
  if (st.bestScore > 0) {
    ctx.fillStyle = beating ? PAL.gold : PAL.textDim;
    ctx.fillText(beating ? '★ NEW BEST' : `BEST ${formatNumber(st.bestScore)}`, rx, xpH + 40 * ui);
    if (!beating) bar(ctx, rx - 110 * ui, xpH + 56 * ui, 110 * ui, 2 * ui, world.score / st.bestScore, 'rgba(255,201,60,0.8)', 'rgba(255,255,255,0.08)');
  }

  // Combo.
  const cy = xpH + 72 * ui;
  if (world.combo > 0) {
    const tier = comboTier(world.combo);
    const color = PAL.combo[tier] ?? '#fff';
    const mult = comboMult(world.combo);
    ctx.font = `900 ${34 * ui}px ${FONT_DISPLAY}`;
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 16 * ui;
    ctx.fillText(`×${mult}`, rx, cy);
    ctx.shadowBlur = 0;
    ctx.font = `700 ${14 * ui}px ${FONT_MONO}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${world.combo} COMBO`, rx, cy + 40 * ui);
    bar(ctx, rx - 120 * ui, cy + 60 * ui, 120 * ui, 3 * ui, world.comboTimer / world.comboWindow(), color, 'rgba(255,255,255,0.1)');
    if (tier < COMBO_TIERS.length - 1) {
      ctx.font = `600 ${10 * ui}px ${FONT_MONO}`;
      ctx.fillStyle = PAL.textDim;
      ctx.fillText(`×${COMBO_MULTS[tier + 1]} AT ${COMBO_TIERS[tier + 1]}`, rx, cy + 68 * ui);
    }
  }
  if (st.comboBreak && st.comboBreak.t > 0) {
    const k = st.comboBreak.t;
    ctx.globalAlpha = k;
    ctx.font = `700 ${14 * ui}px ${FONT_MONO}`;
    ctx.fillStyle = '#ff6b8a';
    ctx.fillText(`COMBO ${st.comboBreak.value} LOST`, rx + (1 - k) * 6 * ui * Math.sin(k * 40), cy + (world.combo > 0 ? 84 : 6) * ui);
    ctx.globalAlpha = 1;
  }
  if (world.overdriveT > 0) {
    ctx.font = `800 ${13 * ui}px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#ff4fd2';
    ctx.fillText(`OVERDRIVE ${world.overdriveT.toFixed(1)}`, rx, cy + 104 * ui);
  }

}

export function touchControls(ctx: CanvasRenderingContext2D, world: World, ui: number, st: HudState): void {
  const p = world.players[0]!, stats = p.stats;
  // ── Touch controls ──
  if (st.touch) {
    const db = st.dashButton;
    ctx.beginPath();
    ctx.arc(db.x, db.y, db.r, 0, TAU);
    ctx.fillStyle = st.stickRadius ? 'rgba(12,17,35,0.8)' : p.dashCharges >= 1 ? 'rgba(201,184,255,0.22)' : 'rgba(201,184,255,0.06)';
    ctx.fill();
    ctx.lineWidth = 2 * ui;
    ctx.strokeStyle = p.dashCharges >= 1 ? '#c9b8ff' : 'rgba(201,184,255,0.35)';
    ctx.stroke();
    if (p.dashCharges < stats.dashCharges && stats.dashCooldown > 0) {
      const k = 1 - Math.max(0, p.dashRecharge) / stats.dashCooldown;
      ctx.beginPath();
      ctx.arc(db.x, db.y, db.r + 5 * ui, -Math.PI / 2, -Math.PI / 2 + TAU * k);
      ctx.strokeStyle = '#c9b8ff';
      ctx.lineWidth = 3 * ui;
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${st.stickRadius ? db.r * 0.34 : 13 * ui}px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(world.party && !p.alive ? 'THROW' : 'DASH', db.x, db.y);
    if (st.stick.active) {
      ctx.beginPath();
      const radius = st.stickRadius ?? 56 * ui;
      ctx.arc(st.stick.ox, st.stick.oy, radius, 0, TAU);
      if (st.stickRadius) {
        ctx.fillStyle = 'rgba(12,17,35,0.3)';
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(127,249,255,0.35)';
      ctx.lineWidth = 2 * ui;
      ctx.stroke();
      ctx.beginPath();
      const dx = st.stick.x - st.stick.ox, dy = st.stick.y - st.stick.oy;
      const clamp = Math.min(1, radius / Math.max(1, Math.hypot(dx, dy)));
      ctx.arc(st.stick.ox + dx * clamp, st.stick.oy + dy * clamp, st.stickRadius ? radius * 0.38 : 22 * ui, 0, TAU);
      ctx.fillStyle = 'rgba(127,249,255,0.35)';
      ctx.fill();
    }
  }

}

function fpsLine(ctx: CanvasRenderingContext2D, world: World, ui: number, st: HudState, bottom: number): void {
  const m = 16 * ui;
  if (st.showFps) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.font = `600 ${10 * ui}px ${FONT_MONO}`;
    ctx.fillStyle = PAL.textDim;
    ctx.fillText(`${Math.round(st.fps)} FPS · ${world.enemies.length} enemies · ${st.fxLabel}`, m, bottom);
  }}

export interface CoopPanel { x: number; y: number; w: number; h: number; mode: 'full' | 'mid' | 'compact' }

export function coopHudBand(ui: number): number { return 92 * ui; }

export function coopPanelLayout(n: number, w: number, h: number, ui: number): CoopPanel[] {
  const m = 16 * ui, gap = 12 * ui, ph = 76 * ui;
  const pw = Math.min(250 * ui, (w - 2 * m - (n - 1) * gap) / n);
  return Array.from({ length: n }, (_, i) => ({
    x: n === 2 ? (i === 0 ? m : w - m - pw) : n === 3 ? (i === 0 ? m : i === 1 ? (w - pw) / 2 : w - m - pw) : m + i * (pw + gap),
    y: h - m - ph, w: pw, h: ph, mode: pw >= 180 * ui ? 'full' : pw >= 120 * ui ? 'mid' : 'compact',
  }));
}

function fitText(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  while (text.length && ctx.measureText(text + '…').width > width) text = text.slice(0, -1);
  return text + '…';
}

function drawCoopHud(ctx: CanvasRenderingContext2D, world: World, w: number, h: number, ui: number, st: HudState): void {
  xpBar(ctx, world, w, ui, st);
  ctx.textBaseline = 'top'; ctx.textAlign = 'left';
  ctx.font = `800 ${13 * ui}px ${FONT_DISPLAY}`; ctx.fillStyle = PAL.xp;
  const level = `LV ${world.level}`;
  ctx.fillText(level, 16 * ui, 18 * ui);
  const x = 24 * ui + ctx.measureText(level).width;
  ctx.font = `600 ${10 * ui}px ${FONT_MONO}`; ctx.fillStyle = PAL.textDim;
  ctx.fillText(`${world.players.length} CAPTAINS`, x, 20 * ui);
  topCentre(ctx, world, w, ui, st);
  topRight(ctx, world, w, ui, st);
  coopPanels(ctx, world, w, h, ui, st);
  fpsLine(ctx, world, ui, st, h - coopHudBand(ui) - 8 * ui);
}

function coopPanels(ctx: CanvasRenderingContext2D, world: World, w: number, h: number, ui: number, st: HudState): void {
  const panels = coopPanelLayout(world.players.length, w, h, ui);
  let up = 0, down = 0;
  for (const p of world.players) { if (world.isUp(p)) up++; else if (p.alive && p.downed) down++; }
  for (let i = 0; i < panels.length; i++) {
    const p = world.players[i]!, panel = panels[i]!, color = PLAYER_COLORS[p.pid % 4]!;
    const { x, y, w: pw, h: ph, mode } = panel;
    let alpha = p.downed ? 0.5 : 1;
    if (st.view) for (const pilot of world.players) if (pilot.alive) {
      const sx = pilot.x * st.view.k + st.view.ox, sy = pilot.y * st.view.k + st.view.oy;
      if (sx > x - 12 * ui && sx < x + pw + 12 * ui && sy > y - 12 * ui && sy < y + ph + 12 * ui) { alpha = Math.min(alpha, 0.45); break; }
    }
    ctx.save(); ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(10,8,30,0.62)'; ctx.fillRect(x, y, pw, ph);
    const last = up === 1 && down > 0 && world.isUp(p);
    ctx.strokeStyle = last ? '#ff6b8a' : color; ctx.lineWidth = 1.5 * ui;
    ctx.globalAlpha = alpha * (last ? st.flashes === false ? 0.75 : 0.65 + 0.25 * Math.sin(world.time * 5) : 0.5);
    ctx.strokeRect(x, y, pw, ph); ctx.globalAlpha = alpha;
    const left = x + 8 * ui, right = x + pw - 8 * ui;
    drawPilotMark(ctx, p.pid, left + 4 * ui, y + 12 * ui, 4.5 * ui, color);
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.font = `800 ${12 * ui}px ${FONT_DISPLAY}`; ctx.fillStyle = color;
    const name = fitText(ctx, shoutName(p.pid), pw - (p.downed || p.pendingCaches > 0 ? 66 : 30) * ui);
    ctx.fillText(name, left + 13 * ui, y + 6 * ui);
    // Whatever comes behind a long name makes way for it.
    const after = Math.max(38 * ui, 19 * ui + ctx.measureText(name).width);
    let headerRight = right;
    if (p.pendingCaches > 0) {
      ctx.textAlign = 'right'; ctx.font = `700 ${10 * ui}px ${FONT_MONO}`; ctx.fillStyle = PAL.gold;
      const cache = `◆${p.pendingCaches}`; ctx.fillText(cache, right, y + 8 * ui);
      headerRight -= ctx.measureText(cache).width + 5 * ui;
    }
    ctx.textAlign = 'left';
    if (p.downed) {
      ctx.font = `800 ${10 * ui}px ${FONT_DISPLAY}`; ctx.fillStyle = '#ff6b8a';
      ctx.fillText('DOWN', left + after, y + 8 * ui);
    } else if (mode === 'full') {
      ctx.font = `600 ${10 * ui}px ${FONT_BODY}`; ctx.fillStyle = PAL.textDim;
      ctx.fillText(fitText(ctx, SHIPS[p.ship].name.toUpperCase(), headerRight - left - after - 2 * ui), left + after + 2 * ui, y + 8 * ui);
    }
    const need = world.reviveNeed(p), ratio = p.hp / p.stats.maxHp;
    bar(ctx, left, y + 25 * ui, pw - 16 * ui, 10 * ui, p.downed ? p.reviveT / need : ratio,
      p.downed ? color : ratio < 0.3 ? PAL.danger : PAL.hp, PAL.hpBack);
    if (!p.downed && (st.hpFlash[p.pid] ?? 0) > 0) {
      ctx.fillStyle = `rgba(255,255,255,${st.hpFlash[p.pid]! * (st.flashes === false ? 0.35 : 1)})`;
      ctx.fillRect(left, y + 25 * ui, pw - 16 * ui, 10 * ui);
    }
    ctx.textAlign = 'right'; ctx.font = `700 ${9 * ui}px ${FONT_MONO}`; ctx.fillStyle = '#ffffff';
    ctx.fillText(p.downed ? `${p.reviveT > 0 ? 'REVIVING' : 'GET CLOSE'} · ${Math.max(0, need - p.reviveT).toFixed(1)}s`
      : mode === 'compact' ? `${Math.ceil(p.hp)}` : `${Math.ceil(p.hp)}/${p.stats.maxHp}`, right - 2 * ui, y + 25 * ui);
    for (let j = 0; j < p.stats.dashCharges; j++) {
      const cx = left + 7 * ui + j * 18 * ui, cy = y + 44 * ui, pip = 7 * ui;
      ctx.beginPath(); ctx.moveTo(cx, cy - pip); ctx.lineTo(cx + pip, cy); ctx.lineTo(cx, cy + pip); ctx.lineTo(cx - pip, cy); ctx.closePath();
      ctx.strokeStyle = '#c9b8ff'; ctx.lineWidth = 1.5 * ui; ctx.stroke();
      if (j < p.dashCharges) { ctx.fillStyle = '#e6deff'; ctx.fill(); }
      else if (j === Math.floor(p.dashCharges) && p.stats.dashCooldown > 0) {
        const k = 1 - Math.max(0, p.dashRecharge) / p.stats.dashCooldown;
        ctx.save(); ctx.clip(); ctx.fillStyle = 'rgba(201,184,255,0.45)';
        ctx.fillRect(cx - pip, cy + pip - pip * 2 * k, pip * 2, pip * 2 * k); ctx.restore();
      }
    }
    if (mode !== 'compact' && world.hasRelic('shield', p.pid)) {
      ctx.font = `600 ${10 * ui}px ${FONT_BODY}`; ctx.fillStyle = p.shieldReady ? '#7ff9ff' : 'rgba(127,249,255,0.3)';
      ctx.fillText(p.shieldReady ? '⬡' : `⬡ ${Math.ceil(20 - p.shieldT)}s`, right, y + 39 * ui);
    }
    if (mode !== 'compact') {
      let bx = left;
      for (const weapon of p.build.weapons) {
        const def = WEAPONS[weapon.id], ink = weapon.evolved ? PAL.gold : def.color;
        ctx.fillStyle = 'rgba(10,8,30,0.7)'; ctx.fillRect(bx, y + 54 * ui, 18 * ui, 18 * ui);
        ctx.strokeStyle = ink; ctx.lineWidth = ui; ctx.strokeRect(bx, y + 54 * ui, 18 * ui, 18 * ui);
        ctx.font = `700 ${12 * ui}px ${FONT_BODY}`; ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(def.icon, bx + 9 * ui, y + 63 * ui);
        for (let j = 0; j < 5; j++) { ctx.fillStyle = weapon.evolved || j < weapon.level ? ink : 'rgba(255,255,255,0.15)'; ctx.fillRect(bx + j * 3.6 * ui, y + 73 * ui, 2.6 * ui, 2 * ui); }
        bx += 20 * ui;
      }
      if (mode === 'full') {
        for (const id of Object.keys(p.build.passives) as PassiveId[]) {
          ctx.fillStyle = 'rgba(10,8,30,0.7)'; ctx.fillRect(bx, y + 56 * ui, 13 * ui, 13 * ui);
          ctx.fillStyle = PASSIVES[id].color; ctx.font = `700 ${10 * ui}px ${FONT_BODY}`;
          ctx.fillText(PASSIVES[id].icon, bx + 6.5 * ui, y + 62.5 * ui);
          ctx.fillStyle = '#ffffff'; ctx.font = `700 ${Math.max(7 * ui, st.minTextPx ?? 0)}px ${FONT_MONO}`;
          ctx.fillText(String(p.build.passives[id]), bx + 11 * ui, y + 68 * ui); bx += 14 * ui;
        }
        if (p.build.relics.length) { ctx.fillStyle = PAL.gold; ctx.font = `700 ${10 * ui}px ${FONT_MONO}`; ctx.textAlign = 'left'; ctx.fillText(`◆${p.build.relics.length}`, bx, y + 63 * ui); }
      }
    }
    ctx.restore();
  }
}

function nameOf(kind: EnemyKind): string {
  return ENEMIES[kind].name;
}
