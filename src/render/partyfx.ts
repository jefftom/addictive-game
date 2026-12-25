import { TAU, clamp, damp, ease } from '../core/math';
import { PLAYER_COLORS } from '../game/content/coop';
import { BEAMS, CROWN, CUSHION, PARTY, PARTY_SHIP, POTATO, SHARDS, SHOVE, TENNIS } from '../game/content/party';
import type { Party } from '../game/party';
import type { GameEvent, Player } from '../game/types';
import type { World } from '../game/world';
import { paintEngine } from './overboardfx';
import { FONT_DISPLAY } from './palette';
import { mix, rgba } from './vessels';

export type PartyEvent = Extract<GameEvent, { t: 'party' }>;
export const HAZARD = '#ff8a3a';
const GOLD = '#ffd76a';
const HERE = '#7ff9ff';
const colorOf = (pid: number): string => PLAYER_COLORS[pid % PLAYER_COLORS.length]!;

interface Fall { x: number; y: number; vx: number; vy: number; t: number; pid: number }

/** Corners of a comet, as angle and share of the radius. */
const LUMP: readonly (readonly [number, number])[] = [[0, 1], [0.8, 0.86], [1.5, 1.04], [2.3, 0.88], [3.1, 1], [3.9, 0.9], [4.7, 1.06], [5.5, 0.84]];

/** The ring the party games are played on, and everything on it that is not a ship. */
export class PartyFx {
  /** Two captains face to face: what is written on the floor is there for both. */
  across = false;
  /** Ships on their way down. */
  falls: Fall[] = [];
  private trails: { x: number; y: number }[][] = [];
  private flare = 0;
  /** The crown hops to its new head instead of jumping there. */
  private readonly hat = { x: 0, y: 0 };

  clear(): void {
    this.falls = [];
    this.trails = [];
    this.flare = 0;
    this.hat.x = this.hat.y = 0;
  }

  consume(ev: PartyEvent, world: World): void {
    const g = world.party!;
    if (ev.e === 'out' && g.id === 'shove') {
      const p = world.players[ev.pid]!;
      this.falls.push({ x: ev.x, y: ev.y, vx: p.vx, vy: p.vy, t: 0, pid: ev.pid });
    }
    if (ev.e === 'hit' || ev.e === 'clash' || ev.e === 'out') this.flare = 1;
  }

  update(world: World, dt: number): void {
    this.flare = Math.max(0, this.flare - dt * 3);
    for (const f of this.falls) {
      f.t += dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vx *= 1 - damp(1.6, dt);
      f.vy *= 1 - damp(1.6, dt);
    }
    this.falls = this.falls.filter((f) => f.t < 1.1);
    const g = world.party!;
    const k = damp(g.crown.holder >= 0 ? 20 : 60, dt);
    this.hat.x += (g.crown.x - this.hat.x) * k;
    this.hat.y += (g.crown.y - this.hat.y) * k;
    for (const [i, s] of g.comets.entries()) {
      const t = (this.trails[i] ??= []);
      if (s.heat <= 0) t.length = 0;
      else if (dt > 0) t.push({ x: s.x, y: s.y });
      if (t.length > 14) t.shift();
    }
  }

  // ───────────────────────── under the ships ─────────────────────────

  drawGround(ctx: CanvasRenderingContext2D, world: World, time: number, flashes: boolean): void {
    const g = world.party!, R = g.ring, color = g.def.color;
    ctx.save();
    // The floor: dark enough to read four small ships on, whatever sector is behind it.
    const floor = ctx.createRadialGradient(0, 0, R * 0.1, 0, 0, R);
    floor.addColorStop(0, 'rgba(24,20,58,0.9)');
    floor.addColorStop(1, 'rgba(10,8,30,0.92)');
    ctx.fillStyle = floor;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    for (const k of [0.33, 0.66]) {
      ctx.globalAlpha = 0.13;
      ctx.beginPath();
      ctx.arc(0, 0, R * k, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.1;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.2;
      ctx.moveTo(Math.cos(a) * R * 0.33, Math.sin(a) * R * 0.33);
      ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R);
    }
    ctx.stroke();

    if (g.id === 'shove') this.brink(ctx, g, time);
    // The rim.
    ctx.globalCompositeOperation = 'lighter';
    for (const [w, a] of [[12, 0.14], [4, 0.85]] as const) {
      ctx.globalAlpha = a + (flashes ? 0.12 * this.flare : 0);
      ctx.lineWidth = w;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, R + (g.id === 'shove' ? 0 : 3), 0, TAU);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    if (g.id === 'beams') this.lamp(ctx, g, time);
    if (g.phase === 'play' && (g.id === 'shards' || g.left < 10)) this.clock(ctx, g);
    if (g.id === 'shards') this.shards(ctx, g, time);
    this.stands(ctx, world, g, time);
    ctx.restore();
  }

  /** Written on the floor, where everybody looks and nobody has to look up. */
  private clock(ctx: CanvasRenderingContext2D, g: Party): void {
    const n = Math.ceil(g.left), beat = n - g.left, last = n <= SHARDS.rush, lamp = g.id === 'beams', two = this.across ? 0.6 : 1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${(lamp ? 44 : 170 + (last ? 40 * (1 - beat) ** 3 : 0)) * two}px ${FONT_DISPLAY}`;
    ctx.fillStyle = lamp ? '#1b1436' : last ? '#ff9fb5' : '#ffffff';
    ctx.globalAlpha = lamp ? 0.9 : last ? 0.42 : 0.16;
    if (this.across) {
      // Once for each side of the table.
      for (const turn of [0, Math.PI]) {
        ctx.save();
        ctx.rotate(turn);
        ctx.fillText(String(n), 0, lamp ? 19 : 100);
        ctx.restore();
      }
    } else ctx.fillText(String(n), 0, 0);
    ctx.globalAlpha = 1;
  }

  /** Shove Off: where the floor has already gone, and the strip that goes next. */
  private brink(ctx: CanvasRenderingContext2D, g: Party, time: number): void {
    const R = g.ring;
    ctx.strokeStyle = HAZARD;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.22;
    ctx.setLineDash([7, 13]);
    ctx.lineDashOffset = -time * 12;
    ctx.beginPath();
    ctx.arc(0, 0, PARTY.ring, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    if (g.phase !== 'play' || g.t < SHOVE.from - 1.5) return;
    ctx.globalAlpha = 0.16 + 0.05 * Math.sin(time * 5);
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.arc(0, 0, R - 10, 0, TAU);
    ctx.stroke();
  }

  /** A disc in each captain's colour under their ship, and how the dash is coming along. */
  private stands(ctx: CanvasRenderingContext2D, world: World, g: Party, time: number): void {
    for (const p of world.players) {
      if (!p.alive) continue;
      const color = colorOf(p.pid), won = g.phase === 'over' && g.winners.includes(p.pid);
      const r = PARTY_SHIP.hull + 5;
      ctx.fillStyle = color;
      ctx.globalAlpha = won ? 0.4 + 0.15 * Math.sin(time * 9) : 0.2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.28;
      ctx.stroke();
      const k = p.dashCharges >= 1 ? 1 : 1 - clamp(p.dashRecharge / PARTY_SHIP.recharge, 0, 1);
      ctx.globalAlpha = k >= 1 ? 0.95 : 0.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, -Math.PI / 2, -Math.PI / 2 + TAU * k);
      ctx.stroke();
      if (g.id === 'crown' && g.crew[p.pid]!.score > 0) {
        ctx.strokeStyle = GOLD;
        ctx.globalAlpha = 0.9;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 7, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(g.crew[p.pid]!.score / CROWN.goal, 0, 1));
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  private shards(ctx: CanvasRenderingContext2D, g: Party, time: number): void {
    ctx.save();
    for (const s of g.shards) {
      const gold = s.worth > 1, r = (gold ? 15 : 8.5) * ease.outBack(clamp(s.age / 0.25, 0.01, 1));
      const y = s.y + Math.sin(time * 4 + s.x) * 1.5, color = gold ? GOLD : '#b4ff6a';
      ctx.globalAlpha = s.lock > 0 ? 0.55 : 1;
      ctx.fillStyle = rgba(color, gold ? 0.5 : 0.35);
      ctx.strokeStyle = color;
      ctx.lineWidth = gold ? 2.6 : 2;
      ctx.beginPath();
      ctx.moveTo(s.x, y - r);
      ctx.lineTo(s.x + r * 0.72, y);
      ctx.lineTo(s.x, y + r);
      ctx.lineTo(s.x - r * 0.72, y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha *= 0.8;
      ctx.beginPath();
      ctx.moveTo(s.x, y - r * 0.6);
      ctx.lineTo(s.x + r * 0.2, y - r * 0.05);
      ctx.lineTo(s.x - r * 0.25, y);
      ctx.fill();
    }
    ctx.restore();
  }

  private lamp(ctx: CanvasRenderingContext2D, g: Party, time: number): void {
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#1b1436';
    ctx.strokeStyle = HAZARD;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, BEAMS.hub, 0, TAU);
    ctx.fill();
    ctx.stroke();
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, BEAMS.hub);
    glow.addColorStop(0, '#fff3d6');
    glow.addColorStop(0.35, HAZARD);
    glow.addColorStop(1, 'rgba(255,138,58,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.6 + 0.1 * Math.sin(time * 4) + (g.arms.length > 0 ? 0.2 : 0);
    ctx.fillStyle = glow;
    ctx.fill();
    ctx.restore();
  }

  // ───────────────────────── over the ships ─────────────────────────

  drawOver(ctx: CanvasRenderingContext2D, world: World, time: number, ps: number, flashes: boolean): void {
    const g = world.party!;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (g.id === 'beams') this.beams(ctx, g, time);
    if (g.id === 'dodge') for (const i of g.comets.keys()) this.comet(ctx, g, i, time);
    for (const s of g.cushions) this.cushion(ctx, s.x, s.y, s.t, s.by);
    if (g.id === 'potato' && g.engine.holder >= 0) this.engine(ctx, world, g, time, ps, flashes);
    if (g.id === 'crown') this.crown(ctx, g, time, ps);
    ctx.restore();
  }

  private beams(ctx: CanvasRenderingContext2D, g: Party, time: number): void {
    for (const arm of g.arms) {
      const c = Math.cos(arm.a), s = Math.sin(arm.a), x0 = c * BEAMS.hub, y0 = s * BEAMS.hub, x1 = c * g.ring, y1 = s * g.ring;
      const line = (w: number, color: string, alpha: number): void => {
        ctx.lineWidth = w;
        ctx.strokeStyle = color;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      };
      if (arm.warm < 1) {
        // Dashed while it only threatens.
        ctx.setLineDash([10, 9]);
        ctx.lineDashOffset = -time * 40;
        line(2.5, HAZARD, 0.35 + 0.55 * arm.warm);
        ctx.setLineDash([]);
        continue;
      }
      // A little of where it has just been: that says which way it turns.
      if (g.phase === 'play') {
        ctx.fillStyle = HAZARD;
        for (let i = 1; i <= 5; i++) {
          ctx.globalAlpha = 0.09 * (1 - i / 6);
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.arc(0, 0, g.ring, arm.a, arm.a - arm.dir * i * 0.045, arm.dir > 0);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.globalCompositeOperation = 'lighter';
      line(26, HAZARD, 0.2);
      ctx.globalCompositeOperation = 'source-over';
      line(BEAMS.half * 2, HAZARD, 0.95);
      line(4.5, '#fff3d6', 1);
      // Chevrons ahead of it, on the side it is coming to.
      ctx.strokeStyle = '#fff3d6';
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.5;
      for (const r of [0.45, 0.72, 0.95]) {
        const x = c * g.ring * r, y = s * g.ring * r, nx = -s * arm.dir, ny = c * arm.dir;
        ctx.beginPath();
        ctx.moveTo(x + nx * 13 - c * 6, y + ny * 13 - s * 6);
        ctx.lineTo(x + nx * 20, y + ny * 20);
        ctx.lineTo(x + nx * 13 + c * 6, y + ny * 13 + s * 6);
        ctx.stroke();
      }
    }
  }

  private comet(ctx: CanvasRenderingContext2D, g: Party, i: number, time: number): void {
    const s = g.comets[i]!, hot = s.heat > 0, color = hot && s.owner >= 0 ? colorOf(s.owner) : '#9fd9ff';
    const trail = this.trails[i] ?? [];
    ctx.globalCompositeOperation = 'lighter';
    if (hot) for (const [j, q] of trail.entries()) {
      ctx.globalAlpha = 0.4 * (j / trail.length) * clamp(s.heat * 2, 0, 1);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(q.x, q.y, TENNIS.r * (0.3 + 0.7 * (j / trail.length)), 0, TAU);
      ctx.fill();
    }
    const glow = ctx.createRadialGradient(s.x, s.y, TENNIS.r * 0.4, s.x, s.y, TENNIS.r * 2.3);
    glow.addColorStop(0, color);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = hot ? 0.6 : 0.25;
    ctx.fillStyle = glow;
    ctx.fillRect(s.x - 42, s.y - 42, 84, 84);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    const a = i * 1.7 + time * (hot ? 12 : 0.6);
    ctx.beginPath();
    for (const [t, r] of LUMP) ctx.lineTo(s.x + Math.cos(a + t) * r * TENNIS.r, s.y + Math.sin(a + t) * r * TENNIS.r);
    ctx.closePath();
    ctx.fillStyle = mix('#2b5f86', color, hot ? 0.45 : 0.1);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = hot ? '#ffffff' : '#d8f1ff';
    ctx.stroke();
    if (hot) return;
    // Nobody's: dash into it.
    ctx.strokeStyle = HERE;
    ctx.lineWidth = 1.8;
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.arc(s.x, s.y, TENNIS.r + 9 + 2 * Math.sin(time * 5), 0, TAU);
    ctx.stroke();
  }

  /** Whoever is out, waiting for the next throw. Their ship is drawn on top. */
  drawRim(ctx: CanvasRenderingContext2D, world: World): Player[] {
    const g = world.party!;
    const out = world.players.filter((p) => !p.alive && !this.falls.some((f) => f.pid === p.pid));
    ctx.save();
    ctx.lineWidth = 2.5;
    for (const p of out) {
      const k = p.dashCharges >= 1 ? 1 : 1 - clamp(p.dashRecharge / CUSHION.wait, 0, 1);
      ctx.strokeStyle = colorOf(p.pid);
      ctx.globalAlpha = k >= 1 ? 0.8 : 0.4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 16, -Math.PI / 2, -Math.PI / 2 + TAU * k);
      ctx.stroke();
      // Loaded, and pointing where it would go.
      if (k >= 1 && g.phase === 'play') this.cushion(ctx, p.x + p.facingX * 19, p.y + p.facingY * 19, 0, p.pid, 0.62);
    }
    ctx.restore();
    return out;
  }

  private cushion(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, pid: number, k = 1): void {
    const color = colorOf(pid), r = CUSHION.r * k;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(t * 9 + 0.4);
    ctx.globalAlpha = 1;
    // Four dents and four plump corners.
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4, b = a + Math.PI / 4, c = a + Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r * 1.25, Math.sin(a) * r * 1.25);
      ctx.quadraticCurveTo(Math.cos(b) * r * 0.72, Math.sin(b) * r * 0.72, Math.cos(c) * r * 1.25, Math.sin(c) * r * 1.25);
    }
    ctx.closePath();
    ctx.fillStyle = mix('#241c4a', color, 0.6);
    ctx.fill();
    ctx.lineWidth = 2.2 * k;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 2.2 * k, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  private engine(ctx: CanvasRenderingContext2D, world: World, g: Party, time: number, ps: number, flashes: boolean): void {
    const e = g.engine, p = world.players[e.holder]!;
    const hot = 1 - clamp(e.left / e.fuse, 0, 1), near = clamp(1 - e.left / 3, 0, 1);
    const heat = mix('#ffe08a', '#ff4a3a', hot);
    // One knock, one swell.
    const beat = clamp(e.knockT / Math.max(0.1, clamp(e.left / 9, 0.1, 0.8)), 0, 1);
    const shake = near * 3.5, jx = Math.sin(time * 71) * shake, jy = Math.cos(time * 83) * shake;
    ctx.save();
    ctx.strokeStyle = heat;
    ctx.lineWidth = 4;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PARTY_SHIP.hull + 11 + beat * 5, 0, TAU);
    ctx.stroke();
    if (near > 0) {
      // How far it reaches when it goes.
      ctx.globalAlpha = 0.25 * near;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, POTATO.blast, 0, TAU);
      ctx.stroke();
    }
    const x = p.x + jx, y = p.y - 36 * ps + jy;
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(x, y, 0, x, y, 52);
    glow.addColorStop(0, heat);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = (flashes ? 0.35 + 0.45 * beat : 0.5) * (0.6 + 0.4 * hot);
    ctx.fillStyle = glow;
    ctx.fillRect(x - 52, y - 52, 104, 104);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.translate(x, y);
    const k = ps * (0.95 + 0.18 * beat + 0.15 * near);
    ctx.scale(k, k);
    ctx.rotate(Math.sin(time * 14) * 0.12 * (0.3 + hot));
    paintEngine(ctx, heat);
    ctx.restore();
  }

  private crown(ctx: CanvasRenderingContext2D, g: Party, time: number, ps: number): void {
    const k = g.crown, worn = k.holder >= 0;
    const x = this.hat.x, y = this.hat.y - (worn ? 30 * ps : 0) + Math.sin(time * 3) * 1.5;
    ctx.save();
    if (!worn) {
      ctx.strokeStyle = HERE;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.arc(x, y, CROWN.r + 12 + 2.5 * Math.sin(time * 5), 0, TAU);
      ctx.stroke();
    }
    // The countdown is written where the crown is about to be.
    if (g.phase === 'ready') {
      ctx.restore();
      return;
    }
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(x, y, 0, x, y, 40);
    glow.addColorStop(0, GOLD);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = glow;
    ctx.fillRect(x - 40, y - 40, 80, 80);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.translate(x, y);
    ctx.scale(ps, ps);
    if (!worn) ctx.rotate(clamp(k.vx / 500, -0.6, 0.6));
    paintCrown(ctx, 15);
    ctx.restore();
  }
}

/** The Overlord's second-best crown, round the origin. */
export function paintCrown(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.fillStyle = '#5a3d10';
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = r * 0.17;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-r, r * 0.6);
  ctx.lineTo(-r * 1.1, -r * 0.5);
  ctx.lineTo(-r * 0.5, 0);
  ctx.lineTo(0, -r * 0.85);
  ctx.lineTo(r * 0.5, 0);
  ctx.lineTo(r * 1.1, -r * 0.5);
  ctx.lineTo(r, r * 0.6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ff2bd6';
  for (const [x, y] of [[-1.1, -0.5], [0, -0.85], [1.1, -0.5]] as const) {
    ctx.beginPath();
    ctx.arc(x * r, y * r, r * 0.17, 0, TAU);
    ctx.fill();
  }
}
