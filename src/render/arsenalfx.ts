import { TAU, clamp } from '../core/math';
import { fencePairs } from '../game/arsenal';
import { REFIT } from '../game/content/refits';
import { WEAPONS } from '../game/content/weapons';
import { carries } from '../game/refits';
import type { Beam, Enemy, Patch, Projectile, Sentry, Strike } from '../game/types';
import type { World } from '../game/world';
import { PAL } from './palette';
import { seen, type ViewRect } from './view';

const FADE_STEPS = 3;
/** How far above its mark a star starts. */
const STAR_DROP = 420;
/** Where a beam starts, from the middle of the ship. */
const BEAM_GAP = 24;

const ageStep = (f: Patch): number => Math.min(FADE_STEPS - 1, Math.floor(clamp(f.life / f.max, 0, 1) * FADE_STEPS));

/** The patch laid just before this one by the same pilot, unless they jumped away in between. */
function previous(patches: readonly Patch[], i: number): Patch | null {
  const f = patches[i]!;
  for (let j = i - 1; j >= 0; j--) {
    const g = patches[j]!;
    if (g.owner !== f.owner || g.pool) continue;
    return Math.hypot(g.x - f.x, g.y - f.y) < 260 ? g : null;
  }
  return null;
}

/** Buoys, wake, falling stars and discs. Reads the sim, never changes it; the caller sets the world transform. */
export class ArsenalFx {
  /** Under the enemies. Every mark here is a friend's: cool colours and thin lines, never the filled orange of a real hazard. */
  drawGround(ctx: CanvasRenderingContext2D, world: World, time: number, view: ViewRect): void {
    this.chilled(ctx, world.enemies, view);
    if (world.patches.length + world.strikes.length + world.sentries.length === 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    this.wake(ctx, world.patches, view, time);
    this.pools(ctx, world.patches, view, time);
    this.pools(ctx, world.patches, view, time, true);
    for (const s of world.strikes) if (seen(view, s.x, s.y, s.r)) this.mark(ctx, s);
    for (const p of world.players) {
      if (p.build.weapons.some((w) => w.id === 'buoys' && w.evolved)) this.fences(ctx, world.sentries, p.pid, time);
    }
    for (const b of world.sentries) {
      if (!seen(view, b.x, b.y, REFIT.dock.reach)) continue;
      if (carries(world.players[b.owner]!, 'repairdock')) this.dock(ctx, b, time);
      this.buoy(ctx, b, time);
    }
    ctx.restore();
  }

  /** Over the enemies. */
  drawOver(ctx: CanvasRenderingContext2D, world: World, time: number, view: ViewRect, flashes: boolean): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const pr of world.projectiles) if (pr.kind === 'disc' && seen(view, pr.x, pr.y, 60)) this.disc(ctx, pr, flashes ? time * 22 : time * 6);
    for (const s of world.strikes) if (seen(view, s.x, s.y, STAR_DROP)) this.star(ctx, s);
    ctx.restore();
  }

  /**
   * Lances: a thin white-hot core in a coloured glow as wide as the cut, with light running outward. They start a
   * little way off the hull, and a volley shares its glow, so the ship stays visible where nine of them meet.
   */
  drawBeams(ctx: CanvasRenderingContext2D, beams: readonly Beam[], time: number, flashes: boolean): void {
    if (beams.length === 0) return;
    const share = Math.min(1, Math.sqrt(3 / beams.length));
    ctx.lineCap = 'round';
    for (const b of beams) {
      if (b.t < 0) continue;
      // A lamp is always on, so it burns lower than a flash does.
      const lamp = b.lamp === undefined ? 1 : 0.62;
      const k = b.t / b.duration;
      const fade = k > 1 ? Math.max(0, 1 - (b.t - b.duration) / 0.2) : 1;
      const width = b.width * (k < 0.15 ? k / 0.15 : 1);
      const cos = Math.cos(b.angle);
      const sin = Math.sin(b.angle);
      const line = (from: number): void => {
        ctx.beginPath();
        ctx.moveTo(b.x + cos * from, b.y + sin * from);
        ctx.lineTo(b.x + cos * b.length, b.y + sin * b.length);
        ctx.stroke();
      };
      ctx.strokeStyle = WEAPONS.lance.color;
      ctx.globalAlpha = 0.13 * fade * share * lamp;
      ctx.lineWidth = width * 1.8;
      line(BEAM_GAP + width);
      ctx.globalAlpha = 0.34 * fade * share * lamp;
      ctx.lineWidth = width * 0.9;
      line(BEAM_GAP + width * 0.4);
      ctx.strokeStyle = '#fffbe8';
      ctx.globalAlpha = 0.9 * fade * lamp;
      ctx.lineWidth = Math.max(1.5, width * 0.2);
      line(BEAM_GAP);
      if (!flashes) continue;
      ctx.globalAlpha = 0.5 * fade * share * lamp;
      ctx.lineWidth = width * 0.42;
      ctx.setLineDash([b.length * 0.05, b.length * 0.2]);
      ctx.lineDashOffset = -time * b.length * 2.2;
      line(BEAM_GAP);
      ctx.setLineDash([]);
    }
    ctx.lineCap = 'butt';
  }

  /**
   * The trail as one ribbon: patches are joined in the order they were laid. One
   * path per age group, so overlaps never pile up into bright beads.
   */
  private wake(ctx: CanvasRenderingContext2D, patches: readonly Patch[], view: ViewRect, time: number): void {
    if (patches.length === 0) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const evolved of [false, true]) {
      const color = evolved ? '#ffc46a' : WEAPONS.wake.color;
      // A dash strip is wider than the rest, so it gets strokes of its own.
      for (const hot of [false, true]) for (let step = 0; step < FADE_STEPS; step++) {
        const path = new Path2D();
        let width = 0;
        for (let i = 0; i < patches.length; i++) {
          const f = patches[i]!;
          if (f.evolved !== evolved || !!f.hot !== hot || f.pool || !seen(view, f.x, f.y, f.r * 3)) continue;
          if (ageStep(f) !== step) continue;
          width = f.r;
          const prev = previous(patches, i);
          path.moveTo(f.x, f.y);
          if (prev) path.lineTo(prev.x, prev.y);
          else path.lineTo(f.x + 0.1, f.y);
        }
        if (width === 0) continue;
        const k = (step + 1) / FADE_STEPS;
        const lick = 1 + 0.06 * Math.sin(time * 9);
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.14 * k;
        ctx.lineWidth = width * 2;
        ctx.stroke(path);
        ctx.globalAlpha = 0.2 * k;
        ctx.lineWidth = width * 1.15 * lick * (0.5 + 0.5 * k);
        ctx.stroke(path);
        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = 0.28 * k;
        ctx.lineWidth = width * 0.3 * k;
        ctx.stroke(path);
      }
      this.licks(ctx, patches, view, time, evolved, color);
    }
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'miter';
  }

  /** Scorched Space: what a mine leaves behind, green like the mine. Phoenix Wake: where somebody burnt up. An outline that shrinks as it burns out. */
  private pools(ctx: CanvasRenderingContext2D, patches: readonly Patch[], view: ViewRect, time: number, evolved = false): void {
    ctx.fillStyle = ctx.strokeStyle = evolved ? '#ffc46a' : WEAPONS.mines.color;
    ctx.lineWidth = 1.5;
    // One shape for the lot: ground that burns twice is not drawn twice as bright.
    const ground = new Path2D();
    const edge = new Path2D();
    let n = 0;
    for (const f of patches) {
      if (!f.pool || f.evolved !== evolved || !seen(view, f.x, f.y, f.r)) continue;
      n++;
      const left = clamp(f.life / f.max, 0, 1);
      const size = f.r * Math.min(1, left * 4);
      ground.moveTo(f.x + size, f.y);
      ground.arc(f.x, f.y, size, 0, TAU);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + f.x;
        const r = size * (0.94 + 0.06 * Math.sin(time * 8 + i * 2.1));
        edge.moveTo(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r);
        edge.arc(f.x, f.y, r, a, a + 0.6 * left);
      }
    }
    if (n === 0) return;
    ctx.globalAlpha = 0.12;
    ctx.fill(ground);
    ctx.globalAlpha = 0.5 * Math.min(1, Math.sqrt(5 / n));
    ctx.stroke(edge);
  }

  /** Small flames drifting off the ribbon. */
  private licks(ctx: CanvasRenderingContext2D, patches: readonly Patch[], view: ViewRect, time: number, evolved: boolean, color: string): void {
    ctx.fillStyle = evolved ? '#fff1c2' : color;
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    for (const f of patches) {
      if (f.evolved !== evolved || (f.pool && !evolved) || !seen(view, f.x, f.y, f.r)) continue;
      const left = clamp(f.life / f.max, 0, 1);
      for (let j = 0; j < 2; j++) {
        const seed = f.x * 12.9 + f.y * 78.2 + j * 37.7;
        const t = (time * 1.4 + (seed % 1) + 1) % 1;
        const a = seed % TAU;
        const x = f.x + Math.cos(a) * f.r * 0.7;
        const y = f.y + Math.sin(a) * f.r * 0.7 - t * 22;
        const r = 2.6 * left * (1 - t);
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, TAU);
      }
    }
    ctx.fill();
  }

  private mark(ctx: CanvasRenderingContext2D, s: Strike): void {
    const k = clamp(1 - s.t / s.fuse, 0, 1);
    ctx.strokeStyle = s.evolved ? '#ffe9a8' : WEAPONS.starfall.color;
    ctx.lineWidth = 1.2;
    ctx.globalAlpha = 0.15 + 0.4 * k;
    // A closing reticle: it only ever shrinks, a hazard only ever fills.
    const r = s.r * (1.5 - 0.7 * k);
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i / 4) * TAU;
      ctx.moveTo(s.x + Math.cos(a - 0.3) * r, s.y + Math.sin(a - 0.3) * r);
      ctx.arc(s.x, s.y, r, a - 0.3, a + 0.3);
    }
    ctx.stroke();
  }

  private star(ctx: CanvasRenderingContext2D, s: Strike): void {
    const left = clamp(s.t / s.fuse, 0, 1);
    const x = s.x + left * 90;
    const y = s.y - left * STAR_DROP;
    const color = s.evolved ? '#ffe9a8' : WEAPONS.starfall.color;
    const g = ctx.createLinearGradient(x, y, x + 24, y - 112);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(120,110,255,0)');
    ctx.globalAlpha = 0.9 * (1 - left * 0.6);
    ctx.strokeStyle = g;
    ctx.lineWidth = s.evolved ? 5 : 4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 24, y - 112);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    const R = s.evolved ? 11 : 9;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + s.t * 6;
      const r = i % 2 ? R * 0.32 : R;
      if (i === 0) ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      else ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  }

  /** Slowed enemies wear a thin broken ring of frost. */
  private chilled(ctx: CanvasRenderingContext2D, enemies: readonly Enemy[], view: ViewRect): void {
    ctx.beginPath();
    let any = false;
    for (const e of enemies) {
      if (e.dead || e.chillT <= 0 || !seen(view, e.x, e.y, e.r * 2)) continue;
      any = true;
      const r = e.r * 1.4;
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + e.id;
        ctx.moveTo(e.x + Math.cos(a) * r, e.y + Math.sin(a) * r);
        ctx.arc(e.x, e.y, r, a, a + 1.2);
      }
    }
    if (!any) return;
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = '#bfeaff';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /** Repair Dock: how close is close enough. */
  private dock(ctx: CanvasRenderingContext2D, b: Sentry, time: number): void {
    ctx.save();
    ctx.globalAlpha = 0.4 * clamp(b.life, 0, 1);
    ctx.strokeStyle = '#6dff8a';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([10, 8]);
    ctx.lineDashOffset = -time * 14;
    ctx.beginPath();
    ctx.arc(b.x, b.y, REFIT.dock.reach, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  private buoy(ctx: CanvasRenderingContext2D, b: Sentry, time: number): void {
    const color = WEAPONS.buoys.color;
    const left = clamp(b.life / b.max, 0, 1);
    const grow = clamp((b.max - b.life) / 0.2, 0, 1);
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.scale(grow, grow);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    // Battery ring.
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 17, -Math.PI / 2, -Math.PI / 2 + TAU * left);
    ctx.stroke();
    // Three-legged float.
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = time * 0.6 + (i / 3) * TAU;
      ctx.moveTo(Math.cos(a) * 5, Math.sin(a) * 5);
      ctx.lineTo(Math.cos(a) * 12, Math.sin(a) * 12);
    }
    ctx.stroke();
    ctx.globalAlpha = 0.4;
    ctx.beginPath();
    ctx.arc(0, 0, 6.5, 0, TAU);
    ctx.fill();
    // Gun barrel; it kicks back just after a shot.
    ctx.rotate(b.angle);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#eaf2ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(13, 0);
    ctx.stroke();
    ctx.restore();
  }

  private fences(ctx: CanvasRenderingContext2D, sentries: readonly Sentry[], pid: number, time: number): void {
    const pairs = fencePairs(sentries, pid);
    if (pairs.length === 0) return;
    ctx.beginPath();
    for (const [a, b] of pairs) {
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    ctx.strokeStyle = PAL.gold;
    ctx.globalAlpha = 0.16;
    ctx.lineWidth = 16;
    ctx.stroke();
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 46]);
    ctx.lineDashOffset = -time * 160;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
  }

  private disc(ctx: CanvasRenderingContext2D, pr: Projectile, spin: number): void {
    const color = pr.evolved ? PAL.gold : WEAPONS.disc.color;
    const v = Math.hypot(pr.vx, pr.vy);
    // Motion streak.
    if (v > 60) {
      const len = Math.min(70, v * 0.07);
      const g = ctx.createLinearGradient(pr.x, pr.y, pr.x - (pr.vx / v) * len, pr.y - (pr.vy / v) * len);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = g;
      ctx.lineWidth = pr.r * 1.7;
      ctx.beginPath();
      ctx.moveTo(pr.x, pr.y);
      ctx.lineTo(pr.x - (pr.vx / v) * len, pr.y - (pr.vy / v) * len);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(pr.x, pr.y, pr.r, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Curved teeth.
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = spin + (i / 5) * TAU;
      ctx.moveTo(pr.x + Math.cos(a) * pr.r * 0.35, pr.y + Math.sin(a) * pr.r * 0.35);
      ctx.quadraticCurveTo(
        pr.x + Math.cos(a + 0.2) * pr.r, pr.y + Math.sin(a + 0.2) * pr.r,
        pr.x + Math.cos(a + 0.75) * pr.r * 1.3, pr.y + Math.sin(a + 0.75) * pr.r * 1.3,
      );
    }
    ctx.stroke();
  }
}
