import { formatTime } from '../core/math';
import type { Moment } from '../meta/moments';

/**
 * Turns the highlights into a video file on the player's own device. Nothing is
 * uploaded: the browser records a canvas that the game's picture is copied to,
 * together with the captions.
 */

const FPS = 30;
const LONG = 1280;
const SHORT = 720;
const BITS = 5_000_000;
/** The first one this browser can write. Phones and chat apps all take the first. */
const TYPES = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
const KIND_COLORS: Partial<Record<Moment['kind'], string>> = { captain: '#ffc93c', won: '#ffc93c', fusion: '#ffd9a0', escape: '#ff7d9c', end: '#ff7d9c' };

export function clipType(): string | null {
  if (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement.prototype.captureStream !== 'function') return null;
  return TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? null;
}

/** Where to cut a `sw` x `sh` picture so that it fills `dw` x `dh`. */
export function cover(sw: number, sh: number, dw: number, dh: number): { x: number; y: number; w: number; h: number } {
  const k = Math.min(sw / dw, sh / dh);
  return { x: (sw - dw * k) / 2, y: (sh - dh * k) / 2, w: dw * k, h: dh * k };
}

export class ClipRecorder {
  private readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private readonly recorder: MediaRecorder;
  private readonly chunks: Blob[] = [];
  private readonly onVisibility = (): void => {
    if (document.hidden && this.recorder.state === 'recording') this.recorder.pause();
    else if (!document.hidden && this.recorder.state === 'paused') this.recorder.resume();
  };

  constructor(type: string, landscape: boolean, sound: readonly MediaStreamTrack[]) {
    this.canvas.width = landscape ? LONG : SHORT;
    this.canvas.height = landscape ? SHORT : LONG;
    this.ctx = this.canvas.getContext('2d', { alpha: false })!;
    const stream = this.canvas.captureStream(FPS);
    for (const t of sound) stream.addTrack(t);
    this.recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: BITS });
    this.recorder.ondataavailable = (e) => { if (e.data.size > 0) this.chunks.push(e.data); };
    this.recorder.start(1000);
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  /** Adds the picture now on `layers`, bottom one first, with its caption. `age` is how long the moment has been up. */
  frame(layers: readonly HTMLCanvasElement[], m: Moment, time: number, age: number): void {
    const { ctx } = this;
    const { width: w, height: h } = this.canvas;
    for (const l of layers) {
      const c = cover(l.width, l.height, w, h);
      ctx.drawImage(l, c.x, c.y, c.w, c.h, 0, 0, w, h);
    }
    const shade = ctx.createLinearGradient(0, h, 0, h * 0.62);
    shade.addColorStop(0, 'rgba(5,4,15,0.92)');
    shade.addColorStop(1, 'rgba(5,4,15,0)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, h * 0.62, w, h * 0.38);

    const edge = 40;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.shadowColor = 'rgba(4,3,12,0.95)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = 'rgba(234,242,255,0.8)';
    ctx.font = '800 26px Tektur, sans-serif';
    ctx.fillText('SHARDSTORM', edge, edge + 20);

    const inK = Math.min(1, age / 0.4);
    ctx.globalAlpha = inK;
    const x = edge - (1 - inK) * 30;
    const title = m.title.toUpperCase();
    let px = 64;
    ctx.font = `800 ${px}px Tektur, sans-serif`;
    px = Math.min(px, (px * (w - 2 * edge)) / ctx.measureText(title).width);
    const base = h - 78;
    ctx.fillStyle = '#c9b8ff';
    ctx.font = '600 24px "Kode Mono", monospace';
    ctx.fillText(formatTime(time), edge, base - px - 6);
    ctx.fillStyle = KIND_COLORS[m.kind] ?? '#eaf2ff';
    ctx.font = `800 ${px}px Tektur, sans-serif`;
    ctx.fillText(title, x, base);
    ctx.fillStyle = '#eaf2ff';
    ctx.font = '500 26px "Chakra Petch", sans-serif';
    ctx.fillText(m.sub, x, base + 38, w - 2 * edge);
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
  }

  /** Ends the recording. Null when there is nothing in it. */
  finish(): Promise<Blob | null> {
    document.removeEventListener('visibilitychange', this.onVisibility);
    return new Promise((resolve) => {
      const done = (): void => {
        for (const t of this.recorder.stream.getVideoTracks()) t.stop();
        resolve(this.chunks.length > 0 ? new Blob(this.chunks, { type: this.recorder.mimeType.split(';')[0] }) : null);
      };
      if (this.recorder.state === 'inactive') done();
      else {
        this.recorder.onstop = done;
        this.recorder.stop();
      }
    });
  }
}

/** A picture out of a `data:` address. */
export function pictureOf(data: string): Blob {
  return new Blob([Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), (c) => c.charCodeAt(0))], { type: 'image/jpeg' });
}

const ENDINGS: Record<string, string> = { 'video/mp4': 'mp4', 'image/jpeg': 'jpg', 'text/plain': 'txt' };

/** Hands a video, a picture or a captain over: the share sheet on phones, a download everywhere else. */
export async function saveFile(blob: Blob, name: string): Promise<'shared' | 'saved' | 'cancelled'> {
  const file = new File([blob], `${name}.${ENDINGS[blob.type] ?? 'webm'}`, { type: blob.type });
  if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return 'saved';
}
