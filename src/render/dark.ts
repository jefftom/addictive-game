/** Lights Out: a dark sector, with headlights and explosions cut out of it. Never touches the simulation. */
import { BOSS_KINDS } from '../game/content/enemies';
import type { World } from '../game/world';

interface View { x: number; y: number; w: number; h: number }
interface Glow { x: number; y: number; r: number; life: number; max: number }

/** World units to one texel of the darkness: everything about it is soft, so it can be coarse. */
const TEXEL = 8;
/** How much of what lies in the dark is still there for a sharp eye. */
const DEPTH = 0.93;
const LAMP = 175;
const BEAM = { length: 560, half: 0.42 };
const BLINK = { every: 3.7, length: 0.13 };

/** Half a disc of light, or a cone of it pointing right, to be stamped at any size. */
function stamp(cone: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, '#fff');
  grad.addColorStop(cone ? 0.35 : 0.5, cone ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.9)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  if (!cone) g.fillRect(0, 0, 128, 128);
  else {
    // Thin wedges laid over each other give the beam a soft edge.
    g.globalAlpha = 0.34;
    for (let i = 1; i <= 7; i++) {
      const a = (BEAM.half * i) / 7;
      g.beginPath();
      g.moveTo(64, 64);
      g.arc(64, 64, 64, -a, a);
      g.fill();
    }
  }
  return c;
}

export class DarkFx {
  private canvas: HTMLCanvasElement | null = null;
  private lamp!: HTMLCanvasElement;
  private cone!: HTMLCanvasElement;
  /** Where each pilot's headlights point: they swing round, they do not jump. */
  private aim: number[] = [];

  clear(): void {
    this.aim = [];
  }

  /** Over the armada and under every shot and warning. `glow`: blasts that light the place up (none with reduced flashing). */
  draw(ctx: CanvasRenderingContext2D, world: World, time: number, dt: number, v: View, glow: readonly Glow[]): void {
    this.canvas ??= document.createElement('canvas');
    this.lamp ??= stamp(false);
    this.cone ??= stamp(true);
    const c = this.canvas;
    const w = Math.ceil(v.w / TEXEL);
    const h = Math.ceil(v.h / TEXEL);
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    const g = c.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = DEPTH;
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#04030f';
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'destination-out';
    g.setTransform(1 / TEXEL, 0, 0, 1 / TEXEL, -v.x / TEXEL, -v.y / TEXEL);
    const light = (x: number, y: number, r: number, a = 1): void => {
      if (x + r < v.x || x - r > v.x + v.w || y + r < v.y || y - r > v.y + v.h) return;
      g.globalAlpha = a;
      g.drawImage(this.lamp, x - r, y - r, r * 2, r * 2);
    };
    if (world.engine) light(world.engine.x, world.engine.y, LAMP);
    for (const p of world.players) {
      if (!p.alive && !world.coop) continue;
      light(p.x, p.y, world.isUp(p) ? LAMP : LAMP * 0.6);
      const want = Math.atan2(p.facingY, p.facingX);
      const was = this.aim[p.pid] ?? want;
      const turn = Math.atan2(Math.sin(want - was), Math.cos(want - was));
      const a = (this.aim[p.pid] = was + turn * (1 - Math.exp(-9 * dt)));
      if (!world.isUp(p)) continue;
      g.save();
      g.globalAlpha = 1;
      g.translate(p.x, p.y);
      g.rotate(a);
      g.drawImage(this.cone, -BEAM.length, -BEAM.length, BEAM.length * 2, BEAM.length * 2);
      g.restore();
    }
    // What matters carries a light of its own.
    for (const e of world.enemies) if (!e.dead && (e.elite || BOSS_KINDS.has(e.kind))) light(e.x, e.y, e.r * 2.6 + 40, 0.9);
    for (const pk of world.pickups) light(pk.x, pk.y, 60, 0.8);
    for (const co of world.comets.list) light(co.x, co.y, 110, 0.9);
    for (const b of glow) light(b.x, b.y, b.r * 1.5 + 40, (b.life / b.max) * 0.9);

    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(c, v.x, v.y, w * TEXEL, h * TEXEL);
    // Dust in the headlights.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of world.players) {
      if (!world.isUp(p)) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(this.aim[p.pid]!);
      ctx.globalAlpha = 0.11;
      ctx.drawImage(this.cone, -BEAM.length, -BEAM.length, BEAM.length * 2, BEAM.length * 2);
      ctx.restore();
    }
    ctx.restore();
    this.eyes(ctx, world, time, v);
  }

  /** Every alien in the dark, looking at whoever is nearest. */
  private eyes(ctx: CanvasRenderingContext2D, world: World, time: number, v: View): void {
    ctx.fillStyle = '#ff9db0';
    ctx.beginPath();
    for (const e of world.enemies) {
      if (e.dead || e.x < v.x || e.x > v.x + v.w || e.y < v.y || e.y > v.y + v.h) continue;
      const p = world.nearestUpPlayer(e.x, e.y) ?? world.players[0]!;
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      const shut = (time + ((e.id * 0.618) % 1) * BLINK.every) % BLINK.every < BLINK.length;
      const size = Math.min(5, 1.8 + e.r * 0.07);
      const gap = Math.max(size * 1.35, e.r * 0.34);
      const cx = e.x + (dx / d) * e.r * 0.32;
      const cy = e.y + (dy / d) * e.r * 0.32;
      for (const side of [-1, 1]) {
        const x = cx + side * gap;
        ctx.moveTo(x + size, cy);
        ctx.ellipse(x, cy, size, shut ? size * 0.16 : size * 0.8, 0, 0, Math.PI * 2);
      }
    }
    ctx.fill();
  }
}
