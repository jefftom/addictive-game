import { atan2, cos, hypot, sin } from '../core/dmath';
import { TAU } from '../core/math';
import { FUSION, FUSIONS, FUSION_IDS } from './content/fusions';
import { MAX_REFITS } from './content/refits';
import { MAX_WEAPON_LEVEL, weaponStats, type WeaponStats } from './content/weapons';
import type { Enemy, FusionId, Patch, Projectile, Ring, WeaponId, WeaponInstance } from './types';
import type { Build, PlayerState, World } from './world';

/** Longer than this between two patches and the pilot jumped: the trail is torn there. */
const TORN = 260;

export const fused = (build: Build, id: FusionId): boolean => build.fusions.some((f) => f.id === id);

/** Nothing left to fit: top level and both refits. */
export const finished = (w: WeaponInstance): boolean => w.level >= MAX_WEAPON_LEVEL && w.refits.length >= MAX_REFITS;

/** The fusion this weapon is part of. */
export const fusionOf = (build: Build, id: WeaponId): FusionId | null => build.fusions.find((f) => FUSIONS[f.id].needs.includes(id))?.id ?? null;

/** Pairs that can be wired together right now. */
export function availableFusions(build: Build): FusionId[] {
  if (build.weapons.length < 2) return [];
  return FUSION_IDS.filter((id) => FUSIONS[id].needs.every((n) => !fusionOf(build, n) && build.weapons.some((w) => w.id === n && finished(w))));
}

/** The pair on board that needs the fewest upgrades to be fused, and how many. A pair that is ready needs none. */
export function nearestFusion(build: Build): { id: FusionId; steps: number } | null {
  let best: { id: FusionId; steps: number } | null = null;
  for (const id of FUSION_IDS) {
    const pair = FUSIONS[id].needs.map((n) => (fusionOf(build, n) ? undefined : build.weapons.find((w) => w.id === n)));
    if (!pair[0] || !pair[1]) continue;
    const steps = pair.reduce((n, w) => n + MAX_WEAPON_LEVEL - w!.level + MAX_REFITS - w!.refits.length, 0);
    if (!best || steps < best.steps) best = { id, steps };
  }
  return best;
}

/** Weapon mounts in use: a fused pair shares one. */
export const mountsUsed = (build: Build): number => build.weapons.length - build.fusions.length;

/** Wires the pair together and parks the second weapon next to the first. */
export function fuse(build: Build, id: FusionId): boolean {
  if (!availableFusions(build).includes(id)) return false;
  const [a, b] = FUSIONS[id].needs;
  const second = build.weapons.splice(build.weapons.findIndex((w) => w.id === b), 1)[0]!;
  build.weapons.splice(build.weapons.findIndex((w) => w.id === a) + 1, 0, second);
  build.fusions.push({ id, timer: 0.6, phase: 0 });
  return true;
}

function statsOf(p: PlayerState, id: WeaponId): WeaponStats {
  const w = p.build.weapons.find((x) => x.id === id)!;
  return weaponStats(id, w.level, w.evolved);
}

const isEvolved = (p: PlayerState, id: WeaponId): boolean => p.build.weapons.some((w) => w.id === id && w.evolved);

/** Fusions that run on a clock of their own. The others hang on something one of the two weapons does. */
export function updateFusions(world: World, p: PlayerState, dt: number, cdMult: number): void {
  for (const f of p.build.fusions) {
    if (f.id === 'carousel') {
      f.timer -= dt;
      if (f.timer <= 0) f.timer = spin(world, p) ? FUSION.carousel.every * cdMult : 0.1;
    } else if (f.id === 'lighthouse') shine(world, p, dt, cdMult);
  }
}

/** Merry-Go-Round: a disc leaves from every blade, straight out. */
function spin(world: World, p: PlayerState): boolean {
  if (!world.nearestEnemy(p.x, p.y, 420)) return false;
  const { damage, speed, out } = FUSION.carousel;
  const s = p.stats;
  const st = statsOf(p, 'orbit');
  const v = speed * s.projSpeed;
  const leg = out * s.duration;
  const evolved = isEvolved(p, 'disc');
  const r = statsOf(p, 'disc').area * Math.sqrt(s.area);
  let n = 0;
  for (const b of world.blades) {
    if (b.pid !== p.pid || b.near) continue;
    const d = hypot(b.x - p.x, b.y - p.y) || 1;
    n++;
    world.projectiles.push({
      kind: 'disc', weapon: 'disc', x: b.x, y: b.y, vx: ((b.x - p.x) / d) * v, vy: ((b.y - p.y) / d) * v, r, damage: st.damage * damage, pierce: 9999, life: 6, speed: v,
      turn: leg, splash: leg, targetId: -1, hits: [], evolved, dead: false, owner: p.pid, back: false,
    });
  }
  if (n > 0) world.events.push({ t: 'fusionfx', id: 'carousel', x: p.x, y: p.y, pid: p.pid });
  return n > 0;
}

/** Lighthouse: one lance that stays lit for as long as someone keeps it so. */
function shine(world: World, p: PlayerState, dt: number, cdMult: number): void {
  const { every, damage, turn, length, width } = FUSION.lighthouse;
  const s = p.stats;
  const st = statsOf(p, 'lance');
  const want = atan2(p.facingY, p.facingX);
  let b = world.beams.find((x) => x.lamp && x.owner === p.pid);
  if (!b) {
    b = { id: world.newFxId(), x: p.x, y: p.y, angle: want, length: 0, width: 0, t: 0, duration: 0.4, damage: 0, evolved: false, hit: new Set(), owner: p.pid, lamp: every };
    world.beams.push(b);
  }
  let diff = want - b.angle;
  while (diff > Math.PI) diff -= TAU;
  while (diff < -Math.PI) diff += TAU;
  b.angle += Math.max(-turn * dt, Math.min(turn * dt, diff));
  b.x = p.x;
  b.y = p.y;
  b.length = st.area * s.area * length;
  b.width = st.extra * Math.sqrt(s.area) * width;
  b.damage = st.damage * damage;
  b.t = Math.min(b.t, b.duration / 2);
  b.lamp! -= dt;
  if (b.lamp! > 0) return;
  b.lamp = every * cdMult;
  b.hit.clear();
}

/** Lightning from a point: to the nearest enemy, and on from there. `lead` is where it came from, if that should show. */
function leap(world: World, p: PlayerState, x: number, y: number, reach: number, jumps: number, damage: number, used: Set<number>, lead: readonly number[] = []): boolean {
  let target: Enemy | null = world.nearestEnemy(x, y, reach, used);
  if (!target) return false;
  const points = [...lead, x, y];
  const range = statsOf(p, 'arc').extra * Math.sqrt(p.stats.area);
  let fx = x, fy = y;
  for (let j = 0; j <= jumps && target; j++) {
    used.add(target.id);
    points.push(target.x, target.y);
    const dx = target.x - fx, dy = target.y - fy;
    const d = hypot(dx, dy) || 1;
    const [dmg, crit] = world.rollDamage(damage, p.pid);
    fx = target.x;
    fy = target.y;
    world.damageEnemy(target, dmg, crit, dx / d, dy / d, 40, false, p.pid);
    target = world.nearestEnemy(fx, fy, range, used);
  }
  world.events.push({ t: 'arc', points, evolved: isEvolved(p, 'arc') });
  return true;
}

/** Power Grid: called after every volley of lightning. */
export function passItOn(world: World, p: PlayerState): void {
  const { reach, jumps, damage } = FUSION.powergrid;
  const used = new Set<number>();
  const dmg = statsOf(p, 'arc').damage * damage;
  for (const b of world.sentries) {
    if (b.owner === p.pid && b.life > 0) leap(world, p, b.x, b.y, reach, jumps, dmg, used, [p.x, p.y]);
  }
}

/** Thunderhead and Grand Finale: what a nova does with its last breath. */
export function breakWave(world: World, ring: Ring): void {
  const p = world.players[ring.owner]!;
  if (ring.ends === 'thunderhead') {
    const { bolts, reach, jumps, damage } = FUSION.thunderhead;
    const used = new Set<number>();
    const n = bolts + p.stats.amount;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + ring.id;
      leap(world, p, ring.x + cos(a) * ring.maxRadius, ring.y + sin(a) * ring.maxRadius, reach, jumps, statsOf(p, 'arc').damage * damage, used);
    }
  } else if (ring.ends === 'finale') {
    const { stars, damage, fall } = FUSION.finale;
    const st = statsOf(p, 'starfall');
    const n = stars + p.stats.amount * 2;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + ring.id;
      const t = fall + i * 0.03;
      world.strikes.push({
        x: ring.x + cos(a) * ring.maxRadius, y: ring.y + sin(a) * ring.maxRadius, r: st.area * p.stats.area, t, fuse: t, damage: st.damage * damage,
        evolved: isEvolved(p, 'starfall'), owner: p.pid,
      });
    }
  }
}

/** The Shoal: a bolt turns towards someone it has not bitten yet. With nobody else about it comes round again. */
export function swim(world: World, pr: Projectile, dt: number): void {
  const { turn, reach } = FUSION.shoal;
  pr.bite! -= dt;
  let target = pr.targetId >= 0 && !pr.hits.includes(pr.targetId) ? world.enemies.find((e) => e.id === pr.targetId && !e.dead) ?? null : null;
  if (!target) {
    // A look around costs a walk through the whole swarm, so a bolt takes one ten times a second.
    pr.look = (pr.look ?? 0) - dt;
    if (pr.look > 0) return;
    pr.look = 0.1;
    target = world.nearestEnemy(pr.x, pr.y, reach, new Set(pr.hits));
    if (!target && pr.bite! <= 0) pr.hits.length = 0;
    pr.targetId = target ? target.id : -1;
    if (!target) return;
  }
  const cur = atan2(pr.vy, pr.vx);
  let diff = atan2(target.y - pr.y, target.x - pr.x) - cur;
  while (diff > Math.PI) diff -= TAU;
  while (diff < -Math.PI) diff += TAU;
  const a = cur + Math.max(-turn * dt, Math.min(turn * dt, diff));
  pr.vx = cos(a) * pr.speed;
  pr.vy = sin(a) * pr.speed;
}

/** Special Delivery: the missile that counts. */
export function sendParcel(world: World, p: PlayerState, target: Enemy, evolved: boolean): void {
  const f = p.build.fusions.find((x) => x.id === 'delivery');
  if (!f) return;
  f.phase = (f.phase + 1) % FUSION.delivery.every;
  if (f.phase !== 0) return;
  const st = statsOf(p, 'seeker');
  const speed = st.speed * p.stats.projSpeed * FUSION.delivery.speed;
  const a = atan2(target.y - p.y, target.x - p.x);
  world.projectiles.push({
    kind: 'missile', weapon: 'seeker', x: p.x, y: p.y, vx: cos(a) * speed, vy: sin(a) * speed, r: FUSION.delivery.r, damage: st.damage, pierce: 0, life: st.duration * p.stats.duration * 1.4, speed,
    turn: 4, splash: st.area * p.stats.area, targetId: target.id, hits: [], evolved, dead: false, owner: p.pid, parcel: true,
  });
}

/** It opens where it lands. */
export function openParcel(world: World, pr: Projectile): void {
  const p = world.players[pr.owner]!;
  const { hole, damage, pull } = FUSION.delivery;
  world.mines.push({
    x: pr.x, y: pr.y, armT: 0, life: 9, radius: hole * p.stats.area, damage: statsOf(p, 'mines').damage * damage, pull: true, pullT: pull, triggered: true, dead: false, owner: pr.owner, giant: true,
  });
  world.events.push({ t: 'fusionfx', id: 'delivery', x: pr.x, y: pr.y, pid: pr.owner });
}

function inside(points: readonly number[], x: number, y: number): boolean {
  let odd = false;
  for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
    const yi = points[i + 1]!, yj = points[j + 1]!;
    if (yi > y !== yj > y && x < ((points[j]! - points[i]!) * (y - yi)) / (yj - yi) + points[i]!) odd = !odd;
  }
  return odd;
}

/** Ring of Fire: called with every new piece of trail. The biggest loop it closes goes up, and that trail is used. */
export function closeLoop(world: World, p: PlayerState, head: Patch): void {
  const { gap, minArea, damage, slack } = FUSION.ringoffire;
  const trail: Patch[] = [head];
  let start = -1;
  for (let i = world.patches.length - 1; i >= 0; i--) {
    const f = world.patches[i]!;
    if (f === head || f.owner !== p.pid || f.pool) continue;
    const last = trail[trail.length - 1]!;
    if (f.spent || f.life <= 0 || hypot(f.x - last.x, f.y - last.y) > TORN) break;
    trail.push(f);
    if (f.max - f.life >= gap && hypot(f.x - head.x, f.y - head.y) < Math.max(f.r, head.r) * slack) start = trail.length;
  }
  if (start < 0) return;
  const points: number[] = [];
  let area = 0, x0 = head.x, y0 = head.y;
  for (let i = 0; i < start; i++) {
    const a = trail[i]!, b = trail[(i + 1) % start]!;
    points.push(a.x, a.y);
    area += (a.x - x0) * (b.y - y0) - (b.x - x0) * (a.y - y0);
  }
  if (Math.abs(area) / 2 < minArea) return;
  for (let i = 1; i < trail.length; i++) trail[i]!.spent = true;
  const base = statsOf(p, 'wake').damage * damage;
  let n = 0;
  for (const e of world.enemies.filter((x) => !x.dead && inside(points, x.x, x.y))) {
    const [dmg, crit] = world.rollDamage(base, p.pid);
    world.damageEnemy(e, dmg, crit, 0, 0, 0, false, p.pid);
    n++;
  }
  world.events.push({ t: 'loop', points, n, pid: p.pid });
}
