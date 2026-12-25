import { TAU, clamp, ease } from '../core/math';
import { FUSIONS, FUSION_COLOR } from '../game/content/fusions';
import { PASSIVES } from '../game/content/passives';
import { WEAPONS } from '../game/content/weapons';
import type { FusionId, WeaponId } from '../game/types';
import { UNVEIL } from '../game/unveil';
import type { World } from '../game/world';
import { FONT_DISPLAY, PAL } from './palette';

/** Seconds the light takes to die down once the new weapon is there. */
const AFTER = 0.8;
/** Where the two parts start their way in, and how far everything around goes dark. */
const FROM = 170;
const SHADE = 620;
const MOTES = 26;

interface Part {
  icon: string;
  color: string;
}

export interface Unveiling {
  pid: number;
  parts: readonly [Part, Part];
  icon: string;
  color: string;
  name: string;
  text: string;
  t: number;
  out: boolean;
}

/** Two parts become something new, in front of everybody. Runs on real time, because the run itself is holding its breath. */
export class UnveilFx {
  private list: Unveiling[] = [];

  clear(): void {
    this.list = [];
  }

  evolve(id: WeaponId, pid: number): void {
    const w = WEAPONS[id];
    this.add({ pid, parts: [w, PASSIVES[w.evolvesWith]], icon: w.icon, color: PAL.gold, name: w.evolvedName, text: `Evolution · ${w.evolvedBlurb}` });
  }

  fuse(id: FusionId, pid: number): void {
    const f = FUSIONS[id], [a, b] = f.needs;
    this.add({ pid, parts: [WEAPONS[a], WEAPONS[b]], icon: WEAPONS[a].icon + WEAPONS[b].icon, color: FUSION_COLOR, name: f.name, text: `Fusion · ${f.text}` });
  }

  private add(u: Omit<Unveiling, 't' | 'out'>): void {
    this.list.push({ ...u, t: 0, out: false });
  }

  /** Real seconds. Calls `out` for each one at the moment its two parts meet. */
  update(dt: number, out: (u: Unveiling) => void): void {
    for (const u of this.list) {
      u.t += dt;
      if (u.out || u.t < UNVEIL.hold) continue;
      u.out = true;
      out(u);
    }
    this.list = this.list.filter((u) => u.t < UNVEIL.hold + AFTER);
  }

  /** Over the swarm: the arena goes dark around the ship it is about. */
  drawShade(ctx: CanvasRenderingContext2D, world: World): void {
    for (const u of this.list) {
      const p = world.players[u.pid];
      if (!p) continue;
      const a = 0.72 * (u.out ? 1 - clamp((u.t - UNVEIL.hold) / 0.25, 0, 1) : ease.outCubic(clamp(u.t / 0.25, 0, 1)));
      if (a <= 0) continue;
      const g = ctx.createRadialGradient(p.x, p.y, 60, p.x, p.y, SHADE);
      g.addColorStop(0, 'rgba(4,4,16,0)');
      g.addColorStop(0.35, `rgba(4,4,16,${a})`);
      g.addColorStop(1, 'rgba(4,4,16,0)');
      ctx.fillStyle = g;
      ctx.fillRect(p.x - SHADE, p.y - SHADE, SHADE * 2, SHADE * 2);
    }
  }

  drawOver(ctx: CanvasRenderingContext2D, world: World, flashes: boolean): void {
    for (const u of this.list) {
      const p = world.players[u.pid];
      if (!p) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.lineCap = 'round';
      if (u.t < UNVEIL.hold) this.gather(ctx, u, u.t / UNVEIL.hold);
      else this.burst(ctx, u, (u.t - UNVEIL.hold) / AFTER, flashes);
      ctx.restore();
    }
  }

  /** The parts wind in around the ship, and light from all round goes with them. */
  private gather(ctx: CanvasRenderingContext2D, u: Unveiling, k: number): void {
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = 2;
    for (let i = 0; i < MOTES; i++) {
      const v = clamp(k * 1.5 - ((i * 0.381966) % 1) * 0.5, 0, 1);
      if (v <= 0 || v >= 1) continue;
      const a = (i / MOTES) * TAU + i * 1.7, r = 30 + (FROM * 1.7) * (1 - v * v), tail = 14 + 60 * v;
      ctx.strokeStyle = i % 3 ? u.color : u.parts[i % 2]!.color;
      ctx.globalAlpha = 0.75 * v;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.lineTo(Math.cos(a) * (r + tail), Math.sin(a) * (r + tail));
      ctx.stroke();
    }
    u.parts.forEach((part, side) => {
      const at = (v: number): [number, number] => {
        const r = FROM * (1 - v * v * v), a = side * Math.PI - 0.6 + v * v * 8;
        return [Math.cos(a) * r, Math.sin(a) * r];
      };
      ctx.strokeStyle = part.color;
      ctx.globalAlpha = 0.8;
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let i = 0; i < 14 && k - i * 0.018 >= 0; i++) ctx.lineTo(...at(k - i * 0.018));
      ctx.stroke();
      const [x, y] = at(k);
      this.glyph(ctx, part.icon, part.color, x, y, 34 + 10 * k, clamp(k * 6, 0, 1));
    });
  }

  /** Rings, rays, and the new thing itself, large. */
  private burst(ctx: CanvasRenderingContext2D, u: Unveiling, k: number, flashes: boolean): void {
    const out = ease.outCubic(k), fade = 1 - k;
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = u.color;
    for (let i = 0; i < 3; i++) {
      ctx.globalAlpha = 0.9 * fade;
      ctx.lineWidth = (8 - i * 2.5) * fade + 0.5;
      ctx.beginPath();
      ctx.arc(0, 0, 24 + UNVEIL.reach * (1 - i * 0.3) * out, 0, TAU);
      ctx.stroke();
    }
    // Rays in the colours of both parts, taking turns.
    ctx.globalAlpha = (flashes ? 0.8 : 0.4) * fade;
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU + k * 0.4, long = i % 2 ? 1 : 0.7;
      ctx.strokeStyle = i % 4 < 2 ? u.color : u.parts[(i >> 1) % 2]!.color;
      ctx.lineWidth = 3 * fade + 0.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (40 + 110 * out), Math.sin(a) * (40 + 110 * out));
      ctx.lineTo(Math.cos(a) * (70 + 230 * out * long), Math.sin(a) * (70 + 230 * out * long));
      ctx.stroke();
    }
    this.glyph(ctx, u.icon, u.color, 0, 0, 60 + 130 * out, 0.9 * fade * fade);
  }

  private glyph(ctx: CanvasRenderingContext2D, icon: string, color: string, x: number, y: number, px: number, alpha: number): void {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `800 ${px}px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = ctx.fillStyle = color;
    ctx.shadowBlur = 18;
    ctx.fillText(icon, x, y);
    ctx.restore();
  }
}
