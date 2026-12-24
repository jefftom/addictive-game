import { TAU, clamp } from '../core/math';
import { PLAYER_COLORS } from '../game/content/coop';
import { CROWN, PARTY } from '../game/content/party';
import type { StickState } from '../core/input';
import type { TableLayout } from '../core/table';
import type { Party } from '../game/party';
import type { World } from '../game/world';
import type { View } from './camera';
import { FONT_BODY, FONT_DISPLAY, FONT_MONO, PAL } from './palette';
import { drawPilotMark } from './pilots';
import { HAZARD, paintCrown } from './partyfx';

const EDGE = 10;

/** What the round does not know: who is flying, and how the night stands. */
export interface PartyTable {
  names: string[];
  stars: number[];
  /** How many of the seats, from the first, belong to somebody in the room. */
  people: number;
  /** Two of them at one touch screen, face to face. */
  across: boolean;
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

  for (const [pid, box] of plates.entries()) plate(ctx, g, table, pid, box, ui);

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
  else go(ctx, g, w / 2, view.oy, ui);
  if (g.id === 'crown' && g.phase === 'play' && g.t < 2.5) hint(ctx, `${CROWN.goal} seconds in the crown`, w / 2, view.oy + 60 * ui, ui);
  ctx.restore();
}

function go(ctx: CanvasRenderingContext2D, g: Party, x: number, y: number, ui: number): void {
  if (g.phase !== 'play' || g.t >= 0.7) return;
  const k = g.t / 0.7;
  ctx.globalAlpha = 1 - k * k;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${(80 + 50 * k) * ui}px ${FONT_DISPLAY}`;
  ctx.fillText('GO!', x, y);
}

function plate(ctx: CanvasRenderingContext2D, g: Party, table: PartyTable, pid: number, box: Plate, ui: number): void {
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
  ctx.globalAlpha = 1;
}

function hint(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, ui: number): void {
  ctx.globalAlpha = 0.8;
  ctx.textAlign = 'center';
  ctx.font = `600 ${14 * ui}px ${FONT_BODY}`;
  ctx.fillStyle = PAL.gold;
  ctx.fillText(text, x, y);
}

interface Block { lines: string[]; font: string; color: string; step: number }
type Rules = { name: string; rule: string; tip: string; color: string };

/** Name, rule and tip, broken into lines of at most `max`, and how tall the card for them is. */
function rules(ctx: CanvasRenderingContext2D, def: Rules, max: number, ui: number, pad: number, extra = 0): { blocks: Block[]; tall: number } {
  const blocks: Block[] = [];
  const add = (text: string, weight: number, px: number, family: string, color: string): void => {
    ctx.font = `${weight} ${px * ui}px ${family}`;
    blocks.push({ lines: wrap(ctx, text, max), font: ctx.font, color, step: px * 1.25 * ui });
  };
  add(def.name.toUpperCase(), 900, 27, FONT_DISPLAY, def.color);
  add(def.rule, 700, 17, FONT_BODY, '#ffffff');
  add(def.tip, 500, 14, FONT_BODY, 'rgba(214,220,255,0.78)');
  return { blocks, tall: blocks.reduce((sum, b) => sum + b.lines.length * b.step, 0) + 12 * ui + pad * 2 + extra };
}

function card(ctx: CanvasRenderingContext2D, blocks: readonly Block[], color: string, cx: number, top: number, room: number, tall: number, ui: number, pad: number): void {
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(6,5,20,0.82)';
  ctx.beginPath();
  ctx.roundRect(cx - room / 2, top, room, tall, 12 * ui);
  ctx.fill();
  ctx.strokeStyle = color;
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
}

/** The game, its one rule, and three, two, one. It keeps off the ships: inside the circle they start on, or else beside or below the ring. */
function intro(ctx: CanvasRenderingContext2D, def: Rules, left: number, w: number, h: number, view: View, ui: number, layout: PartyLayout): void {
  const n = Math.max(1, Math.ceil(left)), beat = 1 - (n - left), inK = clamp((PARTY.ready - left) / 0.3, 0, 1);
  const inside = view.k * 310 >= 290 * ui, pad = 14 * ui;
  const room = inside ? view.k * 310 : layout.side > 0 ? layout.side - 20 * ui : Math.min(w - 20 * ui, 520 * ui);
  const count = inside ? 58 * ui : 0;
  const { blocks, tall } = rules(ctx, def, room - pad * 2, ui, pad, count);
  const below = view.oy + (PARTY.ring + 14) * view.k;
  const cx = inside || layout.side === 0 ? view.ox : layout.side / 2;
  const top = inside ? view.oy - tall / 2 : layout.side > 0 ? layout.plates.at(-1)!.y + layout.plates.at(-1)!.h + 14 * ui : Math.min(below, h - tall - 8 * ui);

  ctx.globalAlpha = inK;
  card(ctx, blocks, def.color, cx, top, room, tall, ui, pad);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${((inside ? 40 : 64) + 14 * beat) * ui}px ${FONT_DISPLAY}`;
  ctx.fillText(String(n), view.ox, inside ? top + tall - pad - 24 * ui : view.oy);
}

/** Draws once for each of two captains facing each other: `paint` works as if theirs were the bottom edge. */
export function forBoth(ctx: CanvasRenderingContext2D, w: number, h: number, paint: (seat: 0 | 1) => void): void {
  for (const seat of [0, 1] as const) {
    ctx.save();
    if (seat === 1) {
      ctx.translate(w, h);
      ctx.rotate(Math.PI);
    }
    paint(seat);
    ctx.restore();
  }
}

/** One touch screen between two captains: everything there is to read stands twice, the right way up for each. */
export function drawTableHud(ctx: CanvasRenderingContext2D, world: World, view: View, t: TableLayout, ui: number, ps: number, table: PartyTable, sticks: readonly StickState[], stickR: number): void {
  const g = world.party!, { w, h } = t, big = ui * 1.15;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.textBaseline = 'middle';
  // Marks read the same from both ends, names do not.
  for (const p of world.players) {
    if (!p.alive && (p.pid >= table.people || g.phase !== 'play')) continue;
    const dy = (p.r + 19) * ps * view.k;
    drawPilotMark(ctx, p.pid, view.ox + p.x * view.k, view.oy + p.y * view.k + (p.pid === 1 ? -dy : dy), 5.5 * ui, PLAYER_COLORS[p.pid % 4]!);
  }
  forBoth(ctx, w, h, (seat) => {
    const p = world.players[seat]!, color = PLAYER_COLORS[seat]!, dash = t.dash[seat], rest = t.stick[seat], stick = sticks[seat]!;
    // The button, in the colour of the ship it moves.
    const ready = p.dashCharges >= 1;
    ctx.beginPath();
    ctx.arc(dash.x, dash.y, dash.r, 0, TAU);
    ctx.fillStyle = 'rgba(12,17,35,0.8)';
    ctx.fill();
    ctx.lineWidth = 2.5 * ui;
    ctx.strokeStyle = color;
    ctx.globalAlpha = ready ? 1 : 0.35;
    ctx.stroke();
    if (!ready && p.stats.dashCooldown > 0) {
      ctx.globalAlpha = 1;
      ctx.lineWidth = 4 * ui;
      ctx.beginPath();
      ctx.arc(dash.x, dash.y, dash.r, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(1 - p.dashRecharge / p.stats.dashCooldown, 0, 1));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${dash.r * 0.34}px ${FONT_DISPLAY}`;
    ctx.fillText(p.alive ? 'DASH' : 'THROW', dash.x, dash.y + 5 * ui);
    drawPilotMark(ctx, seat, dash.x, dash.y - dash.r * 0.42, 5 * ui, color);

    // The stick: where the thumb is, or where it could go.
    const held = stick.active, at = (x: number, y: number): [number, number] => (seat === 0 ? [x, y] : [w - x, h - y]);
    const [ox, oy] = held ? at(stick.ox, stick.oy) : [rest.x, rest.y], [x, y] = held ? at(stick.x, stick.y) : [ox, oy];
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = 2 * ui;
    ctx.globalAlpha = held ? 0.45 : 0.25;
    ctx.beginPath();
    ctx.arc(ox, oy, held ? stickR : rest.r, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = held ? 0.6 : 0.18;
    ctx.beginPath();
    ctx.arc(x, y, 20 * ui, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;

    if (g.phase === 'ready') {
      // The whole rulebook, clear of the button. There is nothing to steer yet.
      const left = PARTY.ready - g.t, n = Math.max(1, Math.ceil(left)), pad = 12 * big, edge = 10 * ui;
      const upright = h >= w, room = upright ? dash.x - dash.r - edge * 2 : w / 2 - t.ring - edge * 2;
      const { blocks, tall } = rules(ctx, g.def, room - pad * 2, big, pad);
      ctx.globalAlpha = clamp(g.t / 0.3, 0, 1);
      card(ctx, blocks, g.def.color, edge + room / 2, Math.max(upright ? h / 2 + t.ring * 0.8 : h / 2 + edge, h - tall - (upright ? 24 * ui : edge)), room, tall, big, pad);
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${(64 + 14 * (1 - (n - left))) * ui}px ${FONT_DISPLAY}`;
      ctx.fillText(String(n), w / 2, h / 2 + 44 * ui);
      return;
    }
    const plates: [number, number][] = [[seat, EDGE * ui], [seat + 2, w - EDGE * ui - t.plateW]];
    for (const [pid, px] of plates) if (pid < world.players.length) plate(ctx, g, table, pid, { x: px, y: t.plateY, w: t.plateW, h: 50 * ui }, ui);
    go(ctx, g, w / 2, h / 2 + 60 * ui, ui);
    if (g.id === 'crown' && g.phase === 'play' && g.t < 2.5) hint(ctx, `${CROWN.goal} seconds in the crown`, w / 2, h / 2 + 100 * ui, ui);
  });
  ctx.restore();
}
