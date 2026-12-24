import { clamp, damp } from '../core/math';
import type { World } from '../game/world';

export interface View { k: number; ox: number; oy: number }
export const CAM_INSET = 30;
export const SOLO_LOOK_AHEAD = 0.12;
export const COOP_LOOK_AHEAD = 0.08;
/** How far the view leans from the ship towards its loose engine; also the most it may lean, as a part of the half screen. */
export const ENGINE_LEAN = 0.45;
export const SOLO_DAMPING = 7;
export const COOP_DAMPING = 10;

/** Device-pixel transform; s scales the world target, shake is in CSS pixels. */
export function viewOf(camX: number, camY: number, zoom: number, scale: number, dpr: number,
  tw: number, th: number, s: number, shakeX: number, shakeY: number): View {
  const k = scale * dpr * s / zoom;
  return { k, ox: tw / 2 - camX * k + shakeX * dpr * s, oy: th / 2 - camY * k + shakeY * dpr * s };
}

/** A party game's camera stands still: the ring as large as it goes under what is on top, and clear of the thumbs on a tall phone. In CSS pixels. */
export function partyView(ring: number, cssW: number, cssH: number, scale: number, top: number): { zoom: number; camY: number } {
  const bottom = cssH > cssW * 1.2 ? cssH * 0.2 : 8, tall = Math.max(120, cssH - top - bottom);
  const zoom = Math.max((ring + 14) / (cssW / 2 / scale), (ring + 14) / (tall / 2 / scale));
  return { zoom, camY: ((bottom - top) / 2 / scale) * zoom };
}

/** Follow without allocating player lists or retaining the world's scratch objects. */
export function followCamera(cam: { camX: number; camY: number }, world: World, rdt: number,
  halfW: number, halfH: number, bottomPad: number): void {
  if (!world.coop) {
    const p = world.players[0]!;
    const g = world.engine;
    let tx = p.x + p.vx * SOLO_LOOK_AHEAD;
    let ty = p.y + p.vy * SOLO_LOOK_AHEAD;
    if (g) {
      tx += clamp((g.x - p.x) * ENGINE_LEAN, -halfW * ENGINE_LEAN, halfW * ENGINE_LEAN);
      ty += clamp((g.y - p.y) * ENGINE_LEAN, -halfH * ENGINE_LEAN, halfH * ENGINE_LEAN);
    }
    const cd = damp(SOLO_DAMPING, rdt);
    cam.camX += (tx - cam.camX) * cd;
    cam.camY += (ty - cam.camY) * cd;
    return;
  }
  const c = world.teamCenter(), cx = c.x, cy = c.y;
  const v = world.teamVelocity(), vx = v.x, vy = v.y;
  const cd = damp(COOP_DAMPING, rdt);
  cam.camX += (cx + vx * COOP_LOOK_AHEAD - cam.camX) * cd;
  cam.camY += (cy + vy * COOP_LOOK_AHEAD - cam.camY) * cd;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of world.players) if (p.alive) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  if (minX === Infinity) return;
  const xLo = maxX - (halfW - CAM_INSET), xHi = minX + halfW - CAM_INSET;
  cam.camX = xLo <= xHi ? clamp(cam.camX, xLo, xHi) : (minX + maxX) / 2;
  const yHi = minY + halfH - CAM_INSET;
  let yLo = maxY - (halfH - CAM_INSET - bottomPad);
  if (yLo > yHi) yLo = maxY - (halfH - CAM_INSET);
  cam.camY = yLo <= yHi ? clamp(cam.camY, yLo, yHi) : (minY + maxY) / 2;
}
