import { describe, expect, it } from 'vitest';
import { ballRadius, bestLane, ballSize, chainLength } from '../src/game/ball';
import { BALL, SHIPS, SHIP_IDS } from '../src/game/content/ships';
import { ULTS } from '../src/game/content/ults';
import { makeRunConfig } from '../src/game/runconfig';
import type { ControlInput, Enemy, GameEvent, UltId } from '../src/game/types';
import { World, type PlayerState } from '../src/game/world';
import { DT } from './helpers';

const STILL: ControlInput = { mx: 0, my: 0, dash: false };
const EAST: ControlInput = { mx: 1, my: 0, dash: false };

/** Empty space, no guns. */
function sky(ship: 'tug' | 'spark' = 'tug', ult?: UltId): World {
  const w = new World(makeRunConfig({ seed: 6, players: [{ ship, ...(ult ? { ult } : {}) }] }));
  w.director.update = () => undefined;
  w.addXp = () => undefined;
  w.players[0]!.build.weapons.length = 0;
  w.players[0]!.stats.crit = 0;
  return w;
}

/** Something big that stays where it is put. */
function post(w: World, x: number, y: number, hp = 1e6): Enemy {
  const e = w.spawnEnemy('drifter', x, y)!;
  Object.assign(e, { hp, maxHp: hp, speed: 0, damage: 0, mass: 1e6, spawnT: 0 });
  return e;
}

function play(w: World, seconds: number, input: (i: number) => ControlInput, each: (p: PlayerState) => void = () => {}): GameEvent[] {
  const evs: GameEvent[] = [];
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    w.update(DT, input(i));
    evs.push(...w.events);
    w.events.length = 0;
    each(w.players[0]!);
  }
  return evs;
}

const clangs = (evs: GameEvent[]): Extract<GameEvent, { t: 'clang' }>[] => evs.filter((e) => e.t === 'clang');
const gap = (p: PlayerState): number => Math.hypot(p.ball!.x - p.x, p.ball!.y - p.y);
const pace = (p: PlayerState): number => Math.hypot(p.ball!.vx, p.ball!.vy);

describe('the Wide Load', () => {
  it('is the only ship that tows anything', () => {
    for (const ship of SHIP_IDS) expect(!!new World(makeRunConfig({ seed: 1, ship })).players[0]!.ball, ship).toBe(ship === 'tug');
    expect(SHIPS.tug.unlockAchievement).toBe('kills10k');
  });

  it('drags the ball along behind it, never further off than the chain is long', () => {
    const w = sky();
    play(w, 3, () => EAST, (p) => expect(gap(p)).toBeLessThanOrEqual(chainLength(p) + 1e-6));
    const p = w.players[0]!;
    expect(p.ball!.x).toBeLessThan(p.x - BALL.chain * 0.9);
    expect(pace(p)).toBeCloseTo(Math.hypot(p.vx, p.vy), -1);
  });

  it('whips round faster than the ship flies on a hard turn, and faster still in circles', () => {
    const top = (input: (i: number) => ControlInput, seconds: number): number => {
      const w = sky();
      play(w, 1, () => EAST);
      let v = 0;
      play(w, seconds, input, (p) => (v = Math.max(v, pace(p))));
      expect(v).toBeLessThanOrEqual(BALL.max + 1e-6);
      return v / Math.hypot(w.players[0]!.vx, w.players[0]!.vy);
    };
    const turn = top(() => ({ mx: -1, my: 0.2, dash: false }), 1.2);
    expect(turn).toBeGreaterThan(1.7);
    expect(top((i) => ({ mx: Math.cos(i / 16), my: Math.sin(i / 16), dash: false }), 6)).toBeGreaterThan(turn);
  });

  it('a dash throws it well past the ship, and the chain brings it back', () => {
    const w = sky();
    play(w, 1, () => EAST);
    let ahead = 0;
    play(w, 0.6, (i) => ({ mx: 1, my: 0, dash: i === 0 }), (p) => (ahead = Math.max(ahead, p.ball!.x - p.x)));
    expect(ahead).toBeGreaterThan(BALL.chain * 1.5);
    const p = w.players[0]!;
    play(w, 1, () => EAST);
    expect(gap(p)).toBeLessThanOrEqual(chainLength(p) + 1e-6);
  });

  it('hits harder the faster it goes, and only once a swing', () => {
    const hurt = (v: number): { took: number; hits: number } => {
      const w = sky();
      const p = w.players[0]!;
      const e = post(w, p.ball!.x, p.ball!.y - 60);
      p.ball!.vy = -v;
      const evs = play(w, 0.2, () => STILL);
      return { took: e.maxHp - e.hp, hits: clangs(evs).length };
    };
    const slow = hurt(400);
    const fast = hurt(1200);
    expect(slow.hits).toBe(1);
    expect(fast.hits).toBe(1);
    expect(fast.took).toBeGreaterThan(slow.took * 2);
  });

  it('a ball at rest is only a ball', () => {
    const w = sky();
    const b = w.players[0]!.ball!;
    const e = post(w, b.x, b.y);
    expect(clangs(play(w, 1, () => STILL))).toEqual([]);
    expect(e.hp).toBe(e.maxHp);
  });

  it('knocks shots out of space on a good swing and not on a lazy one', () => {
    const shot = (v: number): boolean => {
      const w = sky();
      const b = w.players[0]!.ball!;
      w.bullets.push({ x: b.x, y: b.y - 12, vx: 0, vy: 0, r: 5, damage: 1, life: 9, grazed: false, shaved: false, dead: false });
      b.vy = -v;
      w.update(DT, STILL);
      return w.bullets.some((s) => !s.dead);
    };
    expect(shot(BALL.swat * 0.7)).toBe(true);
    expect(shot(BALL.swat * 2)).toBe(false);
  });

  it('grows on everything it flattens, quickly at first, and says so', () => {
    const w = sky();
    const p = w.players[0]!;
    const start = [ballRadius(p), chainLength(p)];
    const evs: GameEvent[] = [];
    for (let i = 0; i < 60; i++) {
      const e = post(w, p.ball!.x, p.ball!.y, 1);
      p.ball!.vy = 600;
      p.ball!.hits = [];
      w.update(DT, STILL);
      expect(e.dead).toBe(true);
      evs.push(...w.events);
      w.events.length = 0;
    }
    expect(p.ball!.fed).toBe(60);
    expect(evs.filter((e) => e.t === 'grown')).toEqual([{ t: 'grown', step: 1, pid: 0 }]);
    expect(ballRadius(p)).toBeCloseTo(start[0]! * ballSize(60));
    expect(chainLength(p)).toBeGreaterThan(start[1]!);
    expect(ballSize(60) - 1).toBeGreaterThan(ballSize(120) - ballSize(60));
    expect(ballSize(1e6)).toBeLessThan(1 + BALL.grow);
    expect(ballSize(1e6)).toBeGreaterThan(BALL.steps.at(-1)!);
  });

  it('counts what one throw flattens, and a full one gives the dash back', () => {
    const throwAt = (n: number): { evs: GameEvent[]; w: World } => {
      const w = sky();
      const p = w.players[0]!;
      for (let i = 0; i < n; i++) post(w, p.x + 230 + i * 24, p.y, 1).mass = 1;
      const evs = play(w, BALL.air + 0.1, (i) => ({ ...EAST, mx: i === 0 ? 1 : 0, dash: i === 0 }));
      return { evs, w };
    };
    const few = throwAt(BALL.full - 1);
    expect(few.evs.filter((e) => e.t === 'thrown').map((e) => e.n)).toEqual([BALL.full - 1]);
    expect(few.w.players[0]!.dashCharges).toBe(0);
    const full = throwAt(BALL.full + 1);
    expect(full.evs.filter((e) => e.t === 'thrown').map((e) => e.n)).toEqual([BALL.full + 1]);
    expect(full.evs.filter((e) => e.t === 'dashready')).toHaveLength(1);
    expect(full.w.players[0]!.dashCharges).toBe(1);
    expect(full.w.runStats.bestThrow).toBe(BALL.full + 1);
    // A throw that hits nothing is not worth a word.
    expect(throwAt(0).evs.some((e) => e.t === 'thrown')).toBe(false);
  });

  it('knows its fullest lane', () => {
    const w = sky();
    const p = w.players[0]!;
    for (let i = 0; i < 6; i++) post(w, p.x, p.y + 90 + i * 30);
    post(w, p.x + 200, p.y);
    const lane = bestLane(w, p);
    expect([Math.round(lane.x), Math.round(lane.y), lane.n]).toEqual([0, 1, 6]);
  });

  it('grows with reach', () => {
    const w = sky();
    const p = w.players[0]!;
    const [r, len] = [ballRadius(p), chainLength(p)];
    p.stats.area *= 1.5;
    expect(ballRadius(p)).toBeGreaterThan(r);
    expect(chainLength(p)).toBeGreaterThan(len);
  });
});

describe('Mind Your Heads', () => {
  const swing = (w: World, more: number): GameEvent[] => {
    w.players[0]!.ultCharge = 1;
    return play(w, ULTS.swing.duration + more, (i) => ({ ...STILL, ult: i === 0 }));
  };

  it('sweeps ever wider circles, lands where the ball is, and winds the chain back in without a jump', () => {
    const w = sky();
    const p = w.players[0]!;
    const near = post(w, p.x + 150, p.y);
    const far = post(w, p.x, p.y - 330);
    const reach: number[] = [];
    p.ultCharge = 1;
    const evs = play(w, ULTS.swing.duration + 1.2, (i) => ({ ...STILL, ult: i === 0 }), (q) => reach.push(gap(q)));
    expect(Math.max(...reach)).toBeGreaterThan(BALL.lead * 0.95);
    for (let i = 1; i < reach.length; i++) expect(Math.abs(reach[i]! - reach[i - 1]!)).toBeLessThan(20);
    expect(reach.at(-1)!).toBeLessThanOrEqual(chainLength(p) + 1e-6);
    expect(near.hp).toBeLessThan(near.maxHp);
    expect(far.hp).toBeLessThan(far.maxHp);
    const end = evs.find((e) => e.t === 'ultend')!;
    expect(Math.hypot(end.x - p.x, end.y - p.y)).toBeGreaterThan(BALL.lead * 0.95);
  });

  it('can be borrowed, ball and all, and is handed back afterwards', () => {
    const w = sky('spark', 'swing');
    expect(w.players[0]!.ball).toBeNull();
    const evs = swing(w, 0.2);
    expect(evs.some((e) => e.t === 'ultend' && e.id === 'swing')).toBe(true);
    expect(w.players[0]!.ball).toBeNull();
  });
});
