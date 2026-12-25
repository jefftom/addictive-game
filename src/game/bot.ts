import { atan2, cos, hypot, sin } from '../core/dmath';
import type { Rng } from '../core/rng';
import { bestLane } from './ball';
import { REVIVE_RADIUS } from './content/coop';
import { BEACON } from './content/signals';
import { GAS, HOLE, THUNDER } from './content/weather';
import { beamsOf } from './enemyai';
import type { ControlInput, Player } from './types';
import { ultReady } from './ultimates';
import { laneX, nextLine, reading } from './facetius';
import { gapCentre } from './understudies';
import { generateOffers, type Offer } from './upgrades';
import { NO_INPUT, type World } from './world';

export interface BotOptions {
  /** 0 = clumsy, 1 = sharp. Scales threat awareness and dash usage. */
  skill: number;
}

/**
 * A simple steering bot used for the title-screen attract mode and the
 * headless balance simulation. It flees weighted threats, drifts toward
 * shards when safe, and dashes when something is about to touch it.
 * It can drive any pilot (`pid`); in co-op it also goes to revive downed
 * teammates and keeps close to the team.
 */
export function botInput(world: World, rng: Rng, opts: BotOptions = { skill: 0.6 }, pid = 0): ControlInput {
  const p = world.players[pid]!;
  if (p.downed) {
    // Ghost: float toward the nearest teammate who can revive us (no rng draw).
    const q = world.nearestUpPlayer(p.x, p.y);
    if (!q) return { mx: 0, my: 0, dash: false };
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const d = hypot(dx, dy);
    if (d < REVIVE_RADIUS * 0.5) return { mx: 0, my: 0, dash: false };
    return { mx: dx / d, my: dy / d, dash: false };
  }
  if (world.engine) return chase(world, p, opts.skill);
  let fx = 0;
  let fy = 0;
  let threat = 0;
  let crowd = 0;
  const sense = 170 + 120 * opts.skill;

  for (const e of world.enemies) {
    if (e.dead) continue;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = hypot(dx, dy) || 1;
    if (d < 330) crowd += e.boss ? 14 : e.elite ? 5 : 1;
    if (d > sense + e.r) continue;
    const w = ((e.boss ? 4 : e.elite ? 2 : 1) * 9000) / (d * d);
    fx += (dx / d) * w;
    fy += (dy / d) * w;
    if (d < e.r + p.r + 26) threat++;
  }
  for (const b of world.bullets) {
    const dx = p.x - b.x;
    const dy = p.y - b.y;
    const d = hypot(dx, dy) || 1;
    if (d > 140) continue;
    // Only care about bullets heading toward us.
    const closing = -(dx * b.vx + dy * b.vy) / d;
    if (closing <= 0) continue;
    const w = (6000 * opts.skill) / (d * d);
    // Sidestep perpendicular to the bullet.
    fx += (-b.vy / (hypot(b.vx, b.vy) || 1)) * w;
    fy += (b.vx / (hypot(b.vx, b.vy) || 1)) * w;
    if (d < 34) threat++;
  }

  // Marked blasts: get out, harder as the fuse runs down.
  for (const h of world.hazards) {
    const dx = p.x - h.x;
    const dy = p.y - h.y;
    const d = hypot(dx, dy) || 1;
    if (d > h.r + 26) continue;
    const w = (2 + 3 * opts.skill) * (1.4 - Math.min(1, h.fuse));
    fx += (dx / d) * w;
    fy += (dy / d) * w;
    if (h.fuse < 0.15) threat++;
  }

  for (const e of world.enemies) {
    // Cutting lines: step off them, and dash if one is about to land.
    for (const b of beamsOf(world, e)) {
      if (!b.live && b.k < 0.3) continue;
      const vx = b.x2 - b.x1;
      const vy = b.y2 - b.y1;
      const along = Math.max(0, Math.min(1, ((p.x - b.x1) * vx + (p.y - b.y1) * vy) / (vx * vx + vy * vy || 1)));
      const dx = p.x - (b.x1 + vx * along);
      const dy = p.y - (b.y1 + vy * along);
      const d = hypot(dx, dy) || 1;
      if (d > 70) continue;
      const w = ((1 + 3 * opts.skill) * (b.live ? 1.5 : b.k) * 30) / (d + 12);
      fx += (dx / d) * w;
      fy += (dy / d) * w;
      if (b.live && d < b.w + p.r + 10) threat++;
    }
    const poem = reading(e);
    if (poem) {
      // Be in the lane the next line breaks in; dash if the words get here first.
      const next = nextLine(poem, p.y);
      if (next) {
        const off = laneX(poem, next.letter) - p.x;
        fx += 3.2 * opts.skill * Math.max(-1, Math.min(1, off / 45));
        if (next.in < 0.12 && Math.abs(off) > poem.gap - 10) threat++;
      }
    }
    if (e.kind === 'metronome' && !e.dead) {
      // Drift round toward the gap in the next bar.
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = hypot(dx, dy) || 1;
      if (d > 520) continue;
      const off = gapCentre(e, atan2(dy, dx));
      const w = 2.4 * opts.skill * Math.max(-1, Math.min(1, off * 2));
      fx += (-dy / d) * w;
      fy += (dx / d) * w;
    }
  }

  const pressure = hypot(fx, fy);
  let reviving = false;
  if (world.coop) {
    // (a) Revive duty: go to the nearest downed teammate when it's not too hot.
    if (pressure < 2.5) {
      let best: { x: number; y: number } | null = null;
      let bestD = 900;
      for (const q of world.players) {
        if (q === p || !q.alive || !q.downed) continue;
        const d = hypot(q.x - p.x, q.y - p.y);
        if (d < bestD) {
          bestD = d;
          best = q;
        }
      }
      if (best) {
        reviving = true;
        const d = bestD || 1;
        // Ease off inside the revive circle so we hold position instead of orbiting.
        const pull = d > REVIVE_RADIUS * 0.5 ? 2 : (2 * d) / (REVIVE_RADIUS * 0.5);
        fx += ((best.x - p.x) / d) * pull;
        fy += ((best.y - p.y) / d) * pull;
      }
    }
    // (b) Cohesion: don't stray toward the leash.
    const c = world.teamCenter();
    const dc = hypot(c.x - p.x, c.y - p.y);
    if (dc > 0.35 * world.maxSpan().x) {
      fx += ((c.x - p.x) / dc) * 0.8;
      fy += ((c.y - p.y) / dc) * 0.8;
    }
  }
  // Signals: a sharp bot chases them even with a few hostiles about.
  const s = world.signals.active;
  let onSignal = false;
  if (s && (s.id === 'beacon' || s.id === 'slipstream' || s.id === 'courier' || s.id === 'pod') && pressure < 1.2 + 2.4 * opts.skill && !reviving) {
    const dx = s.x - p.x;
    const dy = s.y - p.y;
    const d = hypot(dx, dy) || 1;
    if (d > (s.id === 'beacon' ? BEACON.radius * 0.45 : 1)) {
      onSignal = true;
      const pull = 1.1 + 1.3 * opts.skill;
      fx += (dx / d) * pull;
      fy += (dy / d) * pull;
    }
  }
  // A pod in crystal: line up, then dash through it.
  const ram = onSignal && s?.id === 'pod' && p.dashT <= 0 && hypot(s.x - p.x, s.y - p.y) < 110;
  // Open gates: the nearest one will do.
  if (world.routes.gates.length > 0 && pressure < 1.2 + 2.4 * opts.skill && !reviving) {
    let dx = 0;
    let dy = 0;
    let best = Infinity;
    for (const g of world.routes.gates) {
      const d = hypot(g.x - p.x, g.y - p.y);
      if (d >= best) continue;
      best = d;
      dx = (g.x - p.x) / (d || 1);
      dy = (g.y - p.y) / (d || 1);
    }
    onSignal = true;
    fx += dx * (1 + opts.skill);
    fy += dy * (1 + opts.skill);
  }
  // A packed lunch: whichever is nearest.
  if (!p.lunch && world.lunches.boxes.length > 0 && pressure < 1.2 + 2.4 * opts.skill && !reviving) {
    const box = world.lunches.boxes.reduce((a, b) => (hypot(b.x - p.x, b.y - p.y) < hypot(a.x - p.x, a.y - p.y) ? b : a));
    const d = hypot(box.x - p.x, box.y - p.y) || 1;
    onSignal = true;
    fx += ((box.x - p.x) / d) * (1 + opts.skill);
    fy += ((box.y - p.y) / d) * (1 + opts.skill);
  }
  if (pressure < 1.2 && !reviving && !onSignal) {
    // Safe: go collect shards.
    let best = Infinity;
    let gx = 0;
    let gy = 0;
    for (const pk of world.pickups) {
      if (pk.dead) continue;
      const d = hypot(pk.x - p.x, pk.y - p.y);
      const weight = pk.kind === 'xp' ? d : d * 0.5;
      if (weight < best && d < 420) {
        best = weight;
        gx = (pk.x - p.x) / (d || 1);
        gy = (pk.y - p.y) / (d || 1);
      }
    }
    fx += gx * 1.2;
    fy += gy * 1.2;
    // Gentle wander so the bot does not stand still.
    const t = world.time * 0.4;
    fx += cos(t * 1.3) * 0.25;
    fy += sin(t * 0.9) * 0.25;
  }

  // Comets: worth a small detour, and one on its way back is worth a dash.
  let bowl = false;
  if (!reviving && !ram) {
    for (const c of world.comets.list) {
      if (c.state === 'fly' || (c.state === 'back' && c.pid !== p.pid)) continue;
      const dx = c.x - p.x;
      const dy = c.y - p.y;
      const d = hypot(dx, dy) || 1;
      if (d > (c.state === 'back' ? 300 : 380) || pressure > 1.2 + 2.4 * opts.skill) continue;
      fx += (dx / d) * (0.6 + opts.skill);
      fy += (dy / d) * (0.6 + opts.skill);
      if (d > 105 || p.dashT > 0 || p.dashCharges < 1 || !rng.chance(0.1 + 0.5 * opts.skill)) continue;
      bowl = true;
      fx = dx * 100;
      fy = dy * 100;
      break;
    }
  }

  // Weather: light the gas once enough of them are in it, stand under the lightning, keep off the middle of a sinkhole.
  if (!reviving && !ram && !bowl) {
    for (const f of world.weather.list) {
      const dx = f.x - p.x;
      const dy = f.y - p.y;
      const d = hypot(dx, dy) || 1;
      if (f.id === 'sinkhole') {
        if (d > HOLE.near) continue;
        const k = (2 + 3 * opts.skill) * (1 - d / (HOLE.near * 1.1));
        fx -= (dx / d) * k;
        fy -= (dy / d) * k;
      } else if (f.id === 'thunder') {
        if (d > 90 + 230 * (THUNDER.fuse - f.t) || pressure > 1 + 2 * opts.skill) continue;
        const k = d > f.r * 0.6 ? 0.5 + opts.skill : 0;
        fx += (dx / d) * k;
        fy += (dy / d) * k;
      } else if (f.lit < 0 && d < 420) {
        const inside = world.enemies.reduce((n, e) => n + (!e.dead && hypot(e.x - f.x, e.y - f.y) < GAS.draw * 0.9 ? 1 : 0), 0);
        const ripe = inside >= 4 + 10 * opts.skill;
        if (ripe || pressure < 0.6) {
          fx += (dx / d) * 0.7;
          fy += (dy / d) * 0.7;
        }
        if (!ripe || d > f.r * 0.9 || p.dashT > 0 || p.dashCharges < 1 || !rng.chance(0.05 + 0.3 * opts.skill)) continue;
        bowl = true;
      }
    }
  }

  // A wrecking ball: throw it down the fullest lane.
  if (p.ball && !reviving && !ram && !bowl && p.dashT <= 0 && p.dashCharges >= 1 && rng.chance(0.03 + 0.12 * opts.skill)) {
    const lane = bestLane(world, p);
    if (lane.n >= 5 + 4 * opts.skill) {
      bowl = true;
      fx = lane.x;
      fy = lane.y;
    }
  }

  const m = hypot(fx, fy);
  const mx = m > 0.05 ? fx / m : 0;
  const my = m > 0.05 ? fy / m : 0;
  const dash = (threat > 0 && rng.chance(0.25 + 0.6 * opts.skill)) || ram || bowl;
  // Ultimates: a sharp bot waits for a crowd or trouble; a clumsy one often sits on it.
  const ult = ultReady(p) && (crowd >= 18 || p.hp < p.stats.maxHp * 0.35) && rng.chance(0.02 + 0.1 * opts.skill);
  // A squadmate just fired: joining in makes it a tag team.
  const join = !ult && world.coop && ultReady(p) && world.tag.calling(world, pid) !== null && rng.chance(0.01 + 0.06 * opts.skill);
  return { mx, my, dash, ult: ult || join };
}

/**
 * The engine is out there: once it has sunk in, straight at it, round whoever is in the way, with every dash there is.
 * Less practised hands take longer to see it and to think of dashing, and do not fly straight.
 */
function chase(world: World, p: Player, skill: number): ControlInput {
  const g = world.engine!;
  const slow = 1 - skill;
  if (g.t < 0.35 + 0.8 * slow) return NO_INPUT;
  const d = hypot(g.x - p.x, g.y - p.y) || 1;
  const a = atan2(g.y - p.y, g.x - p.x) + sin(g.t * 6 + p.x) * slow * 0.9;
  const ux = cos(a), uy = sin(a);
  let side = 0;
  let blocked = false;
  for (const e of world.enemies) {
    if (e.dead) continue;
    const dx = e.x - p.x, dy = e.y - p.y;
    const along = dx * ux + dy * uy, off = dx * uy - dy * ux;
    if (along < 0 || along > Math.min(d, 150) || Math.abs(off) > e.r + p.r + 10) continue;
    blocked = true;
    side += off > 0 ? -skill : skill;
  }
  side = Math.max(-1, Math.min(1, side));
  return { mx: ux + uy * side * 0.7, my: uy - ux * side * 0.7, dash: g.t > 0.5 + 1.6 * slow && p.dashCharges > 0 && p.dashT <= 0 && (blocked || d > 160) };
}

/** Picks an offer: prefers fusions and evolutions, then upgrades to owned weapons, otherwise random. */
export function botPick(world: World, offers: Offer[], rng: Rng, pid = 0): Offer {
  const evo = offers.find((o) => o.kind === 'fuse' || o.kind === 'evolve');
  if (evo) return evo;
  const refit = offers.find((o) => o.kind === 'refit');
  if (refit && rng.chance(0.7)) return refit;
  const owned = offers.find((o) => o.kind === 'weapon' && !o.isNew);
  if (owned && rng.chance(0.65)) return owned;
  const fresh = offers.find((o) => o.kind === 'weapon' && o.isNew);
  if (fresh && world.players[pid]!.build.weapons.length < 3 && rng.chance(0.6)) return fresh;
  return rng.pick(offers);
}

/**
 * Resolves all pending picks (caches, then level rounds) with bot picks, for
 * every pilot in world order. `applyFn` receives the picking pid.
 */
export function botResolvePending(world: World, rng: Rng, applyFn: (o: Offer, pid: number) => void): void {
  let guard = 0;
  while (guard++ < 50 * world.players.length && world.hasPendingPicks()) {
    const r = world.beginPick();
    if (!r) break;
    const offers = generateOffers(world, 3, r.cache, r.pid);
    applyFn(botPick(world, offers, rng, r.pid), r.pid);
  }
}
