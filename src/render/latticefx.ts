import { TAU, clamp } from '../core/math';
import type { Beam } from '../game/attacks';
import { ENEMIES } from '../game/content/enemies';
import { INHALE, gateBars } from '../game/captains';
import { NEEDLER, POPPER, domeRadius, specialistBeams } from '../game/specialists';
import { READING, laneX, nextLine, reading, verseLines, verseOf } from '../game/facetius';
import type { Enemy, Poem } from '../game/types';
import { LOOM, MAGPIE, METRONOME, gapDistance, gapWidth, loomBeams } from '../game/understudies';
import type { World } from '../game/world';
import { FONT_BODY, FONT_DISPLAY } from './palette';
import { mix, rgba } from './vessels';
import { seen, type ViewRect } from './view';

/** The one cool colour an enemy ever shows: "stand here". */
const SAFE = '#7ff9ff';

interface Shot { x1: number; y1: number; x2: number; y2: number; life: number }

const SHOT_LIFE = 0.22;

/** Telegraphs, beams and domes of the Lattice's specialists and understudies. Reads the sim, never changes it; the caller sets the world transform. */
export class LatticeFx {
  private shots: Shot[] = [];

  reset(): void {
    this.shots = [];
  }

  needle(x1: number, y1: number, x2: number, y2: number): void {
    this.shots.push({ x1, y1, x2, y2, life: SHOT_LIFE });
  }

  update(dt: number): void {
    if (this.shots.length === 0) return;
    for (const s of this.shots) s.life -= dt;
    this.shots = this.shots.filter((s) => s.life > 0);
  }

  /** Under the enemies: domes and every warning. */
  drawGround(ctx: CanvasRenderingContext2D, world: World, time: number, view: ViewRect): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const e of world.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      switch (e.kind) {
        case 'parasol':
          if (seen(view, e.x, e.y, domeRadius(e))) this.dome(ctx, e, time);
          break;
        case 'needler':
        case 'tether':
          for (const b of specialistBeams(world, e)) if (!b.live) this.warning(ctx, b, ENEMIES[e.kind].color, time, e.kind === 'needler' && e.stateT <= NEEDLER.lock);
          break;
        case 'loom':
          for (const b of loomBeams(e)) if (!b.live) this.warning(ctx, b, ENEMIES.loom.color, time, false);
          if (e.state === 1) this.sweepHint(ctx, e, time);
          break;
        case 'warden':
          // Announced bars never move: solid white from the start.
          for (const b of gateBars(e)) if (!b.live) this.warning(ctx, b, ENEMIES.warden.color, time, true);
          break;
        case 'voidheart':
          if (e.state === 1) this.breath(ctx, e);
          break;
        case 'magpie':
          if (e.state === 1) this.flightPath(ctx, e, time);
          break;
        case 'metronome':
          this.nextBar(ctx, e);
          break;
        case 'facetius': {
          const poem = reading(e);
          if (poem) this.stage(ctx, world, e, poem, time);
          break;
        }
        default:
          break;
      }
    }
    ctx.restore();
  }

  /** Over the enemies: whatever cuts right now. */
  drawOver(ctx: CanvasRenderingContext2D, world: World, time: number, flashes: boolean, view: ViewRect): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const e of world.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      if (e.kind === 'tether') for (const b of specialistBeams(world, e)) this.live(ctx, b, ENEMIES.tether.color, time, flashes);
      else if (e.kind === 'loom') for (const b of loomBeams(e)) this.live(ctx, b, ENEMIES.loom.color, time, flashes);
      else if (e.kind === 'warden') for (const b of gateBars(e)) this.live(ctx, b, ENEMIES.warden.color, time, flashes);
      else if (e.kind === 'popper' && e.state === 1) this.fuse(ctx, e, time, flashes);
      else if (reading(e)) this.verse(ctx, e.poem!, time, view, flashes);
    }
    for (const s of this.shots) {
      const k = s.life / SHOT_LIFE;
      for (const [w, c, a] of [[16 * k, ENEMIES.needler.color, 0.35], [4 * k, '#ffffff', 0.9]] as const) {
        ctx.globalAlpha = a * k;
        ctx.strokeStyle = c;
        ctx.lineWidth = w + 0.5;
        line(ctx, s.x1, s.y1, s.x2, s.y2);
      }
    }
    ctx.restore();
  }

  private dome(ctx: CanvasRenderingContext2D, e: Enemy, time: number): void {
    const R = domeRadius(e);
    const color = ENEMIES.parasol.color;
    const g = ctx.createRadialGradient(e.x, e.y, R * 0.55, e.x, e.y, R);
    g.addColorStop(0, rgba(color, 0));
    g.addColorStop(1, rgba(color, 0.17));
    ctx.globalAlpha = 1;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(e.x, e.y, R, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    // Canopy ribs, turning slowly, so it reads as an umbrella and not as a blast.
    ctx.globalAlpha = 0.2;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = time * 0.25 + (i / 8) * TAU;
      ctx.moveTo(e.x + Math.cos(a) * e.r * 1.3, e.y + Math.sin(a) * e.r * 1.3);
      ctx.lineTo(e.x + Math.cos(a) * R, e.y + Math.sin(a) * R);
    }
    ctx.stroke();
  }

  /** A line about to go live: dashed and thin, then solid once it has stopped moving. */
  private warning(ctx: CanvasRenderingContext2D, b: Beam, color: string, time: number, locked: boolean): void {
    const k = clamp(b.k, 0, 1);
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.1 + 0.1 * k;
    ctx.lineWidth = b.w * 2;
    line(ctx, b.x1, b.y1, b.x2, b.y2);
    ctx.strokeStyle = locked ? '#ffffff' : mix(color, '#ffffff', 0.35);
    ctx.globalAlpha = locked ? 0.85 : 0.3 + 0.4 * k;
    ctx.lineWidth = locked ? 2 : 1.4;
    if (!locked) {
      ctx.setLineDash([12, 10]);
      ctx.lineDashOffset = -time * 90;
    }
    line(ctx, b.x1, b.y1, b.x2, b.y2);
    ctx.setLineDash([]);
  }

  private live(ctx: CanvasRenderingContext2D, b: Beam, color: string, time: number, flashes: boolean): void {
    if (!b.live) return;
    const hum = flashes ? 0.85 + 0.15 * Math.sin(time * 40) : 0.92;
    for (const [w, c, a] of [[b.w * 3.2, color, 0.22], [b.w * 1.5, color, 0.6], [b.w * 0.5, '#ffffff', 0.95]] as const) {
      ctx.globalAlpha = a * hum;
      ctx.strokeStyle = c;
      ctx.lineWidth = w;
      line(ctx, b.x1, b.y1, b.x2, b.y2);
    }
  }

  /** Curved arrows at the arm tips: which way the Loom is about to turn. */
  private sweepHint(ctx: CanvasRenderingContext2D, e: Enemy, time: number): void {
    const dir = e.aimX > 0 ? 1 : -1;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    const arms = loomBeams(e);
    for (const [i] of arms.entries()) {
      const a0 = e.angle + (i / arms.length) * TAU;
      for (let n = 1; n <= 3; n++) {
        const a = a0 + dir * n * 0.11;
        const x = e.x + Math.cos(a) * LOOM.reach * 0.62;
        const y = e.y + Math.sin(a) * LOOM.reach * 0.62;
        const t = a + (dir * Math.PI) / 2;
        ctx.globalAlpha = 0.25 + 0.5 * Math.max(0, Math.sin(time * 9 - n * 1.1));
        ctx.beginPath();
        ctx.moveTo(x - Math.cos(t - 0.7) * 13, y - Math.sin(t - 0.7) * 13);
        ctx.lineTo(x, y);
        ctx.lineTo(x - Math.cos(t + 0.7) * 13, y - Math.sin(t + 0.7) * 13);
        ctx.stroke();
      }
    }
  }

  /** Rings falling into the Void Heart: which way the pull goes, and how far it reaches. */
  private breath(ctx: CanvasRenderingContext2D, e: Enemy): void {
    const k = clamp(1 - e.stateT / INHALE.time, 0, 1);
    ctx.strokeStyle = ENEMIES.voidheart.color;
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const f = 1 - ((k * 2.4 + i / 5) % 1);
      ctx.globalAlpha = 0.5 * Math.min(1, (1 - f) * 4) * f;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r + (INHALE.reach - e.r) * f, 0, TAU);
      ctx.stroke();
    }
  }

  /** The lane the Magpie is about to swoop down, dotted with where the eggs will land. */
  private flightPath(ctx: CanvasRenderingContext2D, e: Enemy, time: number): void {
    const k = clamp(1 - e.stateT / MAGPIE.warn, 0, 1);
    const len = MAGPIE.speed * MAGPIE.swoop;
    const step = MAGPIE.speed * MAGPIE.eggEvery;
    ctx.strokeStyle = ENEMIES.magpie.color;
    ctx.lineWidth = 2;
    ctx.setLineDash([16, 12]);
    ctx.lineDashOffset = -time * 200;
    ctx.globalAlpha = 0.3 + 0.4 * k;
    const nx = -e.aimY * MAGPIE.eggRadius;
    const ny = e.aimX * MAGPIE.eggRadius;
    ctx.beginPath();
    for (const s of [-1, 1]) {
      ctx.moveTo(e.x + nx * s, e.y + ny * s);
      ctx.lineTo(e.x + nx * s + e.aimX * len, e.y + ny * s + e.aimY * len);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.18 + 0.3 * k;
    for (let d = step; d < len * Math.min(1, k * 1.5); d += step) {
      ctx.beginPath();
      ctx.arc(e.x + e.aimX * d, e.y + e.aimY * d, 9, 0, TAU);
      ctx.stroke();
    }
  }

  /** Where the next wall of notes leaves its gap: a cool lane to stand in, and lit pegs everywhere else. */
  private nextBar(ctx: CanvasRenderingContext2D, e: Enemy): void {
    if ((e.state + 1) % 4 === 0) return;
    const angry = e.hp < e.maxHp * 0.5;
    const k = clamp(1 - e.fireT / (angry ? METRONOME.tempoMad : METRONOME.tempo), 0, 1);
    const half = gapWidth(e) / 2;
    const r0 = e.r * 1.35;
    const r1 = 400;
    ctx.fillStyle = SAFE;
    ctx.strokeStyle = SAFE;
    ctx.lineWidth = 2;
    for (let g = 0; g < (angry ? 2 : 1); g++) {
      const a = e.aimX + g * Math.PI;
      ctx.beginPath();
      ctx.arc(e.x, e.y, r1, a - half, a + half);
      ctx.arc(e.x, e.y, r0, a + half, a - half, true);
      ctx.closePath();
      ctx.globalAlpha = 0.05 + 0.07 * k;
      ctx.fill();
      ctx.globalAlpha = 0.2 + 0.4 * k;
      ctx.beginPath();
      for (const s of [-1, 1]) {
        ctx.moveTo(e.x + Math.cos(a + half * s) * r0, e.y + Math.sin(a + half * s) * r0);
        ctx.lineTo(e.x + Math.cos(a + half * s) * r1, e.y + Math.sin(a + half * s) * r1);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = ENEMIES.metronome.color;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.25 + 0.6 * k * k;
    ctx.beginPath();
    for (let i = 0; i < METRONOME.bullets; i++) {
      const a = (i / METRONOME.bullets) * TAU + (e.state + 1) * 0.05;
      if (gapDistance(e, a) <= half) continue;
      ctx.moveTo(e.x + Math.cos(a) * r0, e.y + Math.sin(a) * r0);
      ctx.lineTo(e.x + Math.cos(a) * (r0 + 5 + 16 * k * k), e.y + Math.sin(a) * (r0 + 5 + 16 * k * k));
    }
    ctx.stroke();
  }

  /** Facetius's two lanes, the next line's lane lit, and the rhyme scheme under him with the next letter lit. */
  private stage(ctx: CanvasRenderingContext2D, world: World, e: Enemy, p: Poem, time: number): void {
    const { rhyme } = verseOf(p);
    const y = world.teamCenter().y;
    const next = nextLine(p, y);
    const into = clamp(p.t / 0.5, 0, 1);
    const top = p.y - READING.reach;
    const tall = READING.reach + READING.below;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const letter of ['A', 'B']) {
      const lit = next?.letter === letter;
      const x = laneX(p, letter);
      ctx.fillStyle = SAFE;
      ctx.globalAlpha = into * (lit ? 0.1 + 0.03 * Math.sin(time * 6) : 0.022);
      ctx.fillRect(x - p.gap, top, p.gap * 2, tall);
      ctx.strokeStyle = SAFE;
      ctx.lineWidth = lit ? 2.5 : 1.2;
      ctx.globalAlpha = into * (lit ? 0.6 : 0.16);
      line(ctx, x - p.gap, top, x - p.gap, top + tall);
      line(ctx, x + p.gap, top, x + p.gap, top + tall);
      ctx.font = `800 ${lit ? 76 : 60}px ${FONT_DISPLAY}`;
      ctx.globalAlpha = into * (lit ? 0.5 : 0.14);
      ctx.fillText(letter, x, y + 96);
    }
    // The scheme: which letter comes when.
    const at = next?.i ?? rhyme.length;
    const step = 30;
    for (let i = 0; i < rhyme.length; i++) {
      ctx.fillStyle = i === at ? SAFE : '#ffffff';
      ctx.globalAlpha = into * (i === at ? 1 : i < at ? 0.18 : 0.5);
      ctx.font = `800 ${i === at ? 30 : 21}px ${FONT_DISPLAY}`;
      ctx.fillText(rhyme[i]!, e.x + (i - (rhyme.length - 1) / 2) * step, e.y + e.r * 1.75);
    }
  }

  /** The words themselves: a glowing rule from edge to edge with one break, and the line of verse sitting on it. */
  private verse(ctx: CanvasRenderingContext2D, p: Poem, time: number, view: ViewRect, flashes: boolean): void {
    const { color } = ENEMIES.facetius;
    const { lines } = verseOf(p);
    ctx.textBaseline = 'middle';
    for (const l of verseLines(p)) {
      const fade = clamp((l.y - p.y + READING.reach) / 40, 0, 1) * clamp((p.y + READING.below - l.y) / 60, 0, 1);
      const pulse = flashes ? 0.85 + 0.15 * Math.sin(time * 16 + l.i) : 0.9;
      const x0 = l.x - l.gap;
      const x1 = l.x + l.gap;
      const words = lines[l.i]!;
      ctx.font = `800 34px ${FONT_BODY}`;
      const room = [x0 - 12 - ctx.measureText(words[0]).width - 14, x1 + 12 + ctx.measureText(words[1]).width + 14];
      for (const [w, c, a] of [[READING.width * 2, color, 0.3], [5, '#ffd9f7', 0.95]] as const) {
        ctx.strokeStyle = c;
        ctx.lineWidth = w;
        ctx.globalAlpha = a * fade * pulse;
        // Behind the words only the glow runs on, so they stay readable.
        const cut0 = w === 5 ? room[0]! : x0 - 8;
        const cut1 = w === 5 ? room[1]! : x1 + 8;
        line(ctx, Math.min(view.x, cut0), l.y, cut0, l.y);
        line(ctx, cut1, l.y, Math.max(view.x + view.w, cut1), l.y);
      }
      ctx.globalAlpha = fade;
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'right';
      ctx.fillText(words[0], x0 - 12, l.y + 1);
      ctx.textAlign = 'left';
      ctx.fillText(words[1], x1 + 12, l.y + 1);
      // Posts either side of the break.
      ctx.strokeStyle = SAFE;
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.9 * fade;
      line(ctx, x0, l.y - 15, x0, l.y + 15);
      line(ctx, x1, l.y - 15, x1, l.y + 15);
    }
  }

  /** A lit Fuse Pod: a spark racing round it, faster and faster. */
  private fuse(ctx: CanvasRenderingContext2D, e: Enemy, time: number, flashes: boolean): void {
    const k = clamp(1 - e.stateT / POPPER.fuse, 0, 1);
    const a = time * (6 + 14 * k);
    ctx.fillStyle = '#ffe9b0';
    ctx.globalAlpha = flashes ? 0.9 : 0.6;
    ctx.beginPath();
    ctx.arc(e.x + Math.cos(a) * e.r * 1.35, e.y + Math.sin(a) * e.r * 1.35, 2.4 + 2.2 * k, 0, TAU);
    ctx.fill();
  }
}

function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number): void {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

