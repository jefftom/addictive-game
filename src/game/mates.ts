import { atan2, cos, hypot, sin } from '../core/dmath';
import { damp } from '../core/math';
import { MATE } from './content/mates';
import type { Enemy, Mate, MateId, Pickup } from './types';
import type { PlayerState, World } from './world';

/** How long a mate's little flourish shows after it did something. */
export const MATE_ACT = 0.5;

export function makeMate(world: World, id: MateId, stars: number, x: number, y: number, owner: number): Mate {
  return { id, stars, owner, x, y, angle: 0, wait: MATE[id].every[stars - 1]!, act: 0, targetId: -1, prey: null, joined: world.time };
}

const pick = (values: readonly number[], m: Mate): number => values[m.stars - 1]!;

function acted(m: Mate): void {
  m.wait = pick(MATE[m.id].every, m);
  m.act = MATE_ACT;
}

/** Flies toward (x, y) and faces that way; returns the distance left. */
function flyTo(m: Mate, x: number, y: number, step: number): number {
  const dx = x - m.x;
  const dy = y - m.y;
  const d = hypot(dx, dy);
  if (d > 1.5) m.angle = atan2(dy, dx);
  const s = d > 0 ? Math.min(1, step / d) : 0;
  m.x += dx * s;
  m.y += dy * s;
  return d - d * s;
}

/** A place just behind its pilot, two abreast. */
function tagAlong(world: World, m: Mate, p: PlayerState, slot: number, dt: number): void {
  const side = slot % 2 === 0 ? 1 : -1;
  const bob = sin(world.time * 2.3 + slot * 2) * 6;
  const x = p.x - p.facingX * 40 - p.facingY * side * 26;
  const y = p.y - p.facingY * 40 + p.facingX * side * 26 + bob;
  const k = damp(7, dt);
  const dx = x - m.x;
  const dy = y - m.y;
  m.x += dx * k;
  m.y += dy * k;
  m.angle = hypot(dx, dy) > 14 ? atan2(dy, dx) : atan2(p.facingY, p.facingX);
}

export function updateMates(world: World, dt: number): void {
  const slots = world.players.map(() => 0);
  for (const m of world.mates) {
    const p = world.players[m.owner]!;
    const slot = slots[m.owner]!++;
    if (m.act > 0) m.act -= dt;
    if (m.wait > 0) m.wait -= dt;
    if (m.prey) fetch(world, m, dt);
    else tagAlong(world, m, p, slot, dt);
    if (m.wait <= 0 && world.isUp(p)) act(world, m, p);
  }
}

function act(world: World, m: Mate, p: PlayerState): void {
  switch (m.id) {
    case 'crumb': {
      if (m.prey) return;
      m.prey = findLoot(world, p);
      // Nothing to chase: look again in a moment.
      if (!m.prey) m.wait = 0.4;
      return;
    }
    case 'pip': {
      const e = world.nearestEnemy(m.x, m.y, MATE.pip.range);
      if (!e) return;
      const a = atan2(e.y - m.y, e.x - m.x);
      m.angle = a;
      acted(m);
      world.projectiles.push({
        kind: 'bolt', weapon: 'pulse', x: m.x + cos(a) * 9, y: m.y + sin(a) * 9, vx: cos(a) * 620, vy: sin(a) * 620, r: 4.5,
        // Hulls thicken with the run, so the cadet learns on the job.
        damage: pick(MATE.pip.damage, m) * (1 + world.time / 120), pierce: 0, life: 0.8, speed: 620,
        turn: 0, splash: 0, targetId: -1, hits: [], evolved: false, dead: false, owner: m.owner,
      });
      return;
    }
    case 'dot':
      if (p.hp >= p.stats.maxHp * MATE.dot.below) return;
      acted(m);
      world.heal(pick(MATE.dot.heal, m), m.owner);
      return;
    case 'marge': {
      const { crowd, near, reach, shove } = MATE.marge;
      let close = 0;
      for (const e of world.enemies) if (!e.dead && !e.boss && hypot(e.x - p.x, e.y - p.y) < near + e.r) close++;
      if (close < crowd) return;
      acted(m);
      for (const e of world.enemies) {
        if (e.dead || e.boss) continue;
        const d = hypot(e.x - p.x, e.y - p.y) || 1;
        if (d > reach + e.r) continue;
        e.kx += ((e.x - p.x) / d) * (shove / Math.max(1, e.mass));
        e.ky += ((e.y - p.y) / d) * (shove / Math.max(1, e.mass));
      }
      world.events.push({ t: 'mateact', id: m.id, x: p.x, y: p.y, r: reach });
      return;
    }
    case 'nana':
      for (const b of world.bullets) {
        if (b.dead || hypot(b.x - p.x, b.y - p.y) > MATE.nana.reach) continue;
        b.dead = true;
        acted(m);
        world.events.push({ t: 'mateact', id: m.id, x: b.x, y: b.y, r: 0 });
        return;
      }
      return;
    case 'moss':
      acted(m);
      world.dropPickup('core', m.x, m.y, MATE.moss.cores);
      world.events.push({ t: 'mateact', id: m.id, x: m.x, y: m.y, r: 0 });
      return;
    case 'kevin': {
      acted(m);
      let best: Enemy | null = null;
      for (const e of world.enemies) {
        if (e.dead || e.spawnT > 0 || hypot(e.x - p.x, e.y - p.y) > MATE.kevin.range + e.r) continue;
        if (!best || e.hp > best.hp) best = e;
      }
      m.targetId = best ? best.id : -1;
      return;
    }
    case 'deejay':
      // Waits for the needle to drop: see `savesCombo`.
      return;
  }
}

/** The nearest thing worth going back for, just outside the pilot's own reach. */
function findLoot(world: World, p: PlayerState): Pickup | null {
  let best: Pickup | null = null;
  let bestD = Infinity;
  for (const pk of world.pickups) {
    if (pk.dead || pk.magnetized) continue;
    const d = hypot(pk.x - p.x, pk.y - p.y);
    if (d > MATE.crumb.reach || d < p.stats.magnet) continue;
    // Anything but a shard is worth a detour.
    const rank = pk.kind === 'xp' ? d + 400 : d;
    if (rank < bestD) {
      bestD = rank;
      best = pk;
    }
  }
  return best;
}

/** Pounces, and brings home everything lying next to the prey too. */
function fetch(world: World, m: Mate, dt: number): void {
  const prey = m.prey!;
  if (!prey.dead && !prey.magnetized) {
    if (flyTo(m, prey.x, prey.y, MATE.crumb.speed * dt) > 4) return;
    for (const pk of world.pickups) {
      if (pk.dead || pk.magnetized || hypot(pk.x - m.x, pk.y - m.y) > MATE.crumb.scoop) continue;
      pk.magnetized = true;
      pk.owner = m.owner;
    }
  }
  m.prey = null;
  acted(m);
}

/** DJ Halflight: true if the combo gets another bar. */
export function savesCombo(world: World): boolean {
  const m = world.mates.find((x) => x.id === 'deejay' && x.wait <= 0 && world.isUp(world.players[x.owner]!));
  if (!m) return false;
  acted(m);
  world.events.push({ t: 'mateact', id: m.id, x: m.x, y: m.y, r: 0 });
  return true;
}

/** Kevin: how much harder everyone hits the one he is pointing at. */
export function pointedAt(world: World, e: Enemy): number {
  for (const m of world.mates) if (m.id === 'kevin' && m.targetId === e.id) return 1 + pick(MATE.kevin.bonus, m);
  return 1;
}
