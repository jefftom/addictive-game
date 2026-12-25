import { atan2, cos, hypot, sin } from '../core/dmath';
import { TAU } from '../core/math';
import { COMET } from './content/comets';
import { GATES, METEOR } from './content/signals';
import { RING_GATES, TRIALS, trialMedal, type Medal, type TrialDef } from './content/trials';
import type { EnemyKind, Signal, TrialId } from './types';
import type { World } from './world';

/** Ten-Pin Alley: comets in a game. */
export const FRAMES = 10;
/** Cease Fire: the circle to hold, and hull lost per second outside it. */
const HOLD = { radius: 250, leak: 14 } as const;

/**
 * One trial: sends its own enemies in place of the director's, keeps the count and ends the run.
 * Everything it sends comes from the seeded spawn stream, so every attempt meets the same storm.
 */
export class Trial {
  readonly def: TrialDef;
  /** Count, or seconds for timed goals. */
  value = 0;
  /** A 'fastest' trial was completed. */
  done = false;
  /** Best medal the value is worth so far. */
  medal: Medal = 0;
  /** Gates flown through, in the trial that has them. */
  passed = 0;
  over = false;
  /** Seconds to the next wave, and waves sent. */
  private waveT = 0;
  private waves = 0;
  private rockT = 1.5;
  /** Ten-Pin Alley: comets thrown, and whether the last one is done. */
  private thrown = 0;
  private spent = false;

  /** `turn`: seconds for everybody at the table, where a trial is passed round. There are no medals then. */
  constructor(id: TrialId, private readonly turn?: number) {
    this.def = turn ? { ...TRIALS[id], limit: turn } : TRIALS[id];
  }

  /** Runs at the end of every tick, so the last kill still counts on the tick the hull goes. */
  update(world: World, dt: number): void {
    if (this.over) return;
    if (!world.gameOver) this.script(world, dt);
    this.measure(world);
    const out = world.time >= this.def.limit || this.spent;
    if (!this.done && !out && !world.gameOver) return;
    this.over = true;
    world.gameOver = true;
    world.signals.active = null;
    world.events.push({ t: 'trialend', medal: this.medal, done: this.done, time: out });
  }

  private measure(world: World): void {
    const s = world.runStats;
    switch (this.def.id) {
      case 'contact':
        this.value = s.dashKills;
        break;
      case 'bowl':
        this.value = world.players[0]!.run.cometKills;
        break;
      case 'derby':
        this.value = world.players[0]!.ball!.fed;
        break;
      case 'chain':
        this.value = s.maxCombo;
        break;
      case 'repo':
        this.value = s.couriers;
        break;
      case 'rocks':
      case 'glass':
        this.value = s.kills;
        break;
      case 'duel':
        this.done = s.bossesKilled.length > 0;
        this.value = world.time;
        break;
      default:
        this.value = Math.min(world.time, this.def.limit);
    }
    if (this.turn) return;
    const medal = trialMedal(this.def, this.value, this.done);
    // Finishing a timed trial is announced once, by its end.
    if (medal > this.medal && this.def.goal !== 'fastest') world.events.push({ t: 'medal', medal });
    this.medal = medal;
  }

  private script(world: World, dt: number): void {
    this.waveT -= dt;
    const wave = this.waveT <= 0;
    const t = world.time;
    const rng = world.spawnRng;
    switch (this.def.id) {
      case 'rings':
        this.rings(world);
        if (wave) {
          // A picket across the way to the gate after next.
          this.waveT = 2.4;
          const s = world.signals.active;
          const g = s?.gates[Math.min(s.gates.length - 1, s.progress + 1)];
          if (g) this.cluster(world, 'drifter', g.x, g.y, 6, 90);
        }
        break;
      case 'contact':
        if (wave) {
          this.waveT = Math.max(0.55, 1.15 - t / 90);
          this.pack(world, this.waves % 3 === 2 ? 'swarmling' : 'drifter', 6 + Math.floor(t / 12), 46);
        }
        break;
      case 'ceasefire':
        this.hold(world, dt);
        if (wave) {
          this.waveT = Math.max(0.7, 1.7 - t / 60);
          const kind: EnemyKind = this.waves % 4 === 1 ? 'shooter' : this.waves % 4 === 3 ? 'dasher' : 'drifter';
          this.pack(world, kind, kind === 'drifter' ? 3 + Math.floor(t / 20) : 1, 40);
        }
        break;
      case 'chain':
        if (wave) {
          this.waveT = 2.1;
          // Always from another side, so the chain has to be flown to.
          const a = this.waves * 2.2 + rng.range(-0.4, 0.4);
          const p = world.players[0]!;
          this.cluster(world, this.waves % 4 === 3 ? 'swarmling' : 'drifter', p.x + cos(a) * 430, p.y + sin(a) * 430, 7 + Math.floor(t / 15), 70);
        }
        break;
      case 'bowl':
        if (wave) {
          this.waveT = Math.max(0.55, 1 - t / 90);
          // Every few packs a Hauler comes along: too tough for one throw, and good for a volley.
          if (this.waves % 5 === 3) this.pack(world, 'brute', 1, 0);
          else this.pack(world, this.waves % 3 === 2 ? 'swarmling' : 'drifter', 9 + Math.floor(t / 7), 60);
        }
        this.lanes(world, dt);
        break;
      case 'derby':
        if (wave) {
          this.waveT = Math.max(0.5, 1.05 - t / 80);
          if (this.waves % 6 === 4) this.pack(world, 'brute', 1 + Math.floor(t / 30), 30);
          else this.pack(world, this.waves % 3 === 2 ? 'swarmling' : 'drifter', 10 + Math.floor(t / 5), 70);
        }
        break;
      case 'repo': {
        const live = world.enemies.reduce((n, e) => n + (e.kind === 'courier' && !e.dead ? 1 : 0), 0);
        if (live < 2 && wave) {
          this.waveT = 1.2;
          const p = world.players[0]!;
          const a = rng.next() * TAU;
          const e = world.spawnEnemy('courier', p.x + cos(a) * 420, p.y + sin(a) * 420);
          if (e) {
            e.hp = e.maxHp *= 0.35;
            e.stateT = 14;
            e.state = rng.chance(0.5) ? 1 : -1;
          }
          if (t > 20) this.pack(world, 'drifter', 3, 50);
        }
        break;
      }
      case 'rocks':
        if (wave) {
          this.waveT = Math.max(0.6, 1.3 - t / 80);
          this.pack(world, this.waves % 4 === 3 ? 'swarmling' : 'drifter', 7 + Math.floor(t / 10), 60);
        }
        this.rocks(world, dt);
        break;
      case 'duel':
        if (this.waves === 0 && t < 0.8) return;
        if (this.waves === 0) world.director.spawnBoss(world, 'warden', this.def.name);
        if (wave) this.waveT = Infinity;
        break;
      case 'glass':
        world.director.update(world, dt);
        break;
    }
    if (wave) this.waves++;
  }

  /** A pack just outside the view. */
  private pack(world: World, kind: EnemyKind, n: number, spread: number): void {
    const pt = world.spawnPoint(60);
    this.cluster(world, kind, pt.x, pt.y, n, spread);
  }

  private cluster(world: World, kind: EnemyKind, x: number, y: number, n: number, spread: number): void {
    const rng = world.spawnRng;
    for (let i = 0; i < n; i++) world.spawnEnemy(kind, x + rng.range(-spread, spread), y + rng.range(-spread, spread));
  }

  /** The course is one long slipstream signal, so it is drawn and pointed at like any other. */
  private rings(world: World): void {
    const p = world.players[0]!;
    let s: Signal | null = world.signals.active;
    if (!s) {
      const rng = world.spawnRng;
      const gates: Signal['gates'] = [];
      let dir = rng.next() * TAU;
      let x = p.x;
      let y = p.y;
      let side = 1;
      for (let i = 0; i < RING_GATES; i++) {
        const d = rng.range(300, 420);
        x += cos(dir) * d;
        y += sin(dir) * d;
        gates.push({ x, y });
        // Mostly an S, sometimes a hairpin.
        side = rng.chance(0.7) ? -side : side;
        dir += side * rng.range(0.5, i % 5 === 3 ? 2.1 : 1.3);
      }
      s = {
        id: 'slipstream', t: 0, limit: this.def.limit, progress: 0, goal: RING_GATES, x: gates[0]!.x, y: gates[0]!.y, r: GATES.radius,
        gates, base: 0, tick: 0, lit: false, hits: 0, targetId: -1,
      };
      world.signals.active = s;
    }
    s.t = world.time;
    const gate = s.gates[s.progress]!;
    const reach = s.r + p.r;
    if ((p.x - gate.x) * (p.x - gate.x) + (p.y - gate.y) * (p.y - gate.y) > reach * reach) return;
    this.passed = ++s.progress;
    world.slipstream(p, GATES.boostTime);
    world.events.push({ t: 'signalstep', id: s.id, x: gate.x, y: gate.y, n: s.progress });
    const next = s.gates[s.progress];
    if (next) {
      s.x = next.x;
      s.y = next.y;
    } else this.done = true;
  }

  /** Drawn as a beacon; the hull leaks while the pilot is outside. */
  private hold(world: World, dt: number): void {
    const p = world.players[0]!;
    const s = (world.signals.active ??= {
      id: 'beacon', t: 0, limit: this.def.limit, progress: 0, goal: 1, x: p.x, y: p.y, r: HOLD.radius,
      gates: [], base: 0, tick: 0, lit: true, hits: 0, targetId: -1,
    });
    s.t = world.time;
    s.lit = (p.x - s.x) * (p.x - s.x) + (p.y - s.y) * (p.y - s.y) <= s.r * s.r;
    if (!s.lit) world.leakHull(p, HOLD.leak * dt);
  }

  /** Comets left to throw, in the trial that counts them. */
  get frames(): number | null {
    return this.def.id === 'bowl' ? Math.max(0, FRAMES - this.thrown) : null;
  }

  /** One comet at a time, ahead of a pilot on the move. One left behind comes round again and costs nothing. */
  private lanes(world: World, dt: number): void {
    this.thrown = world.runStats.comets;
    const p = world.players[0]!;
    const out = this.thrown >= FRAMES;
    for (const c of world.comets.list) if (c.state === 'drift' && (out || hypot(c.x - p.x, c.y - p.y) > 560)) c.t = COMET.life;
    if (world.comets.list.length > 0) {
      this.rockT = 0.7;
      return;
    }
    this.spent = out;
    this.rockT -= dt;
    if (this.rockT > 0 || this.spent) return;
    const rng = world.spawnRng;
    const a = hypot(p.vx, p.vy) > 60 ? atan2(p.vy, p.vx) + rng.range(-0.9, 0.9) : rng.next() * TAU;
    const x = p.x + cos(a) * 290;
    const y = p.y + sin(a) * 290;
    world.comets.add(x, y, p.x + rng.range(-90, 90), p.y + rng.range(-90, 90));
  }

  private rocks(world: World, dt: number): void {
    this.rockT -= dt;
    if (this.rockT > 0 || world.time > this.def.limit - METEOR.fuse) return;
    this.rockT += 0.42;
    const rng = world.spawnRng;
    const p = world.players[0]!;
    const a = rng.next() * TAU;
    const d = Math.sqrt(rng.next()) * 210;
    world.addHazard({
      kind: 'meteor', x: p.x + p.vx * 0.5 + cos(a) * d, y: p.y + p.vy * 0.5 + sin(a) * d,
      r: METEOR.radius, fuse: METEOR.fuse, hurt: METEOR.hurt, damage: METEOR.damage * world.director.hpMult(world.time), owner: p.pid,
    });
  }
}
