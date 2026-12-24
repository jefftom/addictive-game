import { TAU, clamp } from '../core/math';
import { PLAYER_COLORS } from '../game/content/coop';
import { CROWN, PARTY } from '../game/content/party';
import type { World } from '../game/world';
import type { View } from './camera';
import { FONT_BODY, FONT_DISPLAY, FONT_MONO, PAL } from './palette';
import { drawPilotMark } from './pilots';
import { HAZARD, paintCrown } from './partyfx';

/** What the round does not know: who is flying, and how the night stands. */
export interface PartyTable {
  names: string[];
  stars: number[];
  /** How many of the seats, from the first, belong to somebody in the room. */
  people: number;
}

export interface Plate { x: number; y: number; w: number; h: number }

export interface PartyLayout {
  plates: Plate[];
  /** Pixels along the top that the ring keeps clear of. */
  top: number;
  /** How wide the strip beside the ring is; 0 where the plates are on top. */
  side: number;
}

/** One plate per captain: down both sides of the ring where there is room beside it, or in a row on top of it. */
export function partyLayout(n: number, w: number, h: number, ui: number, inset: number): PartyLayout {
  const gap = 6 * ui, edge = 10 * ui, ph = 50 * ui, side = (w - h) / 2;
  if (side >= 150 * ui) {
    const pw = Math.min(side - edge * 2, 210 * ui);
    return {
      side, top: 8 * ui,
      plates: Array.from({ length: n }, (_, i) => ({ x: i % 2 ? w - edge - pw : edge, y: inset + 4 * ui + (i >> 1) * (ph + gap), w: pw, h: ph })),
    };
  }
  const narrow = w < 760 * ui, room = narrow ? w - edge * 2 : Math.min(w - (inset + edge) * 2, n * 196 * ui);
  const pw = (room - gap * (n - 1)) / n, y = narrow ? inset + 2 * ui : edge;
  return { side: 0, top: y + ph, plates: Array.from({ length: n }, (_, i) => ({ x: (w - room) / 2 + i * (pw + gap), y, w: pw, h: ph })) };
}

/** Breaks a line of text into as many as it takes. */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = [];
  for (const word of text.split(' ')) {
    const line = out.length > 0 ? `${out[out.length - 1]} ${word}` : word;
    if (out.length > 0 && ctx.measureText(line).width <= max) out[out.length - 1] = line;
    else out.push(word);
  }
  return out;
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * TAU, k = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  ctx.closePath();
}

function pip(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, on: boolean, color: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = on ? color : 'rgba(255,255,255,0.12)';
  ctx.fill();
}

/** Text no wider than `max`, set smaller if need be. */
function fit(ctx: CanvasRenderingContext2D, text: string, weight: number, px: number, font: string, max: number): void {
  ctx.font = `${weight} ${px}px ${font}`;
  const w = ctx.measureText(text).width;
  if (w > max) ctx.font = `${weight} ${Math.floor(px * (max / w))}px ${font}`;
}

export function drawPartyHud(ctx: CanvasRenderingContext2D, world: World, view: View, w: number, h: number, ui: number, inset: number, ps: number, table: PartyTable): void {
  const g = world.party!, layout = partyLayout(world.players.length, w, h, ui, inset), { plates } = layout;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.textBaseline = 'middle';

  for (const [pid, box] of plates.entries()) {
    const c = g.crew[pid]!, color = PLAYER_COLORS[pid % 4]!, won = g.phase === 'over' && g.winners.includes(pid);
    const { x, y } = box, pad = 8 * ui;
    ctx.globalAlpha = c.out ? 0.5 : 1;
    ctx.fillStyle = won ? 'rgba(60,48,16,0.92)' : 'rgba(9,8,26,0.86)';
    ctx.strokeStyle = won ? PAL.gold : color;
    ctx.lineWidth = (won ? 3 : 1.6) * ui;
    ctx.beginPath();
    ctx.roundRect(x, y, box.w, box.h, 7 * ui);
    ctx.fill();
    ctx.stroke();
    drawPilotMark(ctx, pid, x + pad + 6 * ui, y + 15 * ui, 5.5 * ui, color);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    fit(ctx, table.names[pid]!, 700, 13 * ui, FONT_DISPLAY, box.w - pad * 2 - 18 * ui);
    ctx.fillText(table.names[pid]!, x + pad + 17 * ui, y + 15.5 * ui);
    for (let i = 0; i < PARTY.stars; i++) {
      star(ctx, x + pad + 6 * ui + i * 14 * ui, y + 35 * ui, 6 * ui);
      ctx.fillStyle = i < table.stars[pid]! ? PAL.gold : 'rgba(255,255,255,0.14)';
      ctx.fill();
    }
    // How this round is going, on the right.
    const rx = x + box.w - pad;
    ctx.textAlign = 'right';
    if (c.out) {
      ctx.fillStyle = HAZARD;
      ctx.font = `800 ${13 * ui}px ${FONT_DISPLAY}`;
      ctx.fillText('OUT', rx, y + 35 * ui);
    } else if (g.id === 'beams' || g.id === 'dodge') {
      const n = Math.max(PARTY.pips, c.pips);
      for (let i = 0; i < n; i++) pip(ctx, rx - 5 * ui - i * 12 * ui, y + 35 * ui, 4.2 * ui, i < c.pips, PAL.hp);
    } else if (g.id === 'crown' || g.id === 'shards') {
      ctx.fillStyle = g.def.color;
      ctx.font = `800 ${18 * ui}px ${FONT_MONO}`;
      ctx.fillText(g.id === 'crown' ? c.score.toFixed(1) : String(c.score), rx, y + 35 * ui);
      if (g.id === 'crown' && g.crown.holder === pid) {
        ctx.save();
        ctx.translate(rx - 8 * ui, y + 14 * ui);
        paintCrown(ctx, 7 * ui);
        ctx.restore();
      }
    } else if (g.id === 'potato' && g.engine.holder === pid) {
      ctx.fillStyle = HAZARD;
      ctx.font = `800 ${13 * ui}px ${FONT_DISPLAY}`;
      ctx.fillText('HOT!', rx, y + 35 * ui);
    }
  }
  ctx.globalAlpha = 1;

  // Name tags.
  for (const p of world.players) {
    if (!p.alive && (p.pid >= table.people || g.phase !== 'play')) continue;
    const sx = view.ox + p.x * view.k, sy = view.oy + p.y * view.k + (p.r + 21) * ps * view.k, color = PLAYER_COLORS[p.pid % 4]!;
    ctx.font = `800 ${11 * ui}px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.5 * ui;
    ctx.strokeStyle = 'rgba(5,4,15,0.9)';
    ctx.strokeText(table.names[p.pid]!, sx, sy);
    ctx.fillStyle = color;
    ctx.fillText(table.names[p.pid]!, sx, sy);
  }

  if (g.phase === 'ready') intro(ctx, g.def, PARTY.ready - g.t, w, h, view, ui, layout);
  else if (g.phase === 'play' && g.t < 0.7) {
    const k = g.t / 0.7;
    ctx.globalAlpha = 1 - k * k;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${(80 + 50 * k) * ui}px ${FONT_DISPLAY}`;
    ctx.fillText('GO!', w / 2, view.oy);
  }
  if (g.id === 'crown' && g.phase === 'play' && g.t < 2.5) hint(ctx, `${CROWN.goal} seconds in the crown`, w, view, ui);
  ctx.restore();
}

function hint(ctx: CanvasRenderingContext2D, text: string, w: number, view: View, ui: number): void {
  ctx.globalAlpha = 0.8;
  ctx.textAlign = 'center';
  ctx.font = `600 ${14 * ui}px ${FONT_BODY}`;
  ctx.fillStyle = PAL.gold;
  ctx.fillText(text, w / 2, view.oy + 60 * ui);
}

/** The game, its one rule, and three, two, one. It keeps off the ships: inside the circle they start on, or else beside or below the ring. */
function intro(ctx: CanvasRenderingContext2D, def: { name: string; rule: string; tip: string; color: string }, left: number, w: number, h: number, view: View, ui: number, layout: PartyLayout): void {
  const n = Math.max(1, Math.ceil(left)), beat = 1 - (n - left), inK = clamp((PARTY.ready - left) / 0.3, 0, 1);
  const inside = view.k * 310 >= 290 * ui, pad = 14 * ui;
  const room = inside ? view.k * 310 : layout.side > 0 ? layout.side - 20 * ui : Math.min(w - 20 * ui, 520 * ui);
  const max = room - pad * 2;
  ctx.textAlign = 'center';
  const blocks: { lines: string[]; font: string; color: string; step: number }[] = [];
  const add = (text: string, weight: number, px: number, family: string, color: string): void => {
    ctx.font = `${weight} ${px * ui}px ${family}`;
    blocks.push({ lines: wrap(ctx, text, max), font: ctx.font, color, step: px * 1.25 * ui });
  };
  add(def.name.toUpperCase(), 900, 27, FONT_DISPLAY, def.color);
  add(def.rule, 700, 17, FONT_BODY, '#ffffff');
  add(def.tip, 500, 14, FONT_BODY, 'rgba(214,220,255,0.78)');
  const count = inside ? 58 * ui : 0;
  const tall = blocks.reduce((sum, b) => sum + b.lines.length * b.step, 0) + 12 * ui + pad * 2 + count;
  const below = view.oy + (PARTY.ring + 14) * view.k;
  const cx = inside || layout.side === 0 ? view.ox : layout.side / 2;
  const top = inside ? view.oy - tall / 2 : layout.side > 0 ? layout.plates.at(-1)!.y + layout.plates.at(-1)!.h + 14 * ui : Math.min(below, h - tall - 8 * ui);

  ctx.globalAlpha = inK;
  ctx.fillStyle = 'rgba(6,5,20,0.82)';
  ctx.beginPath();
  ctx.roundRect(cx - room / 2, top, room, tall, 12 * ui);
  ctx.fill();
  ctx.strokeStyle = def.color;
  ctx.lineWidth = 2 * ui;
  ctx.stroke();
  let y = top + pad;
  for (const b of blocks) {
    ctx.font = b.font;
    ctx.fillStyle = b.color;
    for (const line of b.lines) {
      ctx.fillText(line, cx, y + b.step / 2);
      y += b.step;
    }
    y += 6 * ui;
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${((inside ? 40 : 64) + 14 * beat) * ui}px ${FONT_DISPLAY}`;
  ctx.fillText(String(n), view.ox, inside ? top + tall - pad - 24 * ui : view.oy);
}
