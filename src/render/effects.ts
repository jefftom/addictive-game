import { ease } from '../core/math';
import { FONT_DISPLAY, FONT_MONO } from './palette';

export interface FloatText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

/** World-space floating numbers (damage, score). */
export class FloatTexts {
  items: FloatText[] = [];
  private budget = 0;
  compact = false;

  /** Returns the text, so a newer one can take its place; null when there was no room for it. */
  add(x: number, y: number, text: string, color: string, size: number, life = 0.7, force = false): FloatText | null {
    if (!force) {
      if (this.budget <= 0) return null;
      if (this.compact && this.items.some(t => Math.abs(t.x - x) < 36 && Math.abs(t.y - y) < 24)) return null;
      this.budget--;
    }
    if (this.items.length >= (this.compact ? 24 : 90)) this.items.shift();
    const item = { x: x + (Math.random() - 0.5) * 10, y, vy: -60 - Math.random() * 30, text, color, size, life, maxLife: life };
    this.items.push(item);
    return item;
  }

  update(dt: number): void {
    this.budget = Math.min(this.compact ? 4 : 12, this.budget + dt * (this.compact ? 20 : 60));
    for (const t of this.items) {
      t.life -= dt;
      t.y += t.vy * dt;
      t.vy *= Math.exp(-3 * dt);
    }
    this.items = this.items.filter((t) => t.life > 0);
  }

  draw(ctx: CanvasRenderingContext2D, scale: number, pilot?: { x: number; y: number }): void {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const t of this.items) {
      // Keep the pilot's immediate dodge area free of floating numbers.
      if (pilot && Math.abs(t.x - pilot.x) < 42 && Math.abs(t.y - pilot.y) < 34) continue;
      const k = t.life / t.maxLife;
      const pop = k > 0.8 ? ease.outBack((1 - k) / 0.2) : 1;
      ctx.globalAlpha = Math.min(1, k * 2.5);
      const px = Math.max(9, t.size * scale * pop);
      ctx.font = `700 ${px}px ${FONT_MONO}`;
      ctx.lineWidth = Math.max(2, px * 0.18);
      ctx.strokeStyle = 'rgba(5,4,15,0.85)';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  clear(): void {
    this.items = [];
  }
}

interface Callout {
  text: string;
  sub: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
  slot: number;
  rank: number;
}

/** Most announcements on screen at once; past this the least important one makes room. */
const MAX_CALLOUTS = 3;

/** Seconds before a pick-up or a combo reward is worth a big announcement again. */
const REPEAT = 45;

/** 2 = act on it now, 1 = news about the run, 0 = applause. */
function calloutRank(text: string): number {
  if (/WARNING|BOSS|BELL IS HOME|LIGHT HOLDS|LAST CAPTAIN|DOWN$|BACK IN THE FIGHT|SECOND WIND/.test(text)) return 2;
  return /^(PERFECT|CLOSE SHAVE( ×\d+)?|SHIELD|MAGNET|BOMB|SIGNAL LOST|×\d+)$|ELITE$/.test(text) ? 0 : 1;
}

/** Big screen-space announcements: combo tiers, PERFECT, LEVEL UP, warnings. */
export class Callouts {
  items: Callout[] = [];
  compact = false;
  /** Bottom edge of a crew message docked at the top of the screen (canvas px, 0 = none). */
  floor = 0;
  /** The floor in use: slides, so a call-out never jumps when a message comes or goes. */
  private eased = 0;
  /** When each call-out was last up, on this clock. */
  private clock = 0;
  private shownAt = new Map<string, number>();
  private held: { args: [string, string, number, string, number]; wait: number } | null = null;
  /** Seconds for which the one that is up has the screen to itself. */
  private alone = 0;

  /** News that can wait: shown once nothing else is up, and dropped if that takes too long. */
  addLater(text: string, color: string, size: number, sub: string, life: number): void {
    this.held = { args: [text, color, size, sub, life], wait: 4 };
  }

  /** Whether this one is news: true the first time, and again once it has been away for REPEAT seconds. */
  news(text: string): boolean {
    const last = this.shownAt.get(text);
    this.shownAt.set(text, this.clock);
    return last === undefined || this.clock - last > REPEAT;
  }

  /** Nothing up, and nothing waiting. */
  get quiet(): boolean {
    return this.items.length === 0 && !this.held && this.alone <= 0;
  }

  /** The biggest news there is: everything else goes, and nothing joins it. */
  solo(text: string, color: string, size: number, sub: string, life: number): void {
    this.items = [];
    this.alone = 0;
    this.add(text, color, size, sub, life);
    this.alone = life;
  }

  add(text: string, color: string, size = 1, sub = '', life = 1.1): void {
    if (this.alone > 0) {
      if (calloutRank(text) > 1) this.addLater(text, color, size, sub, life);
      return;
    }
    // Replace an identical callout instead of stacking duplicates.
    const existing = this.items.find((c) => c.text === text);
    if (existing) {
      existing.life = existing.maxLife = life;
      existing.sub = sub;
      return;
    }
    if (this.items.length >= MAX_CALLOUTS) {
      // Items are in arrival order, so the first of the lowest rank is also the oldest.
      const low = this.items.reduce((a, b) => (b.rank < a.rank ? b : a));
      if (low.rank > calloutRank(text)) return;
      this.items.splice(this.items.indexOf(low), 1);
    }
    const used = new Set(this.items.map((c) => c.slot));
    let slot = 0;
    while (used.has(slot)) slot++;
    this.items.push({ text, sub, color, size, life, maxLife: life, slot, rank: calloutRank(text) });
  }

  /** Something bigger is coming: whatever is not a warning makes room. */
  hush(): void {
    for (const c of this.items) if (c.rank < 2) c.life = Math.min(c.life, 0.3);
  }

  update(dt: number): void {
    this.clock += dt;
    this.alone -= dt;
    for (const c of this.items) c.life -= dt;
    this.items = this.items.filter((c) => c.life > 0);
    this.eased = this.items.length === 0 ? this.floor : this.eased + (this.floor - this.eased) * (1 - Math.exp(-10 * dt));
    if (!this.held) return;
    if (this.items.length === 0) this.add(...this.held.args);
    else if ((this.held.wait -= dt) > 0) return;
    this.held = null;
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, ui: number, top = h * 0.3): void {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Boss/survival warnings take priority over score celebrations on a phone.
    const visible = this.compact ? [...this.items].sort((a, b) => b.rank - a.rank).slice(0, 2) : this.items;
    if (this.eased > 0) top = Math.max(top, this.eased + 30 * ui);
    for (const [index, c] of visible.entries()) {
      const age = c.maxLife - c.life;
      const inK = Math.min(1, age / 0.22);
      const outK = Math.min(1, c.life / 0.3);
      const s = ease.outBack(inK) * (1 + (1 - outK) * 0.15);
      const y = top + (this.compact ? index : c.slot) * 56 * ui;
      // Pushed down by a message: the second line would sit on the ship.
      if (this.compact && index > 0 && y > h * 0.43) break;
      const px = 40 * c.size * ui;
      ctx.save();
      ctx.globalAlpha = outK;
      ctx.translate(w / 2, y);
      ctx.scale(s, s);
      ctx.font = `900 ${px}px ${FONT_DISPLAY}`;
      ctx.shadowColor = c.color;
      ctx.shadowBlur = 24 * ui;
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, 0, 0, w * 0.88 / Math.max(1, s));
      ctx.shadowBlur = 0;
      ctx.lineWidth = 1.2 * ui;
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.strokeText(c.text, 0, 0, w * 0.88 / Math.max(1, s));
      if (c.sub) {
        ctx.font = `600 ${15 * ui}px ${FONT_MONO}`;
        ctx.fillStyle = 'rgba(234,242,255,0.85)';
        ctx.fillText(c.sub, 0, px * 0.72, w * 0.9 / Math.max(1, s));
      }
      ctx.restore();
    }
  }

  clear(): void {
    this.alone = 0;
    this.items = [];
    this.shownAt.clear();
    this.held = null;
    this.floor = this.eased = 0;
  }
}

interface Card {
  kicker: string;
  title: string;
  sub: string;
  color: string;
  life: number;
  maxLife: number;
}

/**
 * Sector title card after a galaxy warp, in the callout style: a small
 * kicker ("SECTOR TWO"), the sector name with a neon glow, and its subtitle.
 * Landscape: upper callout area, reserving space above the stack (comms is at the
 * bottom). Portrait: the comms panel docks at the top, so the card sits below
 * the ship instead.
 */
export class SectorCard {
  private card: Card | null = null;

  /** Leave room for the card's three lines and the boss callout's entrance. */
  calloutTop(w: number, h: number, ui: number): number {
    return h * 0.3 + (this.card && w >= h ? 80 * ui : 0);
  }

  /** `subtitle` is the story's "Sector Two: past the First Gate" form; it splits into kicker and line. */
  show(title: string, subtitle: string, color: string, life = 2.8): void {
    const cut = subtitle.indexOf(':');
    const kicker = cut >= 0 ? subtitle.slice(0, cut) : '';
    const sub = cut >= 0 ? subtitle.slice(cut + 1).trim() : subtitle;
    this.card = { kicker: kicker.toUpperCase(), title: title.toUpperCase(), sub, color, life, maxLife: life };
  }

  update(dt: number): void {
    if (!this.card) return;
    this.card.life -= dt;
    if (this.card.life <= 0) this.card = null;
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, ui: number): void {
    const c = this.card;
    if (!c) return;
    const age = c.maxLife - c.life;
    const inK = Math.min(1, age / 0.35);
    const outK = Math.min(1, c.life / 0.6);
    // Never wider than the screen (long names on a phone held upright).
    const px = Math.min(34 * ui, (w * 0.9) / Math.max(8, c.title.length * 0.78));
    const s = ease.outBack(inK);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = Math.min(inK * 1.5, outK);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.translate(w / 2, h * (h > w ? 0.64 : 0.3));
    if (c.kicker) {
      ctx.font = `600 ${12 * ui}px ${FONT_MONO}`;
      ctx.fillStyle = 'rgba(234,242,255,0.75)';
      ctx.fillText(c.kicker.split('').join(' '), 0, -px * 0.95);
    }
    ctx.save();
    ctx.scale(s, s);
    ctx.font = `900 ${px}px ${FONT_DISPLAY}`;
    ctx.shadowColor = c.color;
    ctx.shadowBlur = 24 * ui;
    ctx.fillStyle = c.color;
    ctx.fillText(c.title, 0, 0);
    ctx.shadowBlur = 0;
    ctx.lineWidth = 1.2 * ui;
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.strokeText(c.title, 0, 0);
    ctx.restore();
    if (c.sub) {
      ctx.font = `600 ${14 * ui}px ${FONT_MONO}`;
      ctx.fillStyle = 'rgba(234,242,255,0.85)';
      ctx.fillText(c.sub, 0, px * 0.85);
    }
    ctx.restore();
  }

  clear(): void {
    this.card = null;
  }
}

interface Arc {
  points: number[];
  life: number;
  evolved: boolean;
  seed: number;
}

export class Arcs {
  items: Arc[] = [];

  add(points: number[], evolved: boolean): void {
    this.items.push({ points, life: 0.16, evolved, seed: Math.random() * 1000 });
  }

  update(dt: number): void {
    for (const a of this.items) a.life -= dt;
    this.items = this.items.filter((a) => a.life > 0);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const a of this.items) {
      const k = a.life / 0.16;
      for (let pass = 0; pass < 2; pass++) {
        ctx.globalAlpha = pass === 0 ? 0.35 * k : k;
        ctx.strokeStyle = pass === 0 ? (a.evolved ? '#ffffff' : '#a08cff') : '#f2eeff';
        ctx.lineWidth = pass === 0 ? 7 : 2;
        ctx.beginPath();
        const pts = a.points;
        ctx.moveTo(pts[0]!, pts[1]!);
        for (let i = 2; i < pts.length; i += 2) {
          const x0 = pts[i - 2]!;
          const y0 = pts[i - 1]!;
          const x1 = pts[i]!;
          const y1 = pts[i + 1]!;
          const segs = 4;
          for (let s = 1; s <= segs; s++) {
            const t = s / segs;
            const jitter = s === segs ? 0 : Math.sin(a.seed + i * 3.1 + s * 7.7 + a.life * 90) * 14;
            const nx = -(y1 - y0);
            const ny = x1 - x0;
            const nl = Math.hypot(nx, ny) || 1;
            ctx.lineTo(x0 + (x1 - x0) * t + (nx / nl) * jitter, y0 + (y1 - y0) * t + (ny / nl) * jitter);
          }
        }
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  clear(): void {
    this.items = [];
  }
}

/** Trauma-based screen shake (amount = trauma²). */
export class Shake {
  trauma = 0;
  x = 0;
  y = 0;
  private t = 0;

  add(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  update(dt: number, intensity: number): void {
    this.t += dt;
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    const k = this.trauma * this.trauma * 22 * intensity;
    this.x = k * (Math.sin(this.t * 71.3) * 0.6 + Math.sin(this.t * 37.1 + 1.3) * 0.4);
    this.y = k * (Math.sin(this.t * 63.7 + 2.1) * 0.6 + Math.sin(this.t * 29.3 + 0.4) * 0.4);
  }
}
