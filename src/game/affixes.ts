import { cos, hypot, sin } from '../core/dmath';
import { TAU } from '../core/math';
import type { Rng } from '../core/rng';
import { AFFIXES, AFFIX_IDS, COMMANDER, DOUBLE_AFFIX_AT, HOARDER, VOLATILE, WARD_SHARE } from './content/affixes';
import type { AffixId, Enemy } from './types';
import type { World } from './world';

/**
 * Rolls the affixes of the run's `index`-th elite. Always draws the same number
 * of values, so the seeded sequence never depends on when an elite spawns.
 * `extra` (Storm Level 7) adds one more twist to each.
 */
export function rollAffixes(rng: Rng, index: number, time: number, hard: boolean, extra = false): AffixId[] {
  const a = Math.floor(rng.next() * AFFIX_IDS.length);
  const b = (a + 1 + Math.floor(rng.next() * (AFFIX_IDS.length - 1))) % AFFIX_IDS.length;
  if (index === 0 && !hard) return [];
  const n = (time >= DOUBLE_AFFIX_AT ? 2 : 1) + (extra ? 1 : 0);
  const out = [AFFIX_IDS[a]!, AFFIX_IDS[b]!].slice(0, n);
  if (n > 2) out.push(AFFIX_IDS.find((id) => !out.includes(id))!);
  return out;
}

/** Applies affixes to a freshly spawned elite. */
export function applyAffixes(world: World, e: Enemy, ids: readonly AffixId[]): void {
  e.affixes = ids;
  for (const id of ids) {
    const def = AFFIXES[id];
    e.hp *= def.hp;
    e.speed *= def.speed;
  }
  e.maxHp = e.hp;
  e.score = Math.round(e.score * (1 + 0.5 * ids.length));
  if (ids.includes('warded')) e.ward = e.wardMax = e.maxHp * WARD_SHARE;
  if (ids.includes('commander')) {
    const kind = world.time >= 30 ? 'swarmling' : 'drifter';
    for (let i = 0; i < COMMANDER.escort; i++) {
      const a = (i / COMMANDER.escort) * TAU;
      world.spawnEnemy(kind, e.x + cos(a) * (e.r + 34), e.y + sin(a) * (e.r + 34));
    }
  }
}

/** Soaks damage with an elite's ward. Returns what gets through to the hull. */
export function soakWard(world: World, e: Enemy, dmg: number, viaDash: boolean): number {
  if (e.ward <= 0) return dmg;
  const left = e.ward - dmg;
  if (left > 0 && !viaDash) {
    e.ward = left;
    return 0;
  }
  e.ward = 0;
  world.events.push({ t: 'wardbreak', x: e.x, y: e.y, r: e.r, dash: viaDash });
  return viaDash ? dmg : -left;
}

/** Hoarders vacuum nearby shards. Runs once per tick, before pickups move. */
export function updateHoarders(world: World, dt: number): void {
  for (const e of world.enemies) {
    if (e.dead || !e.affixes.includes('hoarder')) continue;
    for (const pk of world.pickups) {
      if (pk.dead || pk.kind !== 'xp' || pk.magnetized) continue;
      const dx = e.x - pk.x;
      const dy = e.y - pk.y;
      const d = hypot(dx, dy);
      if (d > HOARDER.radius) continue;
      if (d < e.r + 6) {
        e.hoard += pk.value;
        pk.dead = true;
        continue;
      }
      pk.x += (dx / d) * HOARDER.pull * dt;
      pk.y += (dy / d) * HOARDER.pull * dt;
    }
  }
}

/** Everything an affixed elite does on the way out. */
export function affixDeath(world: World, e: Enemy, owner: number): void {
  if (e.affixes.includes('volatile')) {
    world.addHazard({
      kind: 'volatile', x: e.x, y: e.y, r: VOLATILE.radius, fuse: VOLATILE.fuse,
      hurt: VOLATILE.hurt, damage: e.maxHp * VOLATILE.share, owner,
    });
  }
  if (e.hoard > 0) {
    // Paid back as a handful of big gems, not a hundred small ones.
    const total = e.hoard * HOARDER.interest;
    for (let i = 0; i < 8; i++) world.dropXp(e.x, e.y, total / 8);
  }
  if (e.affixes.includes('commander')) {
    let broken = 0;
    for (const o of world.enemies) {
      if (o.dead || o === e || o.boss || o.elite) continue;
      const dx = o.x - e.x;
      const dy = o.y - e.y;
      const d = hypot(dx, dy) || 1;
      if (d > COMMANDER.radius) continue;
      o.spawnT = Math.max(o.spawnT, 0.3);
      world.damageEnemy(o, o.maxHp * COMMANDER.rout, false, dx / d, dy / d, 260, false, owner);
      broken++;
    }
    world.events.push({ t: 'rout', x: e.x, y: e.y, r: COMMANDER.radius, n: broken });
  }
}
