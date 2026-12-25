import { atan2, cos, hypot, sin } from '../core/dmath';
import { TAU } from '../core/math';
import { weaponStats, type WeaponStats } from './content/weapons';
import { REFIT } from './content/refits';
import { fireBuoys, fireDisc, fireStarfall, fireWake } from './arsenal';
import { FUSION } from './content/fusions';
import { closeLoop, fused, passItOn, sendParcel, updateFusions } from './fusions';
import { hasRefit, swat } from './refits';
import { echoChance } from './relics';
import type { Enemy, WeaponInstance } from './types';
import type { PlayerState, World } from './world';

/** Fires every active pilot's weapons (pid order). Downed ghosts don't fire. */
export function updateWeapons(world: World, dt: number): void {
  world.blades.length = 0;
  for (const p of world.players) {
    if (!world.isUp(p)) continue;
    const cdMult = world.cooldownMult(p);
    const echo = echoChance(p);
    for (const w of p.build.weapons) {
      const st = weaponStats(w.id, w.level, w.evolved);
      if (w.id === 'orbit') {
        updateOrbit(world, p, w, st, dt, cdMult);
        continue;
      }
      w.timer -= dt;
      // Afterburner: a dash is over in a blink, so the trail has to be laid faster.
      const burner = w.id === 'wake' && p.dashT > 0 && hasRefit(w, 'afterburner');
      if (burner) w.timer = Math.min(w.timer, 0);
      if (w.timer > 0) continue;
      const fired = fireWeapon(world, p, w, st);
      // The wake is laid by distance flown, so faster fire makes it burn faster instead.
      w.timer = !fired ? 0.1 : w.id === 'wake' ? (burner ? 0.03 : st.cooldown) : st.cooldown * cdMult;
      if (fired && echo > 0 && w.id !== 'wake' && world.rng.chance(echo)) w.timer = Math.min(w.timer, 0.09);
      if (fired) world.events.push({ t: 'shoot', weapon: w.id });
      if (fired && w.id === 'wake' && fused(p.build, 'ringoffire')) closeLoop(world, p, world.patches[world.patches.length - 1]!);
    }
    if (p.build.fusions.length > 0) updateFusions(world, p, dt, cdMult);
  }
}

function fireWeapon(world: World, p: PlayerState, w: WeaponInstance, st: WeaponStats): boolean {
  switch (w.id) {
    case 'pulse':
      return firePulse(world, p, w, st);
    case 'nova':
      return fireNova(world, p, w, st);
    case 'arc':
      return fireArc(world, p, w, st);
    case 'seeker':
      return fireSeeker(world, p, w, st);
    case 'mines':
      return fireMines(world, p, w, st);
    case 'lance':
      return fireLance(world, p, w, st);
    case 'disc':
      return fireDisc(world, p, w, st);
    case 'buoys':
      return fireBuoys(world, p, st);
    case 'wake':
      return fireWake(world, p, w, st);
    case 'starfall':
      return fireStarfall(world, p, w, st);
    case 'orbit':
      return false;
  }
}

function firePulse(world: World, p: PlayerState, w: WeaponInstance, st: WeaponStats): boolean {
  const s = p.stats;
  const target = world.nearestEnemy(p.x, p.y, 470);
  if (!target) return false;
  const base = atan2(target.y - p.y, target.x - p.x);
  const count = st.count + s.amount;
  const spread = w.evolved ? 0.06 : 0.14;
  if (w.evolved) w.phase = (w.phase + 1) % 2;
  const speed = st.speed * s.projSpeed;
  const volleys = hasRefit(w, 'rearguard') ? 2 : 1;
  const bounce = hasRefit(w, 'bankshot');
  const shoal = fused(p.build, 'shoal') ? FUSION.shoal : null;
  for (let i = 0; i < count * volleys; i++) {
    const off = ((i % count) - (count - 1) / 2) * spread + (w.evolved ? (w.phase - 0.5) * 0.05 : 0);
    const a = base + off + (i < count ? 0 : Math.PI);
    world.projectiles.push({
      kind: 'bolt',
      weapon: 'pulse',
      x: p.x + cos(a) * 14,
      y: p.y + sin(a) * 14,
      vx: cos(a) * speed,
      vy: sin(a) * speed,
      r: 5 * st.area * Math.sqrt(s.area),
      damage: st.damage,
      pierce: st.pierce + (shoal?.pierce ?? 0),
      life: st.duration * s.duration * (shoal?.life ?? 1),
      speed,
      turn: 0,
      splash: 0,
      targetId: -1,
      hits: [],
      evolved: w.evolved,
      dead: false,
      owner: p.pid,
      bounce,
      bite: shoal ? 0 : undefined,
    });
  }
  return true;
}

/** Halo Saw: half as many saws again, on a ring inside the first, going the other way round. */
const HALO = { share: 0.5, radius: 0.52, turn: 1.4 };

function updateOrbit(world: World, p: PlayerState, w: WeaponInstance, st: WeaponStats, dt: number, cdMult: number): void {
  const s = p.stats;
  const pid = p.pid;
  w.phase += st.speed * dt * Math.sqrt(1 / cdMult);
  const count = st.count + s.amount;
  const radius = st.extra * s.area * (w.evolved ? 1 + sin(world.time * 2.2) * 0.14 : 1);
  const bladeR = 10 * st.area * Math.sqrt(s.area);
  const hitCd = st.cooldown * cdMult;
  const buf = world.queryBuf;
  const victims: Enemy[] = [];
  const outer = hasRefit(w, 'outerring') ? Math.ceil(count * REFIT.outer.share) : 0;
  const inner = w.evolved ? Math.ceil(count * HALO.share) : 0;
  for (let i = 0; i < count + outer + inner; i++) {
    const out = i >= count && i < count + outer, near = i >= count + outer;
    const a = near ? ((i - count - outer) / inner) * TAU - w.phase * HALO.turn : out ? ((i - count) / outer) * TAU - w.phase * 0.7 : w.phase + (i / count) * TAU;
    const reach = near ? radius * HALO.radius : out ? radius * REFIT.outer.radius : radius;
    const bx = p.x + cos(a) * reach;
    const by = p.y + sin(a) * reach;
    world.blades.push({ x: bx, y: by, r: bladeR, pid, near });
    const n = world.grid.query(bx, by, bladeR + 64, buf);
    for (let k = 0; k < n; k++) {
      const e = world.enemies[buf[k]!]!;
      if (e.dead || world.time - e.orbitHitT[pid]! < hitCd) continue;
      const dx = e.x - bx;
      const dy = e.y - by;
      const rr = e.r + bladeR;
      if (dx * dx + dy * dy <= rr * rr) {
        e.orbitHitT[pid] = world.time;
        victims.push(e);
      }
    }
  }
  for (const e of victims) {
    const d = hypot(e.x - p.x, e.y - p.y) || 1;
    const [dmg, crit] = world.rollDamage(st.damage, pid);
    world.damageEnemy(e, dmg, crit, (e.x - p.x) / d, (e.y - p.y) / d, 160, false, pid);
  }
  if (hasRefit(w, 'swatter')) swat(world, w, pid, dt);
}

function fireNova(world: World, p: PlayerState, w: WeaponInstance, st: WeaponStats): boolean {
  const s = p.stats;
  // Only fire when something is in range, so the rhythm reads as a response to danger.
  const radius = st.area * s.area;
  if (!world.nearestEnemy(p.x, p.y, radius + 40)) return false;
  for (let i = 0; i < st.count; i++) {
    const ring = world.addRing(p.x, p.y, radius, st.duration, st.damage, st.extra, true, w.evolved ? '#ffffff' : '#6fd2ff', i * 0.25, p.pid);
    ring.cold = hasRefit(w, 'coldfront');
    ring.undertow = hasRefit(w, 'undertow');
    ring.ends = fused(p.build, 'thunderhead') ? 'thunderhead' : fused(p.build, 'finale') ? 'finale' : undefined;
  }
  return true;
}

function fireArc(world: World, p: PlayerState, w: WeaponInstance, st: WeaponStats): boolean {
  const s = p.stats;
  const first = world.nearestEnemy(p.x, p.y, 420);
  if (!first) return false;
  const used = new Set<number>();
  const range = st.extra * Math.sqrt(s.area);
  const critBonus = w.evolved ? 0.2 : 0;
  const louder = hasRefit(w, 'crescendo') ? REFIT.crescendo : 0;
  const finish = hasRefit(w, 'bigfinish');
  for (let arc = 0; arc < st.count + s.amount; arc++) {
    let from: { x: number; y: number } = p;
    let target: Enemy | null = arc === 0 ? first : world.nearestEnemy(p.x, p.y, 420, used);
    if (!target) break;
    const points: number[] = [p.x, p.y];
    for (let jump = 0; jump <= st.pierce && target; jump++) {
      used.add(target.id);
      points.push(target.x, target.y);
      let [dmg, crit] = world.rollDamage(st.damage * (1 + louder * jump), p.pid);
      if (!crit && critBonus > 0 && world.rng.chance(critBonus)) {
        dmg *= s.critMult;
        crit = true;
      }
      const dx = target.x - from.x;
      const dy = target.y - from.y;
      const d = hypot(dx, dy) || 1;
      const hit = target;
      from = { x: hit.x, y: hit.y };
      world.damageEnemy(hit, dmg, crit, dx / d, dy / d, 60, false, p.pid);
      target = world.nearestEnemy(from.x, from.y, range, used);
    }
    world.events.push({ t: 'arc', points, evolved: w.evolved });
    if (finish) world.explode(from.x, from.y, REFIT.finish.r * Math.sqrt(s.area), st.damage * REFIT.finish.damage, '#c9b8ff', -1, p.pid);
  }
  if (fused(p.build, 'powergrid')) passItOn(world, p);
  return true;
}

function fireSeeker(world: World, p: PlayerState, w: WeaponInstance, st: WeaponStats): boolean {
  const s = p.stats;
  const target = world.nearestEnemy(p.x, p.y, 600);
  if (!target) return false;
  const count = st.count + s.amount;
  const speed = st.speed * s.projSpeed;
  const base = atan2(p.facingY, p.facingX) + Math.PI;
  for (let i = 0; i < count; i++) {
    const a = base + (i - (count - 1) / 2) * 0.5 + world.rng.range(-0.15, 0.15);
    world.projectiles.push({
      kind: 'missile',
      weapon: 'seeker',
      x: p.x,
      y: p.y,
      vx: cos(a) * speed,
      vy: sin(a) * speed,
      r: 6,
      damage: st.damage,
      pierce: 0,
      life: st.duration * s.duration,
      speed,
      turn: w.evolved ? 7.5 : 5,
      splash: st.area * s.area,
      targetId: target.id,
      hits: [],
      evolved: w.evolved,
      dead: false,
      owner: p.pid,
      sparks: hasRefit(w, 'partypopper'),
      biggame: hasRefit(w, 'biggame'),
    });
  }
  sendParcel(world, p, target, w.evolved);
  return true;
}

function fireMines(world: World, p: PlayerState, w: WeaponInstance, st: WeaponStats): boolean {
  const s = p.stats;
  for (let i = 0; i < st.count + s.amount; i++) {
    const a = world.rng.next() * TAU;
    const d = i === 0 ? 0 : world.rng.range(50, 110);
    world.mines.push({
      x: p.x + cos(a) * d,
      y: p.y + sin(a) * d,
      armT: 0.4,
      life: st.duration * s.duration,
      radius: st.area * s.area,
      damage: st.damage,
      pull: w.evolved,
      pullT: 0,
      triggered: false,
      dead: false,
      owner: p.pid,
      crawls: hasRefit(w, 'crawlers'),
      scorches: hasRefit(w, 'scorched'),
    });
  }
  return true;
}

function fireLance(world: World, p: PlayerState, w: WeaponInstance, st: WeaponStats): boolean {
  const s = p.stats;
  const target = world.nearestEnemy(p.x, p.y, st.area * s.area);
  if (!target) return false;
  const angle = atan2(target.y - p.y, target.x - p.x);
  const count = st.count;
  const takes = hasRefit(w, 'secondtake') ? 2 : 1;
  let duration = st.duration * s.duration;
  let sweep = 0;
  if (hasRefit(w, 'wiper')) {
    duration *= REFIT.wiper.longer;
    w.phase = (w.phase + 1) % 2;
    // Comet Lance turns already: it just turns faster.
    sweep = w.evolved ? REFIT.wiper.evolved : REFIT.wiper.turn * (w.phase * 2 - 1);
  }
  for (let i = 0; i < count * takes; i++) {
    const again = i >= count;
    world.beams.push({
      id: world.newFxId(),
      x: p.x,
      y: p.y,
      // A sweep is centred on its target.
      angle: angle + ((i % count) / count) * TAU + (again && w.evolved ? Math.PI / count : 0) - (w.evolved ? 0 : (sweep * duration) / 2),
      length: st.area * s.area,
      width: st.extra * Math.sqrt(s.area),
      t: again ? -REFIT.take : 0,
      duration,
      damage: st.damage,
      evolved: w.evolved,
      hit: new Set(),
      owner: p.pid,
      sweep,
    });
  }
  return true;
}
