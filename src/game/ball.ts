import { atan2, cos, hypot, sin } from '../core/dmath';
import { TAU, clamp } from '../core/math';
import { BALL, SHIPS } from './content/ships';
import type { Ball, Enemy } from './types';
import { hullScale, inReach } from './ultimates';
import type { PlayerState, World } from './world';

export const newBall = (x: number, y: number): Ball => ({ x, y, vx: 0, vy: 0, len: BALL.chain, fed: 0, air: 0, bag: 0, hits: [] });

export const ballSize = (fed: number): number => 1 + (BALL.grow * fed) / (fed + BALL.half);
const sizeOf = (p: PlayerState): number => (p.ball ? ballSize(p.ball.fed) : 1) * Math.sqrt(p.stats.area);
export const ballRadius = (p: PlayerState): number => BALL.r * sizeOf(p);
/** A bigger ball gets a longer chain, though not in proportion: it has to stay possible to swing. */
export const chainLength = (p: PlayerState): number => BALL.chain * Math.sqrt(sizeOf(p));

/** Swings the wrecking balls: loose on a slack chain, yanked along on a tight one. */
export function updateBalls(world: World, dt: number): void {
  for (const p of world.players) {
    const b = p.ball;
    if (!b) continue;
    for (const h of b.hits) h.t -= dt;
    b.hits = b.hits.filter((h) => h.t > 0);
    if (b.air > 0 && (b.air -= dt) <= 0) land(world, p, b);
    // The ultimate has the ball on a much longer lead.
    if (p.ult === 'swing' && p.ultT > 0 && world.isUp(p)) continue;
    const slow = 1 - BALL.drag * dt;
    b.vx *= slow;
    b.vy *= slow;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    const len = Math.max(chainLength(p), b.len - BALL.winch * dt);
    b.len = len;
    const dx = b.x - p.x;
    const dy = b.y - p.y;
    const d = hypot(dx, dy);
    if (d > len) {
      const nx = dx / d;
      const ny = dy / d;
      b.x = p.x + nx * len;
      b.y = p.y + ny * len;
      // Only what pulls the chain tighter is taken out, and a little is given back: that is the swing.
      const out = (b.vx - p.vx) * nx + (b.vy - p.vy) * ny;
      if (out > 0) {
        b.vx -= out * nx * BALL.snap;
        b.vy -= out * ny * BALL.snap;
      }
    }
    const v = hypot(b.vx, b.vy);
    if (v > BALL.max) {
      b.vx *= BALL.max / v;
      b.vy *= BALL.max / v;
    }
    if (v < BALL.floor || !world.isUp(p)) continue;
    const r = ballRadius(p);
    if (v > BALL.swat) for (const s of world.bullets) if (!s.dead && hypot(s.x - b.x, s.y - b.y) < r + s.r) s.dead = true;
    for (const e of inReach(world, b.x, b.y, r)) {
      if (!smash(world, p, b, e, BALL.damage + BALL.perSpeed * Math.min(v, BALL.max), v)) continue;
      if (e.boss) {
        // Bounces off what will not move.
        const ex = b.x - e.x;
        const ey = b.y - e.y;
        const q = hypot(ex, ey) || 1;
        const into = (b.vx * ex + b.vy * ey) / q;
        if (into < 0) {
          b.vx -= (1.7 * into * ex) / q;
          b.vy -= (1.7 * into * ey) / q;
        }
      } else {
        const keep = 1 - 0.03 * clamp(e.mass, 0.4, 5);
        b.vx *= keep;
        b.vy *= keep;
      }
    }
  }
}

/** One hit, unless this ball has only just hit the same alien. */
function smash(world: World, p: PlayerState, b: Ball, e: Enemy, base: number, v: number): boolean {
  if (b.hits.some((h) => h.id === e.id)) return false;
  b.hits.push({ id: e.id, t: BALL.again });
  const d = hypot(e.x - b.x, e.y - b.y) || 1;
  const [dmg, crit] = world.rollDamage(base * hullScale(world) * (e.boss ? BALL.boss : 1) * p.stats.dashDamage, p.pid);
  world.damageEnemy(e, dmg, crit, (e.x - b.x) / d, (e.y - b.y) / d, 120 + v * 0.7, false, p.pid);
  world.events.push({ t: 'clang', x: e.x, y: e.y, v, pid: p.pid });
  feed(world, p, b, e);
  return true;
}

/** A dash lets the ball fly: past the ship, out to the end of a much longer chain, and back. */
export function lob(world: World, p: PlayerState): void {
  const b = p.ball;
  if (!b || (p.ult === 'swing' && p.ultT > 0)) return;
  if (b.air > 0) land(world, p, b);
  b.air = BALL.air;
  b.bag = 0;
  b.vx = p.dashDirX * BALL.max;
  b.vy = p.dashDirY * BALL.max;
  b.len = Math.max(b.len, BALL.lob * Math.sqrt(p.stats.area));
  b.hits = [];
}

/** The count for one throw. */
function land(world: World, p: PlayerState, b: Ball): void {
  b.air = 0;
  world.runStats.bestThrow = Math.max(world.runStats.bestThrow, b.bag);
  if (b.bag > 0) world.events.push({ t: 'thrown', x: b.x, y: b.y, n: b.bag, pid: p.pid });
}

/** The way to throw it that goes through the most aliens, and how many that is. */
export function bestLane(world: World, p: PlayerState): { x: number; y: number; n: number } {
  const best = { x: 0, y: 0, n: 0 };
  const wide = ballRadius(p) + 12;
  const long = BALL.lob * 0.7;
  for (let i = 0; i < 16; i++) {
    const x = cos((i / 16) * TAU);
    const y = sin((i / 16) * TAU);
    let n = 0;
    for (const e of world.enemies) {
      const f = (e.x - p.x) * x + (e.y - p.y) * y;
      if (!e.dead && f > 0 && f < long && Math.abs((e.y - p.y) * x - (e.x - p.x) * y) < wide) n++;
    }
    if (n > best.n) Object.assign(best, { x, y, n });
  }
  return best;
}

function feed(world: World, p: PlayerState, b: Ball, e: Enemy): void {
  if (!e.dead) return;
  // A good throw pays for the next one.
  if (b.air > 0 && ++b.bag === BALL.full) world.returnDash(p);
  const was = ballSize(b.fed);
  const now = ballSize(++b.fed);
  const step = BALL.steps.findIndex((s) => was < s && now >= s);
  if (step >= 0) world.events.push({ t: 'grown', step: step + 1, pid: p.pid });
}

// ───────────────────────────── the ultimate ─────────────────────────────

export function startSwing(p: PlayerState): void {
  p.ball ??= newBall(p.x - p.facingX * BALL.chain, p.y - p.facingY * BALL.chain);
  p.ultPhase = atan2(p.ball.y - p.y, p.ball.x - p.x);
  p.ball.hits = [];
  p.ball.air = 0;
}

/** Wider and wider circles; the last one comes down as a blast where the ball is. */
export function swing(world: World, p: PlayerState, duration: number, dt: number): void {
  const b = p.ball!;
  const k = clamp(1 - p.ultT / duration, 0, 1);
  const near = chainLength(p);
  const reach = near + Math.max(0, BALL.lead * Math.sqrt(p.stats.area) - near) * k;
  p.ultPhase = (p.ultPhase + BALL.spin * dt) % TAU;
  b.len = reach;
  b.x = p.x + cos(p.ultPhase) * reach;
  b.y = p.y + sin(p.ultPhase) * reach;
  b.vx = p.vx - sin(p.ultPhase) * BALL.spin * reach * 0.4;
  b.vy = p.vy + cos(p.ultPhase) * BALL.spin * reach * 0.4;
  const r = ballRadius(p) * BALL.swell;
  for (const s of world.bullets) if (!s.dead && hypot(s.x - b.x, s.y - b.y) < r + s.r) s.dead = true;
  for (const e of inReach(world, b.x, b.y, r)) strikeSwing(world, p, b, e, BALL.lash);
  if (p.ultT > 0) return;
  const blast = BALL.blast * p.stats.area;
  b.hits = [];
  for (const e of inReach(world, b.x, b.y, blast)) strikeSwing(world, p, b, e, BALL.slam);
  for (const s of world.bullets) if (hypot(s.x - b.x, s.y - b.y) < blast) s.dead = true;
}

function strikeSwing(world: World, p: PlayerState, b: Ball, e: Enemy, base: number): void {
  if (b.hits.some((h) => h.id === e.id)) return;
  b.hits.push({ id: e.id, t: BALL.again });
  const d = hypot(e.x - p.x, e.y - p.y) || 1;
  const [dmg, crit] = world.rollDamage(base * hullScale(world) * (e.boss ? BALL.boss : 1), p.pid);
  world.damageEnemy(e, dmg, crit, (e.x - p.x) / d, (e.y - p.y) / d, 620, false, p.pid);
  world.events.push({ t: 'clang', x: e.x, y: e.y, v: BALL.max, pid: p.pid });
  feed(world, p, b, e);
}

/** A ship that only borrowed the ultimate hands the ball back. */
export function endSwing(p: PlayerState): void {
  if (!SHIPS[p.ship].ball) p.ball = null;
}
