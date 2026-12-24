import { cos, sin } from '../core/dmath';
import { TAU } from '../core/math';
import type { Enemy, EnemyKind } from './types';
import type { World } from './world';

/** A straight cutting line. Only `live` ones hurt; the rest are warnings (`k` 0..1 = how close to going live). */
export interface Beam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Half width. */
  w: number;
  live: boolean;
  k: number;
}

/** `n` bullets spread evenly over a full circle. */
export function burst(world: World, e: Enemy, n: number, speed: number, offset: number, damage: number): void {
  for (let i = 0; i < n; i++) world.fireBullet(e.x, e.y, offset + (i / n) * TAU, speed, damage, 7);
  world.events.push({ t: 'enemyshoot', x: e.x, y: e.y });
}

/** `n` bullets fanned around `angle`, `gap` radians apart. */
export function fan(world: World, e: Enemy, n: number, speed: number, angle: number, gap: number, damage: number): void {
  for (let i = 0; i < n; i++) world.fireBullet(e.x, e.y, angle + (i - (n - 1) / 2) * gap, speed, damage, 7);
  world.events.push({ t: 'enemyshoot', x: e.x, y: e.y });
}

export function summonRing(world: World, e: Enemy, kind: EnemyKind, n: number, radius: number): void {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    world.spawnEnemy(kind, e.x + cos(a) * radius, e.y + sin(a) * radius);
  }
}

/** Hurts every pilot touching a live beam. Dashing through one is a perfect dash. */
export function sear(world: World, e: Enemy, b: Beam, damage: number): void {
  if (!b.live) return;
  const vx = b.x2 - b.x1;
  const vy = b.y2 - b.y1;
  const len2 = vx * vx + vy * vy || 1;
  for (const p of world.players) {
    if (!world.isUp(p)) continue;
    const k = Math.max(0, Math.min(1, ((p.x - b.x1) * vx + (p.y - b.y1) * vy) / len2));
    const cx = b.x1 + vx * k;
    const cy = b.y1 + vy * k;
    const dx = p.x - cx;
    const dy = p.y - cy;
    const reach = b.w + p.r * (p.dashT > 0 ? 1.2 : 0.6);
    if (dx * dx + dy * dy > reach * reach) continue;
    if (p.dashT > 0) world.perfectDash(p);
    else world.hurtPlayer(damage, cx, cy, p.pid, { kind: 'beam', enemy: e.kind });
  }
}
