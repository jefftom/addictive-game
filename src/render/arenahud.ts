import { TAU, clamp, formatNumber } from '../core/math';
import { COMET } from '../game/content/comets';
import { PLAYER_COLORS } from '../game/content/coop';
import { BOSS_KINDS, ENEMIES } from '../game/content/enemies';
import { FUSIONS, FUSION_COLOR } from '../game/content/fusions';
import { LUNCH, LUNCHES } from '../game/content/lunch';
import { GATEWAY, ROUTES } from '../game/content/routes';
import { SHIPS, livesLeft } from '../game/content/ships';
import { SIGNALS } from '../game/content/signals';
import { MEDAL_NAMES, RING_GATES } from '../game/content/trials';
import type { GhostGap } from '../meta/ghosts';
import { ULTS } from '../game/content/ults';
import { FRAMES } from '../game/trials';
import type { PlayerState, World } from '../game/world';
import { rivalColor, type ChaseHud } from '../meta/board';
import type { Enemy, Signal } from '../game/types';
import { coopPanelLayout, type HudState } from './hud';
import { edgeIndicator } from './pilots';
import { FONT_BODY, FONT_DISPLAY, FONT_MONO, PAL } from './palette';
import { pawPath } from './pawfx';
import { drawRow } from './rowhud';

export const ULT_COLOR = '#ffe08a';

/** What the arena HUD needs on top of the classic HUD's state. */
/** Pass It On: who is flying, and the one to beat, if anybody has been before them. */
export interface TurnHud {
  name: string;
  color: string;
  lead: { name: string; color: string; value: number; done: boolean } | null;
}

export interface ArenaHudState {
  /** Touch: the on-screen ultimate button. */
  ultButton: { x: number; y: number; r: number };
  /** The key or button that fires each pilot's ultimate (index = pid). */
  ultKeys: string[];
  /** The save's best in the trial being flown. */
  trialBest: number | null;
  /** A trial that goes round the table. */
  turn: TurnHud | null;
  /** The race with the ghost of that attempt, where one flies. */
  race: { readonly gap: GhostGap | null } | null;
  /** Captains' Row: when each captain fell on the best attempt so far. */
  row: readonly number[] | null;
  /** The climb up the Fleet Board and the race with the best run; null where neither applies. */
  chase: ChaseHud | null;
}

const MEDALS = ['#8d8ca8', '#e0935a', '#cfd8ea', '#ffd23f'] as const;

/** 0..1: charge while filling, time left while running. */
export function ultGauge(p: PlayerState): number {
  return clamp(p.ultT > 0 ? p.ultT / ULTS[p.ult].duration : p.ultCharge, 0, 1);
}

function signalCount(s: Signal): { k: number; text: string } {
  switch (s.id) {
    case 'hunt':
    case 'slipstream':
    case 'pod':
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

/** Where the strip under the timer starts: clear of the captains' bars, and of the build on an upright phone. */
const stripTop = (world: World, portrait: boolean): number => (portrait ? 146 : world.boss ? (secondCaptain(world) ? 112 : 96) : 72);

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
  const y = stripTop(world, portrait) * ui - (1 - slide) * 14 * ui;
  if (world.trial) {
    signalArrow(ctx, s, w, h, ui, st);
    return;
  }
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

  signalArrow(ctx, s, w, h, ui, st);
}

function signalArrow(ctx: CanvasRenderingContext2D, s: Signal, w: number, h: number, ui: number, st: HudState): void {
  if (s.id !== 'hunt' && s.id !== 'meteors') edgeArrow(ctx, s, SIGNALS[s.id], w, h, ui, st);
}

/** Points at something out of view from the edge of the screen. */
function edgeArrow(ctx: CanvasRenderingContext2D, at: { x: number; y: number }, def: { icon: string; color: string }, w: number, h: number, ui: number, st: HudState): void {
  if (!st.view) return;
  const { k: zk, ox, oy } = st.view;
  const edge = edgeIndicator(at.x * zk + ox, at.y * zk + oy, w, h, 46 * ui);
  if (!edge) return;
  ctx.save();
  // Clear of the hull bar, build icons and boss bar along the top.
  ctx.translate(edge.x, Math.max(edge.y, 158 * ui));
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

/** Each open gate's name, pay and price, in screen pixels so they read at any zoom. */
function gateLabels(ctx: CanvasRenderingContext2D, world: World, w: number, h: number, ui: number, st: HudState): void {
  if (!st.view) return;
  const { k: zk, ox, oy } = st.view;
  const { gates, t } = world.routes;
  for (const g of gates) {
    const def = ROUTES[g.id];
    const sx = g.x * zk + ox, sy = g.y * zk + oy;
    const R = GATEWAY.radius * 1.35 * zk;
    if (sx < -R || sx > w + R || sy < -R || sy > h + R) {
      edgeArrow(ctx, g, def, w, h, ui, st);
      continue;
    }
    ctx.globalAlpha = clamp((t - 0.3) / 0.4, 0, 1);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${R * 0.62}px ${FONT_BODY}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(def.icon, sx, sy);
    sign(ctx, def, sx, sy, R, w, h, ui);
  }
  ctx.globalAlpha = 1;
}

/** Name, pay and price under something to fly into, or over it when there is no room below. */
function sign(ctx: CanvasRenderingContext2D, def: { name: string; color: string; pay: string; price?: string }, sx: number, sy: number, R: number, w: number, h: number, ui: number): void {
  const rows: [text: string, font: string, color: string][] = [
    [def.name.toUpperCase(), `800 ${15 * ui}px ${FONT_DISPLAY}`, def.color],
    [def.pay, `700 ${13 * ui}px ${FONT_BODY}`, '#ffffff'],
  ];
  if (def.price) rows.push([def.price, `600 ${12 * ui}px ${FONT_BODY}`, '#ffb3a0']);
  let bw = 0;
  for (const [text, font] of rows) {
    ctx.font = font;
    bw = Math.max(bw, ctx.measureText(text).width);
  }
  bw += 20 * ui;
  const bh = (7 + rows.length * 17) * ui;
  const x = clamp(sx, bw / 2 + 6 * ui, w - bw / 2 - 6 * ui);
  const y = sy + R + bh + 8 * ui > h ? sy - R - bh - 6 * ui : sy + R + 6 * ui;
  ctx.fillStyle = 'rgba(8,7,26,0.78)';
  ctx.fillRect(x - bw / 2, y, bw, bh);
  ctx.fillStyle = def.color;
  ctx.fillRect(x - bw / 2, y, bw, 2 * ui);
  rows.forEach(([text, font, color], i) => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y + (14 + i * 17) * ui);
  });
}

/** What is in each lunchbox, once the call-out has made room. */
function lunchLabels(ctx: CanvasRenderingContext2D, world: World, w: number, h: number, ui: number, st: HudState): void {
  if (!st.view) return;
  const { k: zk, ox, oy } = st.view;
  const { boxes, t } = world.lunches;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = clamp((t - LUNCH.ready) / 0.3, 0, 1) * clamp((LUNCH.stay - t) / 1.5, 0, 1);
  for (const b of boxes) {
    const sx = b.x * zk + ox, sy = b.y * zk + oy;
    const R = LUNCH.radius * zk;
    if (sx > -R && sx < w + R && sy > -R && sy < h + R) sign(ctx, LUNCHES[b.id], sx, sy, R, w, h, ui);
  }
  ctx.globalAlpha = 1;
}

/** The route being flown: a tab under the build icons (and under the signal, where that shares the column). */
function routeTab(ctx: CanvasRenderingContext2D, world: World, w: number, h: number, ui: number, st: HudState): void {
  const id = world.routes.active;
  if (!id) return;
  const def = ROUTES[id];
  const column = !!st.stickRadius && w < h && world.signals.active;
  const x = 16 * ui, y = (world.coop ? 34 : column ? 182 : 146) * ui, bh = 18 * ui;
  const text = `${def.icon}  ${def.name.toUpperCase()}`;
  ctx.font = `800 ${11 * ui}px ${FONT_DISPLAY}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(8,7,26,0.72)';
  ctx.fillRect(x, y, ctx.measureText(text).width + 18 * ui, bh);
  ctx.fillStyle = def.color;
  ctx.fillRect(x, y, 3 * ui, bh);
  ctx.fillText(text, x + 10 * ui, y + bh / 2);
}

/** A fused pair shares one gold frame. */
function fusedFrames(ctx: CanvasRenderingContext2D, p: PlayerState, ui: number): void {
  ctx.lineWidth = 2 * ui;
  ctx.strokeStyle = FUSION_COLOR;
  for (const f of p.build.fusions) {
    const i = p.build.weapons.findIndex((w) => w.id === FUSIONS[f.id].needs[0]);
    const x = (16 + i * 32 - 3) * ui, y = 78 * ui, w = 64 * ui, h = 37 * ui, r = 5 * ui;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.stroke();
  }
}

/** A violet stud in the corner of a weapon's icon for every refit it carries. */
function refitStuds(ctx: CanvasRenderingContext2D, p: PlayerState, ui: number): void {
  p.build.weapons.forEach((w, i) => {
    for (let k = 0; k < w.refits.length; k++) {
      const x = (16 + i * 32 + 22 - k * 9) * ui, y = 81 * ui, r = 4.5 * ui;
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r, y);
      ctx.lineTo(x, y + r);
      ctx.lineTo(x - r, y);
      ctx.closePath();
      ctx.fillStyle = '#c46bff';
      ctx.fill();
      ctx.lineWidth = 1.2 * ui;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }
  });
}

/** Under the combo: the next score on the Fleet Board, and the race with your own best run. */
function chaseLines(ctx: CanvasRenderingContext2D, chase: ChaseHud, w: number, h: number, ui: number, st: HudState): void {
  const stacked = !!st.stickRadius && w < h;
  // Phones on their side have the touch buttons down there: left of the combo instead.
  const beside = !!st.stickRadius && !stacked;
  const rx = w - (beside ? 146 : 16) * ui - (stacked ? 0 : st.pauseInset);
  const y = (stacked ? 280 : beside ? 78 : 200) * ui;
  const bw = 110 * ui;
  const { passed, next, lead } = chase;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.font = `700 ${11 * ui}px ${FONT_MONO}`;
  if (passed && chase.passedT > 0) {
    ctx.fillStyle = rivalColor(passed);
    ctx.fillText(`▲ PASSED ${passed.short}`, rx, y);
    ctx.fillRect(rx - bw, y + 16 * ui, bw, 2 * ui);
  } else if (next) {
    ctx.fillStyle = PAL.textDim;
    ctx.fillText(`${next.short} ${formatNumber(next.score)}`, rx, y);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(rx - bw, y + 16 * ui, bw, 2 * ui);
    ctx.fillStyle = rivalColor(next);
    ctx.fillRect(rx - bw, y + 16 * ui, bw * clamp(chase.k, 0, 1), 2 * ui);
  }
  if (lead === null) return;
  ctx.fillStyle = lead < 0 ? '#ff9fb5' : PAL.xp;
  ctx.fillText(lead === 0 ? `LEVEL WITH ${chase.against}` : `${Math.abs(lead)}s ${lead < 0 ? 'BEHIND' : 'AHEAD OF'} ${chase.against}`, rx, y + 24 * ui);
}

/** Ahead of the ghost or behind it, right beside the number it is about. */
function gapMark(ctx: CanvasRenderingContext2D, gap: GhostGap | null, x: number, ui: number): void {
  if (!gap || gap.by === 0) return;
  ctx.font = `700 ${13 * ui}px ${FONT_MONO}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = gap.by < 0 ? '#ff9fb5' : PAL.xp;
  ctx.fillText(`${gap.by < 0 ? '▼' : '▲'}${gap.seconds ? `${Math.abs(gap.by).toFixed(1)}s` : Math.abs(gap.by)}`, x, 21 * ui);
}

/** Where the trial's panel goes: at the top, or on portrait phones between the hull bar and the pause button. */
function panelBox(w: number, ui: number, st: HudState, portrait: boolean): { x: number; bw: number } {
  const x = portrait ? 222 * ui : w / 2 - Math.min(190 * ui, w * 0.21);
  return { x, bw: portrait ? w - st.pauseInset - 14 * ui - x : Math.min(380 * ui, w * 0.42) };
}

/** Pass It On: the count, the clock and the one to beat. No medals here, only each other. */
function turnPanel(ctx: CanvasRenderingContext2D, world: World, w: number, h: number, ui: number, st: HudState, turn: TurnHud, gap: GhostGap | null): void {
  const { def, value, passed } = world.trial!, { lead } = turn;
  const portrait = !!st.stickRadius && w < h, { x, bw } = panelBox(w, ui, st, portrait);
  const course = def.goal === 'fastest', n = course ? passed : value, left = Math.max(0, def.limit - world.time);
  const ahead = !!lead && !lead.done && n > lead.value;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'center';
  ctx.font = `700 ${28 * ui}px ${FONT_MONO}`;
  ctx.fillStyle = ahead ? PAL.gold : PAL.text;
  const count = String(n), cx = x + bw / 2;
  ctx.fillText(count, cx, 12 * ui);
  gapMark(ctx, gap, cx + ctx.measureText(count).width / 2 + 8 * ui, ui);

  const row = (portrait ? 58 : 20) * ui;
  ctx.font = `700 ${(portrait ? 11 : 13) * ui}px ${FONT_MONO}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = left < 10 ? '#ff6b8a' : PAL.text;
  ctx.fillText(`${left.toFixed(left < 10 ? 1 : 0)} s`, x, row);
  ctx.textAlign = 'right';
  ctx.fillStyle = lead?.color ?? turn.color;
  ctx.fillText(lead ? `${lead.name} ${lead.done ? `${lead.value.toFixed(1)} s` : lead.value}` : turn.name, x + bw, row);

  const y = 47 * ui;
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x, y, bw, 4 * ui);
  // The mark to beat stands at four fifths. Without one, the bar is the clock.
  const goal = lead ? (lead.done ? RING_GATES : lead.value) : 0;
  ctx.fillStyle = ahead ? PAL.gold : turn.color;
  ctx.fillRect(x, y, bw * clamp(goal > 0 ? (n / goal) * 0.8 : 1 - left / def.limit, 0, 1), 4 * ui);
  if (goal === 0) return;
  ctx.fillStyle = lead!.color;
  ctx.fillRect(x + bw * 0.8 - 1.5 * ui, y - 4 * ui, 3 * ui, 12 * ui);
}

/** A trial's own top line: clock, count, the next medal, and a track with all three. */
function trialPanel(ctx: CanvasRenderingContext2D, world: World, w: number, h: number, ui: number, st: HudState, best: number | null, gap: GhostGap | null): void {
  const trial = world.trial!;
  const { def, value } = trial;
  const portrait = !!st.stickRadius && w < h;
  const { x, bw } = panelBox(w, ui, st, portrait);
  const cx = x + bw / 2;
  const race = def.goal === 'fastest';
  const left = Math.max(0, def.limit - world.time);
  // Races count down through the medals still on offer, everything else climbs toward them.
  const have = race ? def.medals.filter((m) => value <= m).length : trial.medal;
  const next = race ? have : Math.min(3, have + 1);
  const target = next > 0 ? def.medals[next - 1]! : 0;
  const s = world.signals.active;

  ctx.textBaseline = 'top';
  ctx.textAlign = 'center';
  ctx.font = `700 ${28 * ui}px ${FONT_MONO}`;
  ctx.fillStyle = have > 0 ? MEDALS[have]! : PAL.text;
  const count = def.goal === 'most' ? String(value) : value.toFixed(1);
  ctx.fillText(count, cx, 12 * ui);
  gapMark(ctx, gap, cx + ctx.measureText(count).width / 2 + 8 * ui, ui);

  ctx.font = `700 ${(portrait ? 11 : 13) * ui}px ${FONT_MONO}`;
  const row = (portrait ? 58 : 20) * ui;
  ctx.textAlign = 'left';
  if (race) {
    ctx.fillStyle = PAL.text;
    if (s) ctx.fillText(`${s.progress}/${s.goal}`, x, row);
  } else {
    ctx.fillStyle = left < 10 ? '#ff6b8a' : PAL.text;
    ctx.fillText(`${left.toFixed(left < 10 ? 1 : 0)} s`, x, row);
  }
  ctx.textAlign = 'right';
  if (next > 0) {
    ctx.fillStyle = MEDALS[next]!;
    ctx.fillText(have === 3 && !race ? 'GOLD!' : `${MEDAL_NAMES[next]!.toUpperCase()} ${target}${def.goal === 'most' ? '' : ' s'}`, x + bw, row);
  }

  const end = race ? def.medals[0] : def.medals[2];
  const y = 47 * ui;
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x, y, bw, 4 * ui);
  ctx.fillStyle = MEDALS[have]!;
  ctx.fillRect(x, y, bw * clamp(value / end, 0, 1), 4 * ui);
  for (let i = 0; i < 3; i++) {
    const on = race ? value <= def.medals[i]! : value >= def.medals[i]!;
    const mx = x + bw * (def.medals[i]! / end);
    const r = 6 * ui;
    ctx.beginPath();
    ctx.moveTo(mx, y + 2 * ui - r);
    ctx.lineTo(mx + r, y + 2 * ui);
    ctx.lineTo(mx, y + 2 * ui + r);
    ctx.lineTo(mx - r, y + 2 * ui);
    ctx.closePath();
    ctx.fillStyle = on ? MEDALS[i + 1]! : '#15122e';
    ctx.fill();
    ctx.lineWidth = 1.5 * ui;
    ctx.strokeStyle = MEDALS[i + 1]!;
    ctx.stroke();
  }
  if (best !== null && best < end) {
    // The pilot's own best: a notch to beat.
    const mx = x + bw * (best / end);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(mx, y - 2 * ui);
    ctx.lineTo(mx - 4 * ui, y - 8 * ui);
    ctx.lineTo(mx + 4 * ui, y - 8 * ui);
    ctx.closePath();
    ctx.fill();
  }
  if (trial.frames !== null) {
    // The comets still to throw.
    const step = Math.min(18 * ui, bw / FRAMES);
    for (let i = 0; i < FRAMES; i++) {
      ctx.beginPath();
      ctx.arc(cx + (i - (FRAMES - 1) / 2) * step, (portrait ? 84 : 64) * ui, 4.5 * ui, 0, TAU);
      ctx.fillStyle = i < trial.frames ? COMET.color : 'rgba(255,255,255,0.14)';
      ctx.fill();
    }
  }
  if (def.id === 'ceasefire' && s && !s.lit) {
    ctx.textAlign = 'center';
    ctx.font = `800 ${15 * ui}px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#ff9f43';
    ctx.fillText('BACK INTO THE CIRCLE', cx, (portrait ? 76 : 62) * ui);
  }
}

/** The Box counts its lives in paws. */
function lives(ctx: CanvasRenderingContext2D, n: number, x: number, y: number, ui: number): void {
  ctx.fillStyle = n > 1 ? '#ffe9c4' : '#ff6b8a';
  ctx.beginPath();
  pawPath(ctx, x + 8 * ui, y, 9 * ui);
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${15 * ui}px ${FONT_DISPLAY}`;
  ctx.fillText(`×${n}`, x + 21 * ui, y + 1 * ui);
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
  drawRow(ctx, world, w, h, ui, st, stripTop(world, !!st.stickRadius && w < h) * ui, arena.row);
  if (world.engine) edgeArrow(ctx, world.engine, { icon: '⚙\uFE0E', color: '#7ff9ff' }, w, h, ui, st);
  gateLabels(ctx, world, w, h, ui, st);
  lunchLabels(ctx, world, w, h, ui, st);
  routeTab(ctx, world, w, h, ui, st);
  for (const e of world.enemies) {
    if (e.boss && !e.dead) edgeArrow(ctx, e, { icon: '♛', color: ENEMIES[e.kind].color }, w, h, ui, st);
  }
  ctx.globalAlpha = 1;
  if (arena.chase) chaseLines(ctx, arena.chase, w, h, ui, st);
  if (world.trial && arena.turn) turnPanel(ctx, world, w, h, ui, st, arena.turn, arena.race?.gap ?? null);
  else if (world.trial) trialPanel(ctx, world, w, h, ui, st, arena.trialBest, arena.race?.gap ?? null);
  else if (world.coop) {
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
    fusedFrames(ctx, p, ui);
    refitStuds(ctx, p, ui);
    if (st.touch) gauge(ctx, p, arena.ultButton.x, arena.ultButton.y, arena.ultButton.r, ui, world.time, flashes);
    if (SHIPS[p.ship].lives) lives(ctx, livesLeft(p), (st.touch ? 214 : 262) * ui, 47 * ui, ui);
    if (!st.touch) {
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
