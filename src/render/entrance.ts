import { TAU, clamp, ease } from '../core/math';
import { ENTRANCE } from '../game/content/enemies';
import { paintBell } from './bell';
import { FONT_DISPLAY, FONT_MONO, PAL } from './palette';

/** How long the camera takes to go home, and how long the card stays once the run is moving again. */
const HOME = 0.6;
const CARD = 0.45;
/** How far the camera leans over, and how much closer it gets. The ship stays in the picture as well. */
const LEAN = 0.6;
const CLOSER = 0.16;
const SHADE = 0.66;

const smooth = (k: number): number => k * k * (3 - 2 * k);

export interface Arrival {
  /** The captain's enemy id; -1 when the sector was too full for one. */
  id: number;
  x: number;
  y: number;
  r: number;
  color: string;
  name: string;
  title: string;
  /** What there is between the two of you. */
  score: string;
  bell: boolean;
}

/**
 * A capital ship comes down into the arena while the run holds its breath: everything but the ships goes dark, the
 * camera leans over, and its name slams across the screen. Pictures only, on real time; the sim's hold keeps the peace.
 */
export class Entrance {
  private cast: Arrival[] = [];
  private t = 0;
  private landed = false;
  /** How far the camera has gone over to look, in world units. */
  x = 0;
  y = 0;
  /** What the camera's zoom is multiplied by (solo; a squad needs its whole picture). */
  zoom = 1;

  clear(): void {
    this.cast = [];
    this.x = this.y = 0;
    this.zoom = 1;
  }

  /** Captains sent in together share one entrance. */
  add(a: Arrival): void {
    if (this.t > 0 || this.cast.length === 0) {
      this.cast = [];
      this.t = 0;
      this.landed = false;
    }
    this.cast.push(a);
  }

  /** The run is standing still for it. */
  get holding(): boolean {
    return this.cast.length > 0 && this.t < ENTRANCE.hold;
  }

  /** The stage is theirs until the card is on its way out: tips and the crew wait. */
  get showing(): boolean {
    return this.cast.length > 0 && this.t < ENTRANCE.hold + CARD;
  }

  /** The name has been up long enough to be read: whoever wants to get on with it can dash. */
  get readable(): boolean {
    return this.holding && this.t > ENTRANCE.look;
  }

  /** The boss bar fills up as they land. */
  get hull(): number {
    return this.cast.length === 0 ? 1 : ease.outCubic(clamp((this.t - ENTRANCE.land) / 0.5, 0, 1));
  }

  /** How far down a captain is, from 0 to 1; null once the sim's own picture of it will do. */
  down(id: number): number | null {
    return this.cast.some((a) => a.id === id) ? clamp(this.t / ENTRANCE.land, 0, 1) : null;
  }

  /** Real seconds. `held`: the sim is still waiting; if it is not, neither is the picture. Calls `land` once for each captain. */
  update(dt: number, held: boolean, camX: number, camY: number, land: (a: Arrival) => void): void {
    if (this.cast.length === 0) return;
    this.t += dt;
    if (!held && this.t < ENTRANCE.hold) this.t = ENTRANCE.hold;
    if (!this.landed && this.t >= ENTRANCE.land) {
      this.landed = true;
      this.cast.forEach(land);
    }
    const back = this.t - ENTRANCE.hold;
    if (back > HOME) return this.clear();
    const k = back < 0 ? ease.outCubic(clamp(this.t / ENTRANCE.land, 0, 1)) : 1 - smooth(clamp(back / HOME, 0, 1));
    let x = 0, y = 0;
    for (const a of this.cast) {
      x += a.x / this.cast.length;
      y += a.y / this.cast.length;
    }
    this.x = (x - camX) * k * LEAN;
    this.y = (y - camY) * k * LEAN;
    this.zoom = this.cast.length > 1 ? 1 : 1 - CLOSER * k;
  }

  /** Under the captains and over everyone else: the dark, the light they bring, and where they are about to come down. */
  drawUnder(ctx: CanvasRenderingContext2D, view: { x: number; y: number; w: number; h: number }, flashes: boolean): void {
    if (this.cast.length === 0) return;
    const back = this.t - ENTRANCE.hold, dim = back < 0 ? clamp(this.t / 0.2, 0, 1) : 1 - clamp(back / 0.35, 0, 1);
    if (dim <= 0) return;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(4,4,16,${SHADE * dim})`;
    ctx.fillRect(view.x, view.y, view.w, view.h);
    ctx.globalCompositeOperation = 'lighter';
    for (const a of this.cast) {
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.strokeStyle = ctx.fillStyle = a.color;
      if (this.t < ENTRANCE.land) {
        const k = this.t / ENTRANCE.land;
        for (let i = 0; i < 2; i++) {
          ctx.globalAlpha = 0.7 * k;
          ctx.lineWidth = 2 + 3 * k;
          ctx.beginPath();
          ctx.arc(0, 0, a.r * (1.2 + (5 + i * 2.5) * (1 - k)), 0, TAU);
          ctx.stroke();
        }
      } else {
        const g = ctx.createRadialGradient(0, 0, a.r * 0.4, 0, 0, a.r * 7);
        g.addColorStop(0, a.color);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        const n = 14, open = ease.outCubic(clamp((this.t - ENTRANCE.land) / 0.35, 0, 1));
        for (let i = 0; i < n; i++) {
          const at = (i / n) * TAU + this.t * 0.22, wide = (i % 2 ? 0.05 : 0.1) * open;
          ctx.globalAlpha = (flashes ? 0.34 : 0.2) * dim;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, a.r * 7, at - wide, at + wide);
          ctx.fill();
        }
      }
      ctx.restore();
    }
    ctx.restore();
  }

  /** Whether the card has to go below the middle, because the captain itself is above it. */
  private below(k: number, oy: number, h: number): boolean {
    return this.cast.reduce((sum, a) => sum + a.y * k + oy, 0) / this.cast.length < h * 0.5;
  }

  /** On the native-size canvas. `top`: how far down the crew's messages and the status text reach. */
  drawCard(ctx: CanvasRenderingContext2D, w: number, h: number, ui: number, top: number, view: { k: number; oy: number }): void {
    if (!this.showing || this.t < ENTRANCE.land) return;
    const back = this.t - ENTRANCE.hold, slide = ease.outCubic(clamp((this.t - ENTRANCE.land) / 0.18, 0, 1)), out = clamp((back - CARD + 0.3) / 0.3, 0, 1) ** 2;
    const tall = 88 * ui, gap = 8 * ui, n = this.cast.length, all = n * tall + (n - 1) * gap;
    const first = this.below(view.k, view.oy, h) ? Math.min(h * 0.72, h - 170 * ui) - all / 2 : Math.max(h * 0.32 - all / 2, top + gap);
    this.cast.forEach((a, i) => {
      const side = i % 2 ? 1 : -1, y = first + i * (tall + gap), lean = 26 * ui;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, side * w * 1.1 * (1 - slide) - side * w * 1.1 * out, y);
      ctx.beginPath();
      ctx.moveTo(-lean, 0);
      ctx.lineTo(w + lean, 0);
      ctx.lineTo(w, tall);
      ctx.lineTo(-lean * 2, tall);
      ctx.closePath();
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = '#05040f';
      ctx.fill();
      ctx.globalAlpha = 0.34;
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.5, a.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = a.color;
      ctx.fillRect(0, 0, w, 2 * ui);
      ctx.fillRect(0, tall - 2 * ui, w, 2 * ui);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `600 ${11 * ui}px ${FONT_MONO}`;
      ctx.fillStyle = a.bell ? PAL.gold : 'rgba(234,242,255,0.8)';
      ctx.fillText(a.score, w / 2, 17 * ui);
      if (a.bell) {
        const half = ctx.measureText(a.score).width / 2 + 16 * ui;
        for (const s of [-1, 1]) {
          ctx.save();
          ctx.translate(w / 2 + s * half, 12 * ui);
          paintBell(ctx, 7 * ui, 0.3 * Math.sin(this.t * 9));
          ctx.restore();
        }
      }
      // Drifts on slowly, so that the card is never quite at rest.
      const px = Math.min(38 * ui, (w * 0.92) / (a.name.length * 0.82)), drift = -side * (this.t - ENTRANCE.land) * 9 * ui;
      ctx.font = `900 ${px}px ${FONT_DISPLAY}`;
      ctx.shadowColor = a.color;
      ctx.shadowBlur = 22 * ui;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(a.name, w / 2 + drift, 44 * ui);
      ctx.shadowBlur = 0;
      ctx.font = `600 ${13 * ui}px ${FONT_MONO}`;
      ctx.fillStyle = a.color;
      ctx.fillText(a.title, w / 2 - drift, 71 * ui);
      ctx.restore();
    });
  }
}
