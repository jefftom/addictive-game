import { TAU, clamp } from '../core/math';
import { AFFIXES, COMMANDER, HOARDER } from '../game/content/affixes';
import { LUNCH, LUNCHES } from '../game/content/lunch';
import { GATEWAY, ROUTES } from '../game/content/routes';
import { GATES, SIGNALS } from '../game/content/signals';
import { ULTS } from '../game/content/ults';
import type { Enemy, Hazard, LunchBox, RouteGate, Signal } from '../game/types';
import { HUG_RADIUS, ultReady } from '../game/ultimates';
import type { PlayerState, World } from '../game/world';
import { ULT_COLOR } from './arenahud';
import { FONT_BODY, PAL } from './palette';
import { seen, type ViewRect } from './view';

const FROST = '#bfe9ff';

function ring(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.5, r), 0, TAU);
  ctx.stroke();
}

function hexPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, a: number): void {
  for (let i = 0; i <= 6; i++) {
    const t = a + (i / 6) * TAU;
    if (i === 0) ctx.moveTo(x + Math.cos(t) * r, y + Math.sin(t) * r);
    else ctx.lineTo(x + Math.cos(t) * r, y + Math.sin(t) * r);
  }
}

/** World-space dressing for ultimates, elite twists, blast markers and signals. Reads the sim, never changes it; the caller sets the world transform. */
export class FieldFx {
  /** Under the enemies: fields, pull zones, the frozen-time wash. */
  drawGround(ctx: CanvasRenderingContext2D, world: World, time: number, view: ViewRect, flashes: boolean): void {
    ctx.save();
    if (world.freezeT > 0) {
      const left = clamp(world.freezeT / 0.6, 0, 1);
      ctx.globalAlpha = 0.13 * left;
      ctx.fillStyle = '#4fa8ff';
      ctx.fillRect(view.x, view.y, view.w, view.h);
    }
    for (const h of world.hazards) if (seen(view, h.x, h.y, h.r)) this.hazard(ctx, h);
    for (const b of world.lunches.boxes) if (seen(view, b.x, b.y, LUNCH.radius)) this.lunchbox(ctx, b, world.lunches.t, time);
    ctx.globalCompositeOperation = 'lighter';
    const s = world.signals.active;
    if (s?.id === 'beacon') {
      if (world.trial) this.holdLine(ctx, s, time);
      else this.beacon(ctx, s, time);
    }
    else if (s?.id === 'slipstream') this.gates(ctx, s, time, flashes);
    for (const g of world.routes.gates) this.jumpGate(ctx, g, world.routes.t, time, flashes);
    for (const e of world.enemies) {
      if (e.dead || e.affixes.length === 0 || !seen(view, e.x, e.y, COMMANDER.radius)) continue;
      if (e.affixes.includes('commander')) this.aura(ctx, e, time);
      if (e.affixes.includes('hoarder')) this.vacuum(ctx, e, time);
    }
    for (const p of world.players) {
      if (p.ultT <= 0 || !p.alive) continue;
      const id = p.ult;
      const total = ULTS[id].duration;
      if (id === 'hug') {
        const R = HUG_RADIUS * Math.sqrt(p.stats.area);
        ctx.strokeStyle = '#6fd2ff';
        for (let i = 0; i < 4; i++) {
          const k = (time * 1.6 + i / 4) % 1;
          ctx.globalAlpha = 0.5 * k;
          ctx.lineWidth = 1 + 4 * k;
          ring(ctx, p.x, p.y, R * (1 - k) + 30);
        }
      } else if (id === 'finale') {
        ctx.strokeStyle = ULT_COLOR;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        for (let i = 0; i < 7; i++) {
          const a = p.ultPhase + (i / 7) * TAU;
          ctx.moveTo(p.x + Math.cos(a) * 26, p.y + Math.sin(a) * 26);
          ctx.lineTo(p.x + Math.cos(a) * 64, p.y + Math.sin(a) * 64);
        }
        ctx.stroke();
      } else if (id === 'timeout') {
        const k = 1 - p.ultT / total;
        ctx.strokeStyle = FROST;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.35;
        // A clock face around the pilot: the hand sweeps once over the whole freeze.
        ring(ctx, p.x, p.y, 58);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + Math.cos(-Math.PI / 2 + k * TAU) * 54, p.y + Math.sin(-Math.PI / 2 + k * TAU) * 54);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU;
          ctx.moveTo(p.x + Math.cos(a) * 52, p.y + Math.sin(a) * 52);
          ctx.lineTo(p.x + Math.cos(a) * 58, p.y + Math.sin(a) * 58);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /** Over the enemies, under the pilots' bullets: frost shells and the ramming shell. */
  drawOver(ctx: CanvasRenderingContext2D, world: World, time: number, flashes: boolean): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (world.freezeT > 0) {
      ctx.strokeStyle = FROST;
      ctx.lineWidth = 1.4;
      // Shells tremble just before time starts again, so the thaw never surprises anyone.
      const warn = world.freezeT < 0.9;
      ctx.globalAlpha = warn && flashes ? 0.3 + 0.25 * Math.sin(time * 26) : 0.5;
      ctx.beginPath();
      for (const e of world.enemies) if (!e.dead) hexPath(ctx, e.x, e.y, e.r * 1.3, e.id);
      ctx.stroke();
    }
    for (const e of world.enemies) {
      if (e.dead) continue;
      if (e.affixes.length > 0) this.affixMarks(ctx, e, time, flashes);
      else if (e.kind === 'courier') this.courier(ctx, e, world.signals.active, time);
    }
    for (const h of world.hazards) if (h.kind === 'meteor') this.falling(ctx, h);
    for (const p of world.players) {
      if (!world.isUp(p)) continue;
      if (p.slipT > 0) this.slipWake(ctx, p, time);
      if (p.ultT > 0 && p.ult === 'ram') this.ramShell(ctx, p, time, flashes);
      else if (ultReady(p)) this.readyHalo(ctx, p, time, flashes);
      if (p.ultT > 0) {
        ctx.globalAlpha = 0.75;
        ctx.strokeStyle = ULT_COLOR;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 34, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(p.ultT / ULTS[p.ult].duration, 0, 1));
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /** Blast marker: the outline is the reach, the disc fills it as the fuse runs down. */
  private hazard(ctx: CanvasRenderingContext2D, h: Hazard): void {
    const k = clamp(1 - h.fuse / h.fuseMax, 0, 1);
    const color = AFFIXES.volatile.color;
    ctx.globalAlpha = 0.1 + 0.08 * k;
    ctx.fillStyle = '#ff5a2a';
    ctx.beginPath();
    ctx.arc(h.x, h.y, h.r, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.16 + 0.12 * k;
    ctx.beginPath();
    ctx.arc(h.x, h.y, h.r * k, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.55 + 0.4 * k;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2 + 2 * k;
    ring(ctx, h.x, h.y, h.r);
  }

  /** The rock itself, coming in from the upper left. */
  private falling(ctx: CanvasRenderingContext2D, h: Hazard): void {
    const left = clamp(h.fuse / h.fuseMax, 0, 1);
    const x = h.x - left * 300;
    const y = h.y - left * 480;
    const g = ctx.createLinearGradient(x, y, x - 60, y - 96);
    g.addColorStop(0, '#ffd9a0');
    g.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.globalAlpha = 0.9 - 0.5 * left;
    ctx.strokeStyle = g;
    ctx.lineCap = 'round';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 60, y - 96);
    ctx.stroke();
    ctx.fillStyle = '#fff1d6';
    ctx.beginPath();
    hexPath(ctx, x, y, 8, h.x);
    ctx.fill();
    ctx.lineCap = 'butt';
  }

  /** Cease Fire's circle: a cool boundary that turns orange while the pilot is outside it. */
  private holdLine(ctx: CanvasRenderingContext2D, s: Signal, time: number): void {
    ctx.fillStyle = ctx.strokeStyle = s.lit ? SIGNALS.beacon.color : '#ff9f43';
    ctx.globalAlpha = 0.04;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = s.lit ? 0.5 : 0.95;
    ctx.lineWidth = s.lit ? 2 : 5;
    ctx.setLineDash([22, 10]);
    ctx.lineDashOffset = -time * 20;
    ring(ctx, s.x, s.y, s.r);
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
  }

  private beacon(ctx: CanvasRenderingContext2D, s: Signal, time: number): void {
    const color = SIGNALS.beacon.color;
    const k = clamp(s.progress / s.goal, 0, 1);
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.05 + 0.1 * k;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.45;
    ctx.setLineDash([16, 12]);
    ctx.lineDashOffset = -time * 26;
    ring(ctx, s.x, s.y, s.r);
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
    if (k > 0) {
      ctx.globalAlpha = 0.95;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, -Math.PI / 2, -Math.PI / 2 + TAU * k);
      ctx.stroke();
    }
    // Radio pings, then the buoy: a tall crystal mast between two solar vanes.
    for (let i = 0; i < 2; i++) {
      const f = (time * 0.55 + i / 2) % 1;
      ctx.globalAlpha = 0.4 * (1 - f);
      ctx.lineWidth = 1.5;
      ring(ctx, s.x, s.y, 14 + f * (s.r - 14));
    }
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(0.12 * Math.sin(time * 1.3));
    ctx.globalAlpha = 0.95;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(7, 0);
    ctx.lineTo(0, 16);
    ctx.lineTo(-7, 0);
    ctx.closePath();
    ctx.rect(-26, -5, 14, 10);
    ctx.rect(12, -5, 14, 10);
    ctx.moveTo(-12, 0);
    ctx.lineTo(12, 0);
    ctx.stroke();
    ctx.globalAlpha = 0.35;
    ctx.fill();
    ctx.restore();
  }

  private gates(ctx: CanvasRenderingContext2D, s: Signal, time: number, flashes: boolean): void {
    ctx.strokeStyle = SIGNALS.slipstream.color;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.22;
    ctx.setLineDash([10, 14]);
    ctx.lineDashOffset = -time * 90;
    ctx.beginPath();
    for (let i = s.progress; i < s.gates.length; i++) {
      const g = s.gates[i]!;
      if (i === s.progress) ctx.moveTo(g.x, g.y);
      else ctx.lineTo(g.x, g.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
    for (let i = s.progress; i < s.gates.length; i++) {
      const g = s.gates[i]!;
      const live = i === s.progress;
      const from = s.gates[i - 1] ?? null;
      const to = s.gates[i + 1] ?? null;
      const a = to ? Math.atan2(to.y - g.y, to.x - g.x) : from ? Math.atan2(g.y - from.y, g.x - from.x) : 0;
      ctx.globalAlpha = live ? 0.95 : 0.3;
      ctx.lineWidth = live ? 4 : 2;
      ctx.strokeStyle = live ? '#e6d8ff' : SIGNALS.slipstream.color;
      const spin = flashes ? time * 1.6 : time * 0.5;
      ctx.beginPath();
      for (let j = 0; j < 4; j++) {
        const b = spin + (j / 4) * TAU;
        ctx.moveTo(g.x + Math.cos(b) * GATES.radius, g.y + Math.sin(b) * GATES.radius);
        ctx.arc(g.x, g.y, GATES.radius, b, b + 1.1);
      }
      ctx.stroke();
      // Chevrons point down the course.
      ctx.beginPath();
      const slide = live ? (time * 1.8) % 1 : 0;
      for (let j = 0; j < 3; j++) {
        const d = -26 + (j + slide) * 18;
        const cx = g.x + Math.cos(a) * d;
        const cy = g.y + Math.sin(a) * d;
        ctx.moveTo(cx + Math.cos(a + 2.4) * 16, cy + Math.sin(a + 2.4) * 16);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a - 2.4) * 16, cy + Math.sin(a - 2.4) * 16);
      }
      ctx.lineWidth = live ? 3 : 1.5;
      ctx.stroke();
      if (live) {
        ctx.globalAlpha = 0.07;
        ctx.fillStyle = SIGNALS.slipstream.color;
        ctx.beginPath();
        ctx.arc(g.x, g.y, GATES.radius, 0, TAU);
        ctx.fill();
      }
    }
  }

  /** A way on: two counter-turning rings with starlight falling into the middle, and the time it stays open round the rim. */
  private jumpGate(ctx: CanvasRenderingContext2D, g: RouteGate, t: number, time: number, flashes: boolean): void {
    const def = ROUTES[g.id];
    const k = clamp(t / GATEWAY.ready, 0, 1);
    const R = GATEWAY.radius * (0.25 + 0.75 * k * (2 - k));
    const spin = time * (flashes ? 1.4 : 0.4);
    ctx.fillStyle = ctx.strokeStyle = def.color;
    ctx.globalAlpha = 0.14 * k;
    ctx.beginPath();
    ctx.arc(g.x, g.y, R, 0, TAU);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
      const f = 1 - ((time * 0.7 + i / 9) % 1);
      const a = i * 2.4 + (1 - f) * 1.6;
      ctx.moveTo(g.x + Math.cos(a) * R * f, g.y + Math.sin(a) * R * f);
      ctx.lineTo(g.x + Math.cos(a - 0.25) * R * Math.min(1, f + 0.18), g.y + Math.sin(a - 0.25) * R * Math.min(1, f + 0.18));
    }
    ctx.globalAlpha = 0.6 * k;
    ctx.stroke();
    for (const [r, n, dir, w, alpha] of [[1, 3, 1, 5, 0.95], [1.16, 6, -1, 2, 0.55]] as const) {
      ctx.globalAlpha = alpha * k;
      ctx.lineWidth = w;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const a = dir * spin + (i / n) * TAU;
        ctx.moveTo(g.x + Math.cos(a) * R * r, g.y + Math.sin(a) * R * r);
        ctx.arc(g.x, g.y, R * r, a, a + (TAU / n) * 0.68);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = 0.8 * k;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(g.x, g.y, R * 1.3, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(1 - t / GATEWAY.stay, 0, 1));
    ctx.stroke();
  }

  /** A tin with a handle, in its cook's colour, turning over in the void. */
  private lunchbox(ctx: CanvasRenderingContext2D, b: LunchBox, t: number, time: number): void {
    const def = LUNCHES[b.id];
    const k = clamp(t / 0.5, 0, 1);
    const pop = 1 + 0.35 * Math.sin(k * Math.PI);
    ctx.save();
    ctx.globalAlpha = k * clamp((LUNCH.stay - t) / 1.5, 0, 1);
    ctx.translate(b.x, b.y + 3 * Math.sin(time * 1.8 + b.x));
    // Room to fly into, drawn as wide as it is.
    ctx.strokeStyle = ctx.fillStyle = def.color;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([7, 6]);
    ctx.lineDashOffset = -time * 9;
    ring(ctx, 0, 0, LUNCH.radius);
    ctx.setLineDash([]);
    ctx.rotate(0.12 * Math.sin(time * 1.3 + b.y));
    ctx.scale(pop * k, pop * k);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -12, 7, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(-20, -12, 40, 27, 6);
    ctx.fillStyle = '#12102c';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = def.color;
    ctx.fillRect(-20, -5, 40, 2);
    ctx.fillRect(-4, -7, 8, 6);
    ctx.font = `800 14px ${FONT_BODY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(def.icon, 0, 6);
    ctx.restore();
  }

  private slipWake(ctx: CanvasRenderingContext2D, p: PlayerState, time: number): void {
    const v = Math.hypot(p.vx, p.vy);
    if (v < 30) return;
    const ux = p.vx / v;
    const uy = p.vy / v;
    ctx.globalAlpha = 0.6 * clamp(p.slipT / 0.5, 0, 1);
    ctx.strokeStyle = SIGNALS.slipstream.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = -2; i <= 2; i++) {
      const len = 34 + 14 * Math.sin(time * 17 + i * 2);
      const sx = p.x - ux * 18 - uy * i * 8;
      const sy = p.y - uy * 18 + ux * i * 8;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - ux * len, sy - uy * len);
    }
    ctx.stroke();
  }

  private aura(ctx: CanvasRenderingContext2D, e: Enemy, time: number): void {
    ctx.strokeStyle = AFFIXES.commander.color;
    ctx.fillStyle = AFFIXES.commander.color;
    ctx.globalAlpha = 0.045;
    ctx.beginPath();
    ctx.arc(e.x, e.y, COMMANDER.radius, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 20]);
    ctx.lineDashOffset = time * 40;
    ring(ctx, e.x, e.y, COMMANDER.radius);
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
  }

  private vacuum(ctx: CanvasRenderingContext2D, e: Enemy, time: number): void {
    ctx.strokeStyle = AFFIXES.hoarder.color;
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      const k = 1 - ((time * 0.8 + i / 3) % 1);
      const a = time * 1.4 + (i / 3) * TAU;
      ctx.globalAlpha = 0.32 * (1 - k) + 0.05;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r + (HOARDER.radius - e.r) * k, a, a + 1.5);
      ctx.stroke();
    }
  }

  /** Icons above the hull, plus one tell per twist that reads without them. */
  private affixMarks(ctx: CanvasRenderingContext2D, e: Enemy, time: number, flashes: boolean): void {
    const size = Math.max(15, e.r * 0.8);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${size}px ${FONT_BODY}`;
    e.affixes.forEach((id, i) => {
      const def = AFFIXES[id];
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = def.color;
      ctx.fillText(def.icon, e.x + (i - (e.affixes.length - 1) / 2) * size * 1.2, e.y - e.r * 1.6 - size * 0.75);
      ctx.strokeStyle = def.color;
      if (id === 'warded' && e.ward > 0) {
        const k = e.ward / e.wardMax;
        ctx.lineWidth = 1.5 + 2.5 * k;
        ctx.globalAlpha = 0.45 + 0.45 * k;
        ctx.beginPath();
        hexPath(ctx, e.x, e.y, e.r * 1.9, time * 0.5);
        ctx.stroke();
        ctx.globalAlpha = 0.1 * k;
        ctx.fill();
      } else if (id === 'volatile') {
        ctx.lineWidth = 2.5;
        ctx.globalAlpha = 0.5 + (flashes ? 0.35 : 0.1) * Math.sin(time * 7);
        ctx.beginPath();
        for (let j = 0; j < 8; j++) {
          const a = (j / 8) * TAU + time * 0.7;
          ctx.moveTo(e.x + Math.cos(a) * e.r * 1.75, e.y + Math.sin(a) * e.r * 1.75);
          ctx.lineTo(e.x + Math.cos(a) * e.r * 2.05, e.y + Math.sin(a) * e.r * 2.05);
        }
        ctx.stroke();
      }
    });
  }

  private courier(ctx: CanvasRenderingContext2D, e: Enemy, s: Signal | null, time: number): void {
    ctx.strokeStyle = SIGNALS.courier.color;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.r * 1.9, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(e.hp / e.maxHp, 0, 1));
    ctx.stroke();
    // Its getaway clock.
    if (s) {
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r * 2.3, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(1 - s.t / s.limit, 0, 1));
      ctx.stroke();
    }
    ctx.fillStyle = '#fff1c2';
    for (let i = 0; i < 5; i++) {
      const f = (time * 1.3 + i / 5) % 1;
      const a = e.angle + Math.PI + Math.sin(i * 9.7) * 0.5;
      const d = e.r + f * 46;
      ctx.globalAlpha = 0.8 * (1 - f);
      ctx.beginPath();
      hexPath(ctx, e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, 2.6 * (1 - f) + 0.8, i);
      ctx.fill();
    }
  }

  private ramShell(ctx: CanvasRenderingContext2D, p: PlayerState, time: number, flashes: boolean): void {
    const ending = p.ultT < 1;
    const a = Math.atan2(p.vy, p.vx);
    ctx.globalAlpha = ending && flashes ? 0.45 + 0.35 * Math.sin(time * 24) : 0.75;
    ctx.strokeStyle = PAL.gold;
    ctx.lineWidth = 3;
    ctx.beginPath();
    hexPath(ctx, p.x, p.y, 46, a);
    ctx.stroke();
    ctx.globalAlpha *= 0.4;
    ctx.fillStyle = PAL.gold;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(a) * 66, p.y + Math.sin(a) * 66);
    ctx.lineTo(p.x + Math.cos(a + 0.9) * 48, p.y + Math.sin(a + 0.9) * 48);
    ctx.lineTo(p.x + Math.cos(a) * 34, p.y + Math.sin(a) * 34);
    ctx.lineTo(p.x + Math.cos(a - 0.9) * 48, p.y + Math.sin(a - 0.9) * 48);
    ctx.closePath();
    ctx.fill();
  }

  /** A quiet orbiting pair of sparks: the ultimate is ready. */
  private readyHalo(ctx: CanvasRenderingContext2D, p: PlayerState, time: number, flashes: boolean): void {
    const spin = flashes ? time * 3 : time;
    ctx.strokeStyle = ULT_COLOR;
    ctx.lineWidth = 2.2;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    for (let i = 0; i < 2; i++) {
      const a = spin + i * Math.PI;
      ctx.moveTo(p.x + Math.cos(a) * 30, p.y + Math.sin(a) * 30);
      ctx.arc(p.x, p.y, 30, a, a + 0.8);
    }
    ctx.stroke();
  }
}
