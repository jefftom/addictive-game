import { describe, expect, it } from 'vitest';
import { deepCopy } from '../src/core/copy';
import { Rng } from '../src/core/rng';
import { botInput, botPick } from '../src/game/bot';
import { Replay, RunLog, fingerprint } from '../src/game/replay';
import { makeRunConfig, type RunConfigInput } from '../src/game/runconfig';
import { applyOffer, canJettison, generateOffers, jettison } from '../src/game/upgrades';
import { World } from '../src/game/world';

/** Flies a run the way the app does, with rerolls, jettisons and a window that changes size. */
function fly(input: RunConfigInput, seconds: number): { w: World; log: RunLog } {
  const cfg = makeRunConfig(input);
  const w = new World(cfg, { bestScore: 5000 });
  const log = new RunLog(cfg, { bestScore: 5000 });
  const rng = new Rng(input.seed ^ 0xabc);
  const view = (halfW: number, halfH: number): void => {
    w.viewHalfW = halfW;
    w.viewHalfH = halfH;
    log.act({ t: 'view', halfW, halfH });
  };
  view(640, 360);
  while (w.time < seconds && !w.gameOver) {
    if (log.ticks === 3000) view(300, 610);
    log.tick(w, w.coop ? w.players.map((_, pid) => botInput(w, rng, { skill: 0.9 }, pid)) : botInput(w, rng, { skill: 0.9 }));
    w.events.length = 0;
    while (w.hasPendingPicks()) {
      log.act({ t: 'open' });
      const r = w.beginPick();
      if (!r) break;
      let offers = generateOffers(w, 3, r.cache, r.pid);
      const p = w.players[r.pid]!;
      if (p.rerolls > 0 && rng.chance(0.3)) {
        log.act({ t: 'reroll' });
        p.rerolls--;
        offers = generateOffers(w, 3, r.cache, r.pid);
      }
      const i = offers.findIndex(canJettison);
      if (p.jettisons > 0 && i >= 0) {
        log.act({ t: 'toss', i });
        offers = jettison(w, offers, i, r.cache, r.pid) ?? offers;
      }
      const take = offers.indexOf(botPick(w, offers, rng, r.pid));
      log.act({ t: 'take', i: take });
      applyOffer(w, offers[take]!, r.pid);
    }
  }
  return { w, log };
}

const RUNS: [string, RunConfigInput, number][] = [
  ['solo, with captains and Overtime', { seed: 77, rank: 9, workshop: { hull: 3, might: 3, reach: 3, haste: 2, growth: 3, airlock: 2 } }, 700],
  ['a wrecking ball in tow', { seed: 12, rank: 6, ship: 'tug' }, 200],
  ["Captains' Row", { seed: 21, rank: 8, workshop: { hull: 3, might: 3, reach: 3 }, house: ['row'] }, 150],
  ['a squad of three', { seed: 5, rank: 6, players: [{ ship: 'spark' }, { ship: 'bastion' }, { ship: 'phantom' }] }, 260],
];

describe('a run put away and taken out again', () => {
  for (const [name, input, seconds] of RUNS) {
    it(`goes on as if nothing had happened: ${name}`, () => {
      const { w, log } = fly(input, Math.min(seconds, 200));
      const packed = log.pack(w);
      const again = RunLog.unpack(packed);
      expect(again.cfg).toEqual(log.cfg);
      const back = new Replay(again);
      while (!back.done) back.step();
      back.settle();
      expect(back.ok).toBe(true);
      expect(fingerprint(back.world)).toBe(fingerprint(w));
      // The same hands from here on give the same storm, and the recording is one whole run.
      const a = new Rng(9), b = new Rng(9);
      for (let i = 0; i < 1500 && !w.gameOver && !w.hasPendingPicks(); i++) {
        log.tick(w, w.players.map((_, pid) => botInput(w, a, { skill: 0.9 }, pid)));
        again.tick(back.world, back.world.players.map((_, pid) => botInput(back.world, b, { skill: 0.9 }, pid)));
        w.events.length = back.world.events.length = 0;
      }
      expect(back.world.time).toBeGreaterThan(Math.min(seconds, 200) - 1);
      expect(fingerprint(back.world)).toBe(fingerprint(w));
      again.close(back.world);
      const whole = new Replay(again);
      while (!whole.done) whole.step();
      expect(whole.ok).toBe(true);
    }, 60000);
  }

  it('deals the same cards again when it was left in the middle of a pick', () => {
    const cfg = makeRunConfig({ seed: 31, rank: 8 });
    const fresh = new World(cfg), tape = new RunLog(cfg);
    const rng = new Rng(4);
    while (!fresh.hasPendingPicks()) tape.tick(fresh, botInput(fresh, rng, { skill: 0.9 }));
    const deal = (on: World, to: RunLog): string[] => {
      to.act({ t: 'open' });
      const r = on.beginPick()!;
      return generateOffers(on, 3, r.cache, r.pid).map((o) => JSON.stringify(o));
    };
    const before = deal(fresh, tape);
    const again = RunLog.unpack(tape.pack(fresh));
    expect(again.acts).toEqual([]);
    const back = new Replay(again);
    while (!back.done) back.step();
    back.settle();
    expect(back.world.hasPendingPicks()).toBe(true);
    expect(deal(back.world, again)).toEqual(before);
  });

  it('keeps a whole run in a small space, even off a thumb that never rests', () => {
    const cfg = makeRunConfig({ seed: 3 });
    const w = new World(cfg), log = new RunLog(cfg);
    w.update = () => {};
    for (let i = 0; i < 36_000; i++) log.tick(w, { mx: Math.cos(i / 40), my: Math.sin(i / 33), dash: i % 50 === 0 });
    expect(log.pack(w).length).toBeLessThan(260_000);
  });

  it('does not take just anything for a run', () => {
    for (const bad of ['', '{}', 'null', '{"cfg":{"players":[]},"ticks":0,"tracks":[]}']) expect(() => RunLog.unpack(bad)).toThrow();
  });
});

describe('replay', () => {
  for (const [name, input, seconds] of RUNS) {
    it(`plays the same run again: ${name}`, () => {
      const { w, log } = fly(input, seconds);
      // Long enough to have wired two weapons together, so that is replayed as well.
      if (seconds > 600) expect(w.players[0]!.build.fusions.length).toBeGreaterThan(0);
      const again = new Replay(log);
      while (!again.done) again.step();
      expect(again.ok).toBe(true);
      expect(fingerprint(again.world)).toBe(fingerprint(w));
      expect(again.world.runStats).toEqual(w.runStats);
      expect(again.world.players.map((p) => p.build)).toEqual(w.players.map((p) => p.build));
    }, 60000);

    it(`a fork from any moment ends where the original does: ${name}`, () => {
      const { log } = fly(input, Math.min(seconds, 420));
      const main = new Replay(log);
      const forks: Replay[] = [];
      while (!main.done) {
        if (main.tick % 2900 === 1500) forks.push(main.fork());
        main.step();
        main.world.events.length = 0;
      }
      expect(forks.length).toBeGreaterThan(2);
      for (const f of forks) {
        while (!f.done) {
          f.step();
          f.world.events.length = 0;
        }
        expect(f.ok).toBe(true);
        expect(fingerprint(f.world)).toBe(fingerprint(main.world));
      }
    }, 60000);
  }

  it('notices when the recording is not of this run', () => {
    const { log } = fly({ seed: 9 }, 40);
    const other = new RunLog(makeRunConfig({ seed: 10 }), {});
    for (const e of log.acts) other.acts.push(e);
    other.checks.push(...log.checks);
    other.ticks = log.ticks;
    const r = new Replay(other);
    while (!r.done) r.step();
    expect(r.ok).toBe(false);
  });
});

describe('deepCopy', () => {
  it('keeps prototypes, cycles, shared references and collections, and lets go of the original', () => {
    class Node {
      next: Node | null = null;
      tags = new Set(['a']);
      size = new Map([['x', { n: 1 }]]);
      grid = new Float64Array([1, 2]);
    }
    const a = new Node();
    const b = new Node();
    a.next = b;
    b.next = a;
    const c = deepCopy({ a, again: a });
    expect(c.a).toBeInstanceOf(Node);
    expect(c.again).toBe(c.a);
    expect(c.a.next!.next).toBe(c.a);
    a.tags.add('b');
    a.size.get('x')!.n = 9;
    a.grid[0] = 9;
    expect([...c.a.tags]).toEqual(['a']);
    expect(c.a.size.get('x')).toEqual({ n: 1 });
    expect(c.a.grid[0]).toBe(1);
  });
});
