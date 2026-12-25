import { clamp, formatTime } from '../core/math';
import type { ShipId } from '../game/types';
import type { Moment } from '../meta/moments';
import { mix, vesselIcon, type VesselArt } from '../render/vessels';
import { characterById } from '../story/director';
import type { PostcardLine } from '../story/postcards';
import { BOSS_IDS, STORY } from '../story/script';
import { cover } from './clip';
import { esc } from './dom';

/**
 * A picture of the run as a postcard: the photo, greetings from the sector it
 * was taken in, a line from somebody who was there, a stamp and a postmark.
 */

const LONG = 1500;
const SHORT = 1000;
const EDGE = 32;
const PAPER = '#f6efdd';
const INK = '#231b3d';
const INK_SOFT = 'rgba(35,27,61,0.66)';
/** Every sector's own letters: the light top of the face, its foot, and the side of the block. */
const LETTERS: readonly [top: string, foot: string, side: string][] = [
  ['#d9fffb', '#2fd6c9', '#06404d'],
  ['#ffe2cf', '#ff5470', '#5c0f2e'],
  ['#f6e1ff', '#b06bff', '#3a1470'],
  ['#fff6cf', '#ffb52e', '#6b3206'],
];

/** What the postcard is about. */
export interface PostcardInfo {
  moment: Moment;
  sector: number;
  /** Seconds into the run. */
  time: number;
  pilots: { ship: ShipId; color: string }[];
  lines: readonly PostcardLine[];
  /** What there is to be proud of, on a sticker. */
  proud?: string;
  /** What the crew calls the ship it was sent from. */
  hull?: string;
}

type Ctx = CanvasRenderingContext2D;

/** Breaks `text` into lines no wider than `max`. */
export function wrap(text: string, max: number, width: (s: string) => number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const longer = line ? `${line} ${word}` : word;
    if (line && width(longer) > max) {
      out.push(line);
      line = word;
    } else line = longer;
  }
  return line ? [...out, line] : out;
}

/** How much closer the picture is than the game, and how far down in it the subject stands: the letters are above. */
const CLOSER = 1.18;
const DOWN = 0.62;

/** The part of a `sw` x `sh` picture that fills `dw` x `dh` with `at` in the right place, as far as the edges allow. */
export function framed(sw: number, sh: number, dw: number, dh: number, at: { x: number; y: number }): { x: number; y: number; w: number; h: number } {
  const c = cover(sw, sh, dw, dh);
  const w = c.w / CLOSER, h = c.h / CLOSER;
  return { x: clamp(at.x - w / 2, 0, sw - w), y: clamp(at.y - h * DOWN, 0, sh - h), w, h };
}

/** Copies the picture now on `layers`, bottom one first, around `at` in its pixels. Call it right after they were drawn. */
export function takePicture(layers: readonly HTMLCanvasElement[], at: { x: number; y: number }): HTMLCanvasElement {
  const wide = layers[0]!.width >= layers[0]!.height;
  const c = document.createElement('canvas');
  const f = frameOf(wide);
  c.width = f.w;
  c.height = f.h;
  const ctx = c.getContext('2d', { alpha: false })!;
  ctx.imageSmoothingQuality = 'high';
  for (const l of layers) {
    const s = l.width / layers[0]!.width;
    const k = framed(l.width, l.height, f.w, f.h, { x: at.x * s, y: at.y * s });
    ctx.drawImage(l, k.x, k.y, k.w, k.h, 0, 0, f.w, f.h);
  }
  return c;
}

const frameOf = (wide: boolean): { w: number; h: number } => (wide ? { w: LONG - 2 * EDGE, h: 742 } : { w: SHORT - 2 * EDGE, h: 1130 });

export class Postcard {
  readonly canvas = document.createElement('canvas');
  private readonly ctx: Ctx;
  private readonly wide: boolean;
  private turned = 0;

  constructor(private readonly shot: HTMLCanvasElement, readonly info: PostcardInfo, private readonly art: VesselArt, private readonly day: string) {
    this.wide = shot.width >= shot.height;
    this.canvas.width = this.wide ? LONG : SHORT;
    this.canvas.height = this.wide ? SHORT : LONG;
    this.ctx = this.canvas.getContext('2d', { alpha: false })!;
    this.paint();
  }

  get line(): PostcardLine {
    return this.info.lines[this.turned % this.info.lines.length]!;
  }

  /** Somebody else writes a line. */
  turn(): void {
    this.turned++;
    this.paint();
  }

  /** What is on it, for whoever cannot see it. */
  get text(): string {
    const { moment, sector, proud } = this.info;
    return `Postcard: greetings from ${this.place(sector)}. ${proud ? `${proud}. ` : ''}${moment.title}. ${characterById(this.line.speaker)!.name} writes: ${this.line.text}`;
  }

  /** A smaller print, for the fridge. */
  print(): string {
    const c = document.createElement('canvas');
    c.width = this.canvas.width * 0.5;
    c.height = this.canvas.height * 0.5;
    const ctx = c.getContext('2d', { alpha: false })!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.canvas, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  }

  /** The card as a file's worth of data. At once, and not with `toBlob`: that waits for an idle moment, and a slow phone has none. */
  get data(): string {
    return this.canvas.toDataURL('image/jpeg', 0.92);
  }

  private place(sector: number): string {
    return STORY.sectors[sector]?.name.replace(/^The /, 'the ') ?? 'the Shardstorm';
  }

  private paint(): void {
    const { ctx, shot } = this;
    const { width: w, height: h } = this.canvas;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(shot, EDGE, EDGE);
    // The letters stand on something dark whatever the picture is of.
    ctx.save();
    ctx.beginPath();
    ctx.rect(EDGE, EDGE, shot.width, shot.height);
    ctx.clip();
    const shade = ctx.createRadialGradient(EDGE, EDGE, 0, EDGE, EDGE, w * 0.72);
    shade.addColorStop(0, 'rgba(5,4,15,0.8)');
    shade.addColorStop(1, 'rgba(5,4,15,0)');
    ctx.fillStyle = shade;
    ctx.fillRect(EDGE, EDGE, shot.width, shot.height);
    ctx.restore();
    this.greeting();
    if (this.info.proud) this.sticker(this.info.proud);
    this.message();
    this.stamp();
  }

  private greeting(): void {
    const { ctx, wide } = this;
    const name = this.place(this.info.sector).replace(/^the /, '').toUpperCase();
    const rows = wide ? [name] : name.split(' ');
    const max = wide ? 1010 : 690;
    ctx.save();
    ctx.translate(EDGE + 46, EDGE + 96);
    ctx.rotate(-0.045);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    ctx.font = 'italic 700 46px "Chakra Petch", sans-serif';
    ctx.lineWidth = 9;
    ctx.strokeStyle = 'rgba(5,4,15,0.7)';
    ctx.strokeText('Greetings from the', 4, 0);
    ctx.fillStyle = PAPER;
    ctx.fillText('Greetings from the', 4, 0);
    let px = wide ? 190 : 150;
    ctx.font = `900 ${px}px Tektur, sans-serif`;
    px = Math.floor(Math.min(px, (px * max) / Math.max(...rows.map((r) => ctx.measureText(r).width))));
    ctx.font = `900 ${px}px Tektur, sans-serif`;
    const [top, foot, side] = LETTERS[this.info.sector] ?? LETTERS[0]!;
    const deep = Math.round(px * 0.13);
    rows.forEach((row, i) => {
      const y = 18 + px * 0.84 + i * px * 1.02;
      ctx.lineWidth = px * 0.075;
      for (let d = deep; d > 0; d--) {
        ctx.strokeStyle = ctx.fillStyle = mix(side, '#05040f', 0.55 * (d / deep));
        ctx.strokeText(row, d, y + d);
        ctx.fillText(row, d, y + d);
      }
      ctx.strokeStyle = PAPER;
      ctx.strokeText(row, 0, y);
      const face = ctx.createLinearGradient(0, y - px * 0.74, 0, y);
      face.addColorStop(0, top);
      face.addColorStop(1, foot);
      ctx.fillStyle = face;
      ctx.fillText(row, 0, y);
    });
    ctx.restore();
  }

  private sticker(text: string): void {
    const { ctx, shot } = this;
    ctx.save();
    ctx.font = '800 34px Tektur, sans-serif';
    const w = ctx.measureText(text).width + 52;
    ctx.translate(EDGE + 34 + w / 2, EDGE + shot.height - 62);
    ctx.rotate(-0.055);
    ctx.shadowColor = 'rgba(5,4,15,0.6)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = '#ffc93c';
    ctx.beginPath();
    ctx.roundRect(-w / 2, -33, w, 66, 12);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-w / 2 + 6, -27, w - 12, 54, 8);
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 2);
    ctx.restore();
  }

  /** The strip under the picture: what happened, and who writes. */
  private message(): void {
    const { ctx, wide, shot } = this;
    const { moment } = this.info;
    const who = characterById(this.line.speaker)!;
    const x = EDGE + 10;
    const max = wide ? 1000 : 560;
    let y = EDGE + shot.height + (wide ? 66 : 74);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = INK;
    let px = 46;
    ctx.font = `800 ${px}px Tektur, sans-serif`;
    px = Math.min(px, (px * max) / ctx.measureText(moment.title).width);
    ctx.font = `800 ${px}px Tektur, sans-serif`;
    ctx.fillText(moment.title, x, y);
    y += wide ? 50 : 58;
    ctx.font = 'italic 500 34px "Chakra Petch", sans-serif';
    for (const row of wrap(this.line.text, max, (s) => ctx.measureText(s).width)) {
      ctx.fillText(row, x, y);
      y += 42;
    }
    ctx.font = '700 25px "Chakra Petch", sans-serif';
    ctx.fillStyle = mix(who.color, INK, 0.62);
    const sign = `${who.glyph}  ${who.name}`;
    ctx.fillText(sign, x, y + 4);
    // Only somebody who is aboard writes from there.
    if (!this.info.hull || BOSS_IDS.some((id) => id === who.id) || who.id === STORY.villainId) return;
    const at = x + ctx.measureText(sign).width;
    ctx.font = '500 25px "Chakra Petch", sans-serif';
    ctx.fillStyle = INK_SOFT;
    if (wide) ctx.fillText(`, aboard ${this.info.hull}`, at, y + 4);
    else ctx.fillText(`aboard ${this.info.hull}`, x, y + 38);
  }

  private stamp(): void {
    const { ctx } = this;
    const { width: w, height: h } = this.canvas;
    const sw = 210, sh = 250, x = w - EDGE - sw - 14, y = h - sh - EDGE - 34;
    ctx.save();
    ctx.translate(x + sw / 2, y + sh / 2);
    ctx.rotate(0.05);
    ctx.shadowColor = 'rgba(20,12,40,0.45)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 5;
    ctx.drawImage(this.printStamp(sw, sh), -sw / 2, -sh / 2);
    ctx.restore();

    // The postmark runs over the stamp's edge, as they do.
    ctx.save();
    ctx.translate(x - 40, y + sh * 0.6);
    ctx.rotate(-0.22);
    ctx.globalAlpha = 0.78;
    ctx.strokeStyle = ctx.fillStyle = '#4b3a86';
    ctx.lineWidth = 4;
    for (const r of [74, 54]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.lineWidth = 3.5;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      for (let k = 0; k <= 24; k++) ctx.lineTo(84 + k * 5, i * 17 + Math.sin(k * 0.75) * 5);
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 30px "Kode Mono", monospace';
    ctx.fillText(formatTime(this.info.time), 0, -6);
    ctx.font = '600 13px "Chakra Petch", sans-serif';
    ctx.fillText(this.day, 0, 20, 92);
    ctx.restore();

    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '800 21px Tektur, sans-serif';
    ctx.fillStyle = INK_SOFT;
    ctx.fillText('SHARDSTORM', w - EDGE - 8, h - EDGE + 4);
  }

  /** The ships that were there, on a perforated bit of paper. */
  private printStamp(w: number, h: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    const { pilots, sector } = this.info;
    const [, foot, side] = LETTERS[sector] ?? LETTERS[0]!;
    ctx.fillStyle = '#fffaf0';
    ctx.fillRect(0, 0, w, h);
    const pad = 17, iw = w - 2 * pad, ih = h - 2 * pad;
    const sky = ctx.createLinearGradient(0, pad, 0, pad + ih);
    sky.addColorStop(0, mix(side, '#05040f', 0.45));
    sky.addColorStop(1, mix(foot, side, 0.55));
    ctx.fillStyle = sky;
    ctx.fillRect(pad, pad, iw, ih);
    const n = pilots.length;
    const size = n === 1 ? 170 : n === 2 ? 108 : 92;
    pilots.forEach((p, i) => {
      const cols = n === 1 ? 1 : 2;
      const cx = n === 3 && i === 2 ? w / 2 : w / 2 + ((i % cols) - (cols - 1) / 2) * iw * 0.47;
      const cy = pad + ih * 0.44 + (n <= 2 ? 0 : (Math.floor(i / 2) - 0.5) * 82);
      ctx.drawImage(vesselIcon(this.art, p.ship, p.color, size), cx - size / 2, cy - size / 2);
    });
    ctx.fillStyle = PAPER;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '700 13.5px "Chakra Petch", sans-serif';
    ctx.fillText('ALLIED BEACON FLEET', w / 2, pad + ih - 12);
    // Bites out of all four edges.
    ctx.globalCompositeOperation = 'destination-out';
    const bite = (x: number, y: number): void => {
      ctx.beginPath();
      ctx.arc(x, y, 5.6, 0, Math.PI * 2);
      ctx.fill();
    };
    const across = 12, down = 14;
    for (let i = 0; i <= across; i++) for (const y of [0, h]) bite((w * i) / across, y);
    for (let i = 0; i <= down; i++) for (const x of [0, w]) bite(x, (h * i) / down);
    return c;
  }
}

/** Over the replay while the camera is out. */
export function photoHtml(m: Moment, touch: boolean): string {
  return `<div class="reel-top">
      <span class="eyebrow">Say cheese</span>
      <button class="btn btn-sm" data-act="photo-close">Back to results</button>
    </div>
    <i class="finder" aria-hidden="true"><i></i><i></i><i></i><i></i></i>
    <div class="photo-foot">
      <p><b>${esc(m.title)}</b><span>${touch ? 'Tap' : 'Press Enter'} when you like it, or let the camera choose.</span></p>
      <button class="shutter" data-act="shutter" aria-label="Take the picture"></button>
    </div>`;
}

/** Inside somebody else's page a file may have nowhere to go, but a picture can always be kept by hand. */
export function postcardHtml(more: boolean, touch: boolean, own: boolean): string {
  return `<div class="wrap narrow card-wrap">
      <figure class="card-view"><img alt="" /></figure>
      <div class="card-actions">
        ${own ? '<button class="btn btn-primary" data-act="save">Save postcard</button>' : `<p class="card-hint">${touch ? 'Hold the picture' : 'Right-click the picture'} to keep it.</p>`}
        <button class="btn btn-gold" data-act="pin"></button>
        <button class="btn" data-act="line">Another line</button>
        <button class="btn" data-act="retake">Take it again</button>
        ${more ? '<button class="btn" data-act="next">Another moment</button>' : ''}
        <button class="btn" data-act="back">Back to results</button>
      </div>
    </div>`;
}
