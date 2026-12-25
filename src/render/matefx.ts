import { TAU, clamp } from '../core/math';
import { MATES, POD } from '../game/content/mates';
import { MATE_ACT } from '../game/mates';
import type { Mate, MateId, Signal } from '../game/types';
import type { World } from '../game/world';
import { FONT_DISPLAY, PAL } from './palette';
import { seen, type ViewRect } from './view';

/** What a craft needs to know to be painted. Everyone faces +x; anyone with a face stays upright. */
interface Pose {
  angle: number;
  time: number;
  /** 1 right after doing its thing, fading to 0. */
  act: number;
  /** Steady lights and no wobble (icons, reduced flashing). */
  still: boolean;
}

const HULL = '#141233';
const INK = '#0b0920';

/** Everyone but Crumb, Nana Purl and Kevin flies something with a nose. */
const UPRIGHT: ReadonlySet<MateId> = new Set(['crumb', 'nana', 'kevin', 'dot']);

function disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
}

function poly(ctx: CanvasRenderingContext2D, pts: readonly number[]): void {
  ctx.beginPath();
  ctx.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i]!, pts[i + 1]!);
  ctx.closePath();
}

function body(ctx: CanvasRenderingContext2D, color: string, width = 1.8): void {
  ctx.fillStyle = HULL;
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function flame(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, p: Pose, color: string): void {
  const l = p.still ? 9 : 8 + 3 * Math.sin(p.time * 31 + y);
  ctx.fillStyle = color;
  ctx.globalAlpha *= 0.75;
  poly(ctx, [x, y - w, x - l, y, x, y + w]);
  ctx.fill();
  ctx.globalAlpha /= 0.75;
}

/** Two dots and a mouth. */
function face(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, smile: number): void {
  ctx.fillStyle = INK;
  disc(ctx, x - 2.6 * s, y, 1.05 * s);
  ctx.fill();
  disc(ctx, x + 2.6 * s, y, 1.05 * s);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.9 * s;
  ctx.beginPath();
  ctx.arc(x, y + 1.2 * s, 2 * s * smile, 0.25, Math.PI - 0.25);
  ctx.stroke();
}

const PAINT: Record<MateId, (ctx: CanvasRenderingContext2D, color: string, p: Pose) => void> = {
  crumb(ctx, color, p) {
    const lift = p.act * 2.5;
    // Jet, collar, kitten, glass.
    ctx.save();
    ctx.rotate(-Math.PI / 2);
    flame(ctx, -12, 0, 3, p, PAL.xp);
    ctx.restore();
    ctx.fillStyle = color;
    poly(ctx, [-6.5, -1.5 - lift, -5.6, -9 - lift, -1.4, -5 - lift]);
    ctx.fill();
    poly(ctx, [6.5, -1.5 - lift, 5.6, -9 - lift, 1.4, -5 - lift]);
    ctx.fill();
    disc(ctx, 0, 0.5 - lift, 6.6);
    ctx.fill();
    ctx.strokeStyle = '#e8a35c';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (const x of [-2, 0, 2]) {
      ctx.moveTo(x, -5.4 - lift);
      ctx.lineTo(x, -3 - lift);
    }
    ctx.stroke();
    // Blinks now and then.
    const shut = !p.still && p.time % 3.7 > 3.55;
    ctx.fillStyle = INK;
    for (const x of [-2.6, 2.6]) {
      if (shut) ctx.fillRect(x - 1.4, 0.2 - lift, 2.8, 0.9);
      else {
        disc(ctx, x, 0.4 - lift, 1.35);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#ff8fb8';
    poly(ctx, [-1, 2.6 - lift, 1, 2.6 - lift, 0, 3.8 - lift]);
    ctx.fill();
    ctx.fillStyle = HULL;
    ctx.fillRect(-7, 7.5, 14, 4.5);
    ctx.strokeStyle = PAL.xp;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-7, 7.5, 14, 4.5);
    ctx.strokeStyle = '#d9fbff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -1, 11.5, 2.3, 0.84);
    ctx.stroke();
    ctx.globalAlpha *= 0.8;
    ctx.beginPath();
    ctx.arc(0, -1, 8.8, 3.6, 4.5);
    ctx.stroke();
    ctx.globalAlpha /= 0.8;
  },
  pip(ctx, color, p) {
    flame(ctx, -8, 0, 3, p, '#ffffff');
    const kick = p.act * 3;
    poly(ctx, [-8, -10, -1, -3.5, -1, 3.5, -8, 10, -9, 0]);
    body(ctx, color, 1.6);
    // A cannon far too large for the ship.
    ctx.fillStyle = color;
    ctx.fillRect(2 - kick, -2, 13, 4);
    disc(ctx, 0, 0, 5.2);
    body(ctx, color);
    disc(ctx, 0.5, 0, 2.3);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  },
  dot(ctx, color, p) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    const sway = p.still ? 0 : Math.sin(p.time * 3) * 1.5;
    ctx.beginPath();
    for (const s of [-1, 1]) {
      ctx.moveTo(s * 7, 3);
      ctx.lineTo(s * 13, 6 + s * sway);
      ctx.lineTo(s * 11, 11 + s * sway);
    }
    ctx.stroke();
    disc(ctx, 0, 0, 8.8);
    body(ctx, color);
    ctx.fillStyle = color;
    ctx.fillRect(-5, -1.6, 10, 3.2);
    ctx.fillRect(-1.6, -5, 3.2, 10);
    ctx.fillStyle = '#ffffff';
    disc(ctx, 0, -12.5, 1.8 + p.act * 1.6);
    ctx.fill();
    ctx.fillRect(-0.5, -11, 1, 3);
  },
  marge(ctx, color, p) {
    flame(ctx, -11, -4, 3, p, '#ffb27a');
    flame(ctx, -11, 4, 3, p, '#ffb27a');
    poly(ctx, [-11, -8.5, 6, -8.5, 10, -5, 10, 5, 6, 8.5, -11, 8.5]);
    body(ctx, color, 2);
    // Bumper, then the wheelhouse.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(2 + p.act * 4, 0, 12, -0.75, 0.75);
    ctx.stroke();
    ctx.lineCap = 'butt';
    ctx.fillStyle = color;
    ctx.fillRect(-6, -4.5, 8, 9);
    ctx.fillStyle = INK;
    ctx.fillRect(-1, -3, 2, 6);
  },
  nana(ctx, color, p) {
    // A ball of yarn with needles for antennae.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-2, -4);
    ctx.lineTo(-9 - p.act * 2, -14);
    ctx.moveTo(2, -4);
    ctx.lineTo(9 + p.act * 2, -14);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    for (const s of [-1, 1]) {
      disc(ctx, s * (9 + p.act * 2), -14, 1.7);
      ctx.fill();
    }
    disc(ctx, 0, 0, 9.6);
    body(ctx, color, 2);
    ctx.lineWidth = 1.2;
    ctx.save();
    ctx.rotate(p.still ? 0.4 : p.time * 0.7);
    ctx.beginPath();
    for (const o of [-4.5, 0, 4.5]) {
      ctx.moveTo(-8 + Math.abs(o) * 0.4, o);
      ctx.quadraticCurveTo(0, o - 4, 8 - Math.abs(o) * 0.4, o);
    }
    ctx.stroke();
    ctx.restore();
    // Spectacles.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.3;
    disc(ctx, -3.2, 0.5, 2.6);
    ctx.stroke();
    disc(ctx, 3.2, 0.5, 2.6);
    ctx.stroke();
  },
  moss(ctx, color, p) {
    flame(ctx, -10, 0, 3.4, p, '#ffb27a');
    disc(ctx, -3, 0, 8);
    body(ctx, color, 2);
    // Drill.
    poly(ctx, [4, -6.5, 15 + p.act * 3, 0, 4, 6.5]);
    body(ctx, '#ffffff', 1.5);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    const turn = p.still ? 0.3 : (p.time * (2 + p.act * 6)) % 1;
    ctx.beginPath();
    for (let i = 0; i < 2; i++) {
      const x = 5 + ((i / 2 + turn) % 1) * 7;
      const h = 6 * (1 - (x - 4) / 11);
      ctx.moveTo(x, -h);
      ctx.lineTo(x + 1.6, h);
    }
    ctx.stroke();
    // Head lamp.
    disc(ctx, -3, 0, 3);
    ctx.fillStyle = '#fff3c4';
    ctx.fill();
  },
  deejay(ctx, color, p) {
    flame(ctx, -10, 0, 3, p, color);
    poly(ctx, [-10, -9, 9, -9, 13, 0, 9, 9, -10, 9]);
    body(ctx, color, 2);
    const boom = p.still ? 0 : Math.max(0, Math.sin(p.time * 13)) * 1.2 + p.act * 2;
    disc(ctx, 0, 0, 5.6 + boom * 0.6);
    ctx.stroke();
    disc(ctx, 0, 0, 2.6 + boom * 0.5);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    // The mast of the stolen lighthouse.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-8, -9);
    ctx.lineTo(-12, -15);
    ctx.stroke();
    disc(ctx, -12, -15, 1.8);
    ctx.fill();
  },
  kevin(ctx, color, p) {
    const hop = p.still ? 0 : Math.abs(Math.sin(p.time * 4)) * 1.5;
    ctx.translate(0, -hop);
    poly(ctx, [0, -13, 12, 8.5, -12, 8.5]);
    ctx.lineJoin = 'round';
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.lineJoin = 'miter';
    face(ctx, 0, -0.5, 1.25, 1.1 + p.act * 0.4);
    // The bow tie: how you tell him from the other four hundred.
    ctx.fillStyle = '#ff2e88';
    poly(ctx, [0, 7.5, -5, 4.8, -5, 10.2]);
    ctx.fill();
    poly(ctx, [0, 7.5, 5, 4.8, 5, 10.2]);
    ctx.fill();
  },
};

function paint(ctx: CanvasRenderingContext2D, id: MateId, pose: Pose): void {
  ctx.save();
  if (!UPRIGHT.has(id)) ctx.rotate(pose.angle);
  PAINT[id](ctx, MATES[id].color, pose);
  ctx.restore();
}

/** A portrait for the menus; a dark outline for someone still out there. */
export function mateIcon(id: MateId, px: number, found: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = px;
  c.setAttribute('aria-hidden', 'true');
  const ctx = c.getContext('2d')!;
  ctx.translate(px / 2, px / 2 + px * 0.03);
  ctx.scale(px / 40, px / 40);
  paint(ctx, id, { angle: -0.35, time: 0, act: 0, still: true });
  if (!found) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#34305c';
    ctx.fillRect(0, 0, px, px);
  }
  return c;
}

/** The pod's crystal: a hexagonal shell that opens crack by crack. */
const CRACKS: readonly (readonly number[])[] = [
  [-34, -6, -18, -11, -9, -2, 3, -9],
  [30, 16, 16, 9, 11, -4, -1, 4],
  [-8, 34, -4, 19, -14, 9, -3, 1],
  [12, -32, 7, -19, 17, -12, 4, -6],
  [-26, 22, -15, 14, -17, 2, -6, 6],
  [33, -12, 20, -14, 12, -20, 6, -11],
];

/** Wingmates, and the pod one of them may be stuck in. Reads the sim, never changes it; the caller sets the world transform. */
export class MateFx {
  /** Under the enemies: the pod. */
  drawGround(ctx: CanvasRenderingContext2D, world: World, time: number, view: ViewRect, flashes: boolean): void {
    const s = world.signals.active;
    if (s?.id === 'pod' && world.cfg.rescue && seen(view, s.x, s.y, 140)) this.pod(ctx, s, world.cfg.rescue.id, time, flashes);
  }

  /** Over the ships' trails: everyone in formation, and what they are up to. */
  drawOver(ctx: CanvasRenderingContext2D, world: World, time: number, view: ViewRect, flashes: boolean): void {
    for (const m of world.mates) {
      if (m.id === 'kevin') this.pointer(ctx, world, m, time);
      if (!seen(view, m.x, m.y, 40)) continue;
      const act = clamp(m.act / MATE_ACT, 0, 1);
      const p = world.players[m.owner]!;
      ctx.save();
      if (m.id === 'dot' && act > 0) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = act * 0.8;
        ctx.strokeStyle = MATES.dot.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
      if (m.prey) {
        // What the kitten has its eye on.
        ctx.globalAlpha = 0.7;
        ctx.strokeStyle = MATES.crumb.color;
        ctx.lineWidth = 1.5;
        disc(ctx, m.prey.x, m.prey.y, 15 + 3 * Math.sin(time * 9));
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.translate(m.x, m.y);
      // Settles in with a bounce on the way out of the pod.
      const k = clamp((world.time - m.joined) / 0.5, 0, 1);
      const pop = m.joined > 0 ? 1 + Math.sin(k * Math.PI) * 0.7 : 1;
      ctx.scale(pop, pop);
      if (p.downed || !p.alive) ctx.globalAlpha = 0.5;
      paint(ctx, m.id, { angle: m.angle, time, act, still: !flashes });
      ctx.restore();
    }
  }

  /** Kevin's opinion: an arrow over the toughest alien around. */
  private pointer(ctx: CanvasRenderingContext2D, world: World, m: Mate, time: number): void {
    const e = m.targetId < 0 ? undefined : world.enemies.find((x) => x.id === m.targetId && !x.dead);
    if (!e) return;
    const y = e.y - e.r - 16 - 3 * Math.sin(time * 6);
    ctx.save();
    ctx.strokeStyle = MATES.kevin.color;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.6;
    ctx.setLineDash([7, 9]);
    ctx.lineDashOffset = -time * 14;
    disc(ctx, e.x, e.y, e.r + 9);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    ctx.fillStyle = MATES.kevin.color;
    poly(ctx, [e.x - 8, y - 9, e.x + 8, y - 9, e.x, y + 3]);
    ctx.fill();
    ctx.restore();
  }

  private pod(ctx: CanvasRenderingContext2D, s: Signal, id: MateId, time: number, flashes: boolean): void {
    const cool = PAL.xp;
    ctx.save();
    ctx.translate(s.x, s.y);
    // The way in: arrows closing on the crystal, once a second.
    const beat = (time * 1.1) % 1;
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = cool;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.85 * Math.sin(beat * Math.PI);
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4;
      const r = s.r + 42 - beat * 20;
      const c = Math.cos(a), n = Math.sin(a);
      ctx.moveTo(c * (r + 9) - n * 9, n * (r + 9) + c * 9);
      ctx.lineTo(c * r, n * r);
      ctx.lineTo(c * (r + 9) + n * 9, n * (r + 9) - c * 9);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 15px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText('DASH', 0, -s.r - 24);

    // Whoever is in there is having a day.
    ctx.save();
    ctx.scale(1.25, 1.25);
    if (flashes) ctx.translate(Math.sin(time * 17) * 0.8, 0);
    ctx.globalAlpha = 0.9;
    paint(ctx, id, { angle: 0, time, act: 0, still: true });
    ctx.restore();
    const left = 1 - s.progress / s.goal;
    const k = s.r / 34;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.2;
      const r = s.r * (i % 2 ? 1.06 : 0.94);
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = '#6fe9ff';
    ctx.globalAlpha = 0.16 + 0.16 * left;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = cool;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const cracks = Math.round((s.progress / s.goal) * CRACKS.length);
    for (let i = 0; i < cracks; i++) {
      const c = CRACKS[i]!;
      ctx.moveTo(c[0]! * k, c[1]! * k);
      for (let j = 2; j < c.length; j += 2) ctx.lineTo(c[j]! * k, c[j + 1]! * k);
    }
    ctx.stroke();
    // Time left before it drifts off.
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, s.r + 9, -Math.PI / 2, -Math.PI / 2 + TAU * clamp((s.limit - s.t) / Math.max(POD.perCrack, s.limit), 0, 1));
    ctx.stroke();
    ctx.restore();
  }
}
