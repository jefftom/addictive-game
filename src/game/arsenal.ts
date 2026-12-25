import { atan2, cos, hypot, sin } from '../core/dmath';
import { TAU } from '../core/math';
import { REFIT } from './content/refits';
import { weaponStats, type WeaponStats } from './content/weapons';
import { chill, hasRefit, throwAgain, updateDocks } from './refits';
import type { Enemy, Patch, Projectile, Sentry, Strike, WeaponInstance } from './types';
import type { PlayerState, World } from './world';

/** How far apart two buoys may be and still share a beam. */
export const FENCE_REACH = 420;
const FENCE_EVERY = 0.3;
const FENCE_WIDTH = 10;
const WAKE_STEP = 22;
const DISC_GROWTH = 1.05;
const DISC_MAX = 2.2;
const WISH_CHANCE = 0.05;
const REPAIR_CHANCE = 0.12;
/** Phoenix Wake: whoever burns up in it leaves a fire of their own, which catches after a moment, and only so many at once. */
const EMBER = { r: 54, life: 1.8, catches: 0.25, most: 24 };

// ───────────────────────────── Rebound Disc ─────────────────────────────

export function fireDisc(world: World, p: PlayerState, w: WeaponInstance, st: WeaponStats): boolean {
  const s = p.stats;
  const target = world.nearestEnemy(p.x, p.y, 520);
  if (!target) return false;
  const base = atan2(target.y - p.y, target.x - p.x);
  const count = st.count + s.amount;
  const speed = st.speed * s.projSpeed;
  for (let i = 0; i < count; i++) {
    const a = base + (i - (count - 1) / 2) * 0.55;
    world.projectiles.push({
      kind: 'disc',
      weapon: 'disc',
      x: p.x,
      y: p.y,
      vx: cos(a) * speed,
      vy: sin(a) * speed,
      r: st.area * Math.sqrt(s.area),
      damage: st.damage,
      pierce: 9999,
      life: 6,
      speed,
      turn: st.duration * s.duration,
      splash: st.duration * s.duration,
      targetId: -1,
      hits: [],
      evolved: w.evolved,
      dead: false,
      owner: p.pid,
      back: false,
      again: hasRefit(w, 'roundtrip'),
      bang: hasRefit(w, 'turningpoint'),
    });
  }
  return true;
}

/** Slows to a stop on the way out, then chases its pilot. It can cut everyone once each way. */
export function steerDisc(world: World, pr: Projectile, dt: number): void {
  pr.turn -= dt;
  if (pr.turn > 0) {
    const d = hypot(pr.vx, pr.vy) || 1;
    const v = Math.max(1, (pr.speed * pr.turn) / pr.splash);
    pr.vx = (pr.vx / d) * v;
    pr.vy = (pr.vy / d) * v;
    return;
  }
  if (!pr.back) {
    pr.back = true;
    pr.hits.length = 0;
    if (pr.bang) world.explode(pr.x, pr.y, REFIT.turning.r, pr.damage * REFIT.turning.damage, '#5fe0b0', -1, pr.owner);
  }
  const p = world.players[pr.owner]!;
  const dx = p.x - pr.x;
  const dy = p.y - pr.y;
  const d = hypot(dx, dy);
  if (d < p.r + pr.r) {
    if (pr.again) throwAgain(world, pr);
    else pr.dead = true;
    return;
  }
  const v = Math.min(pr.speed * 1.3, 80 - pr.turn * pr.speed * 2.4);
  pr.vx = (dx / d) * v;
  pr.vy = (dy / d) * v;
}

/** Eternal Return: every cut feeds the blade. */
export function growDisc(world: World, pr: Projectile): void {
  if (!pr.evolved) return;
  const base = weaponStats('disc', 5, true).area * Math.sqrt(world.players[pr.owner]!.stats.area);
  pr.r = Math.min(pr.r * DISC_GROWTH, base * DISC_MAX);
}

// ───────────────────────────── Sentry Buoys ─────────────────────────────

export function fireBuoys(world: World, p: PlayerState, st: WeaponStats): boolean {
  const s = p.stats;
  // Hold fire until there is a fight: a buoy in empty space is a wasted battery.
  if (!world.nearestEnemy(p.x, p.y, st.area * 1.5)) return false;
  const max = st.count + s.amount;
  const mine = world.sentries.filter((b) => b.owner === p.pid);
  for (let i = 0; i <= mine.length - max; i++) mine[i]!.life = 0;
  const life = st.duration * s.duration;
  world.sentries.push({ x: p.x, y: p.y, life, max: life, fireT: 0.25, angle: 0, owner: p.pid });
  return true;
}

function updateSentries(world: World, dt: number): void {
  if (world.sentries.length === 0) return;
  for (const b of world.sentries) {
    b.life -= dt;
    const p = world.players[b.owner]!;
    const w = p.build.weapons.find((x) => x.id === 'buoys');
    if (!w) continue;
    if (b.life <= 0) {
      if (hasRefit(w, 'deadman')) world.explode(b.x, b.y, REFIT.deadman.r * p.stats.area, weaponStats('buoys', w.level, w.evolved).damage * REFIT.deadman.damage, '#8fb8ff', -1, p.pid);
      continue;
    }
    b.fireT -= dt;
    if (b.fireT > 0) continue;
    const st = weaponStats('buoys', w.level, w.evolved);
    const target = world.nearestEnemy(b.x, b.y, st.area * Math.sqrt(p.stats.area));
    if (!target) {
      b.fireT = 0.1;
      continue;
    }
    b.fireT = st.extra * world.cooldownMult(p);
    b.angle = atan2(target.y - b.y, target.x - b.x);
    const speed = st.speed * p.stats.projSpeed;
    world.projectiles.push({
      kind: 'bolt',
      weapon: 'buoys',
      x: b.x + cos(b.angle) * 12,
      y: b.y + sin(b.angle) * 12,
      vx: cos(b.angle) * speed,
      vy: sin(b.angle) * speed,
      r: 4.5 * Math.sqrt(p.stats.area),
      damage: st.damage,
      pierce: st.pierce,
      life: 0.8,
      speed,
      turn: 0,
      splash: 0,
      targetId: -1,
      hits: [],
      evolved: w.evolved,
      dead: false,
      owner: p.pid,
    });
  }
  world.sentries = world.sentries.filter((b) => b.life > 0);
}

/** Pairs of buoys close enough to share a cutting beam: neighbours in drop order, then the closing side. */
export function fencePairs(sentries: readonly Sentry[], pid: number): [Sentry, Sentry][] {
  const mine = sentries.filter((b) => b.owner === pid);
  const out: [Sentry, Sentry][] = [];
  for (let i = 0; i < mine.length; i++) {
    const a = mine[i]!;
    const b = mine[(i + 1) % mine.length]!;
    if (a === b || (mine.length === 2 && i === 1)) continue;
    if (hypot(a.x - b.x, a.y - b.y) <= FENCE_REACH) out.push([a, b]);
  }
  return out;
}

function updateFences(world: World, dt: number): void {
  for (const p of world.players) {
    const w = p.build.weapons.find((x) => x.id === 'buoys');
    if (!w?.evolved) continue;
    w.phase -= dt;
    if (w.phase > 0) continue;
    w.phase = FENCE_EVERY * world.cooldownMult(p);
    const damage = weaponStats('buoys', w.level, true).damage;
    const cut = new Set<Enemy>();
    for (const [a, b] of fencePairs(world.sentries, p.pid)) {
      const len = hypot(b.x - a.x, b.y - a.y) || 1;
      const ux = (b.x - a.x) / len;
      const uy = (b.y - a.y) / len;
      for (const e of world.enemies) {
        if (e.dead) continue;
        const rx = e.x - a.x;
        const ry = e.y - a.y;
        const along = rx * ux + ry * uy;
        if (along >= -e.r && along <= len + e.r && Math.abs(rx * uy - ry * ux) <= FENCE_WIDTH + e.r) cut.add(e);
      }
    }
    for (const e of cut) {
      const [dmg, crit] = world.rollDamage(damage, p.pid);
      const d = hypot(e.x - p.x, e.y - p.y) || 1;
      world.damageEnemy(e, dmg, crit, (e.x - p.x) / d, (e.y - p.y) / d, 40, false, p.pid);
    }
  }
}

// ───────────────────────────── Plasma Wake ─────────────────────────────

export function fireWake(world: World, p: PlayerState, w: WeaponInstance, st: WeaponStats): boolean {
  if (hypot(p.vx, p.vy) * st.cooldown < WAKE_STEP * 0.6) return false;
  const s = p.stats;
  const life = st.duration * s.duration;
  const burner = p.dashT > 0 && hasRefit(w, 'afterburner');
  world.patches.push({
    x: p.x,
    y: p.y,
    r: st.area * Math.sqrt(s.area) * (1 + 0.15 * s.amount) * (burner ? REFIT.burner.r : 1),
    life,
    max: life,
    tickT: 0,
    every: st.extra,
    damage: st.damage * (burner ? REFIT.burner.damage : 1),
    evolved: w.evolved,
    owner: p.pid,
    sticky: hasRefit(w, 'stickyfloor'),
    hot: burner,
  });
  return true;
}

function burn(world: World, f: Patch): void {
  const p = world.players[f.owner]!;
  const every = f.every * world.cooldownMult(p);
  const buf = world.queryBuf;
  const n = world.grid.query(f.x, f.y, f.r + 64, buf);
  const hits: Enemy[] = [];
  for (let k = 0; k < n; k++) {
    const e = world.enemies[buf[k]!]!;
    if (e.dead || world.time - e.wakeHitT[f.owner]! < every) continue;
    const dx = e.x - f.x;
    const dy = e.y - f.y;
    const rr = f.r + e.r * 0.7;
    if (dx * dx + dy * dy <= rr * rr) hits.push(e);
  }
  for (const e of hits) {
    e.wakeHitT[f.owner] = world.time;
    const [dmg, crit] = world.rollDamage(f.damage, f.owner);
    world.damageEnemy(e, dmg, crit, 0, 0, 0, false, f.owner);
    if (f.sticky) chill(e, 0.6);
    if (!f.evolved || !e.dead) continue;
    if (world.rng.chance(REPAIR_CHANCE)) world.heal(1, f.owner);
    if (world.patches.filter((q) => q.pool && q.evolved && q.owner === f.owner).length < EMBER.most) {
      const { r, life, catches } = EMBER;
      world.patches.push({ x: e.x, y: e.y, r: r * Math.sqrt(p.stats.area), life, max: life, tickT: catches, every: f.every, damage: f.damage, evolved: true, owner: f.owner, sticky: f.sticky, pool: true });
    }
  }
}

function updatePatches(world: World, dt: number): void {
  if (world.patches.length === 0) return;
  for (const f of world.patches) {
    f.life -= dt;
    f.tickT -= dt;
    if (f.life <= 0 || f.tickT > 0) continue;
    f.tickT = 0.08;
    burn(world, f);
  }
  world.patches = world.patches.filter((f) => f.life > 0);
}

// ───────────────────────────── Starfall ─────────────────────────────

export function fireStarfall(world: World, p: PlayerState, w: WeaponInstance, st: WeaponStats): boolean {
  const s = p.stats;
  const near = world.enemies.filter((e) => !e.dead && hypot(e.x - p.x, e.y - p.y) < st.extra);
  if (near.length === 0) return false;
  const count = st.count + s.amount;
  const twinkle = hasRefit(w, 'twinkle');
  for (let i = 0; i < count; i++) {
    const e = world.rng.pick(near);
    const d = hypot(p.x - e.x, p.y - e.y) || 1;
    const lead = e.speed * st.duration * 0.6;
    const a = world.rng.next() * TAU;
    const off = world.rng.next() * 24;
    world.strikes.push({
      // Lead the target a little: most of them are coming this way.
      x: e.x + ((p.x - e.x) / d) * lead + cos(a) * off,
      y: e.y + ((p.y - e.y) / d) * lead + sin(a) * off,
      r: st.area * s.area,
      t: st.duration + i * 0.07,
      fuse: st.duration + i * 0.07,
      damage: st.damage,
      evolved: w.evolved,
      owner: p.pid,
      twinkle,
    });
  }
  if (hasRefit(w, 'bigone')) {
    const { every, r, damage, fall } = REFIT.bigone;
    w.phase = (w.phase + 1) % every;
    if (w.phase === 0) {
      const e = world.rng.pick(near);
      world.strikes.push({ x: e.x, y: e.y, r: st.area * s.area * r, t: st.duration * fall, fuse: st.duration * fall, damage: st.damage * damage, evolved: w.evolved, owner: p.pid });
    }
  }
  return true;
}

/** Twinkle, Twinkle: half the time, so a run of them fizzles out by itself. */
function callNext(world: World, s: Strike): void {
  const e = world.nearestEnemy(s.x, s.y, REFIT.twinkle.reach);
  if (e) world.strikes.push({ ...s, x: e.x, y: e.y, t: REFIT.twinkle.fall, fuse: REFIT.twinkle.fall });
}

function updateStrikes(world: World, dt: number): void {
  if (world.strikes.length === 0) return;
  for (const s of world.strikes) {
    s.t -= dt;
    if (s.t > 0) continue;
    const before = world.runStats.kills;
    world.explode(s.x, s.y, s.r, s.damage, s.evolved ? '#ffe9a8' : '#b9a8ff', -1, s.owner);
    if (s.evolved && world.runStats.kills > before && world.rng.chance(WISH_CHANCE)) world.dropPickup('core', s.x, s.y, 1);
    if (s.twinkle && world.runStats.kills > before && world.rng.chance(REFIT.twinkle.chance)) callNext(world, s);
  }
  world.strikes = world.strikes.filter((s) => s.t > 0);
}

/** Everything the newer weapons leave standing on the field. */
export function updateArsenal(world: World, dt: number): void {
  updateSentries(world, dt);
  updateDocks(world, dt);
  updateFences(world, dt);
  updatePatches(world, dt);
  updateStrikes(world, dt);
}
