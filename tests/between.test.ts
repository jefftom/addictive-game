import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { Between } from '../src/game/between';
import { botInput, botPick } from '../src/game/bot';
import { fingerprint } from '../src/game/replay';
import { makeRunConfig } from '../src/game/runconfig';
import { applyOffer, generateOffers } from '../src/game/upgrades';
import { World } from '../src/game/world';

const DT = 1 / 60;

function pilot(cfg: Parameters<typeof makeRunConfig>[0]): { w: World; tick: () => void } {
  const w = new World(makeRunConfig(cfg)), rng = new Rng(5);
  return {
    w,
    tick: () => {
      w.update(DT, w.coop ? w.players.map((_, i) => botInput(w, rng, { skill: 1 }, i)) : botInput(w, rng, { skill: 1 }));
      while (w.hasPendingPicks()) {
        const q = w.beginPick()!, offers = generateOffers(w, 3, q.cache, q.pid);
        applyOffer(w, botPick(w, offers, rng, q.pid), q.pid);
      }
      w.events.length = 0;
    },
  };
}

/** Every number a picture could be made of. */
const all = (w: World): string =>
  JSON.stringify([w.time, w.zoom, w.dawn, w.players.map((p) => [p.x, p.y, p.dotX, p.dotY, p.ball]), w.enemies, w.projectiles, w.bullets, w.pickups, w.mines, w.hazards, w.beams, w.rings, w.mates, w.blades, w.comets.list, w.weather.list, w.engine, w.signals.active, w.party]);

describe('the picture between two ticks', () => {
  it('shows things part of the way, and puts them back', () => {
    const { w, tick } = pilot({ seed: 3 });
    for (let i = 0; i < 300; i++) tick();
    const b = new Between();
    b.mark(w);
    const from = { x: w.players[0]!.x, time: w.time }, foe = w.enemies[0]!, was = foe.y;
    w.update(DT, { mx: 1, my: 0, dash: false });
    const to = { x: w.players[0]!.x, time: w.time }, now = foe.y;
    expect(to.x).toBeGreaterThan(from.x);
    for (const k of [0, 0.25, 0.9]) {
      b.show(w, k, () => {
        expect(w.players[0]!.x).toBeCloseTo(from.x + (to.x - from.x) * k, 9);
        expect(foe.y).toBeCloseTo(was + (now - was) * k, 9);
        expect(w.time).toBeCloseTo(from.time + (to.time - from.time) * k, 9);
      });
    }
    b.show(w, 1, () => expect(w.players[0]!.x).toBe(to.x));
    expect([w.players[0]!.x, w.time, foe.y]).toEqual([to.x, to.time, now]);
  });

  it('does not slide what jumped, turned about or has only just come', () => {
    const { w } = pilot({ seed: 3 });
    const b = new Between(), p = w.players[0]!;
    const e = w.spawnEnemy('drifter', 200, 0)!;
    e.angle = 3.1;
    b.mark(w);
    p.x += 500;
    e.angle = -3.1;
    const late = w.spawnEnemy('drifter', 300, 40)!;
    b.show(w, 0.5, () => {
      expect(p.x).toBe(500);
      expect(late.x).toBe(300);
      // Through the back, not all the way round.
      expect(Math.abs(e.angle)).toBeGreaterThan(3.1);
    });
    expect(e.angle).toBe(-3.1);
    // Another world, or one that nobody is watching, is shown as it is.
    const other = new World(makeRunConfig({ seed: 4 }));
    b.show(other, 0.5, () => expect(other.time).toBe(0));
  });

  it('puts everything back even when the picture goes wrong', () => {
    const { w, tick } = pilot({ seed: 9, rank: 9 });
    for (let i = 0; i < 1200; i++) tick();
    const b = new Between();
    b.mark(w);
    tick();
    const before = all(w);
    expect(() => b.show(w, 0.4, () => { throw new Error('no ink'); })).toThrow('no ink');
    expect(all(w)).toBe(before);
  });

  it.each([
    ['a solo run with everything on board', { seed: 77, rank: 12, workshop: { hull: 4, might: 4, reach: 3, haste: 3, growth: 4 } }, 16_000],
    ['the ship with the ball', { seed: 5, ship: 'tug' as const, rank: 12, workshop: { hull: 4, might: 3 } }, 5_000],
    ['a squad', { seed: 8, rank: 9, players: [{ ship: 'spark' as const }, { ship: 'bastion' as const }, { ship: 'tug' as const }] }, 5_000],
  ])('is never noticed by the simulation: %s', (_, cfg, ticks) => {
    const seen = pilot(cfg), alone = pilot(cfg), b = new Between();
    let moved = 0;
    for (let i = 0; i < ticks && !alone.w.gameOver; i++) {
      b.mark(seen.w);
      seen.tick();
      alone.tick();
      // A few pictures now and then, as on a fast screen.
      if (i % 7 !== 0) continue;
      const at = i % 700 === 0 ? all(seen.w) : '';
      for (const k of [0.2, 0.61]) b.show(seen.w, k, () => { if (seen.w.players[0]!.x !== alone.w.players[0]!.x) moved++; });
      if (at) expect(all(seen.w)).toBe(at);
    }
    expect(moved).toBeGreaterThan(100);
    expect(fingerprint(seen.w)).toBe(fingerprint(alone.w));
    expect(all(seen.w)).toBe(all(alone.w));
  }, 120_000);
});
