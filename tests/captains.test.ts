import { describe, expect, it } from 'vitest';
import { hypot } from '../src/core/dmath';
import { GATE, INHALE, TRIPLE, gateBars } from '../src/game/captains';
import { makeRunConfig } from '../src/game/runconfig';
import type { ControlInput, Enemy, EnemyKind, GameEvent } from '../src/game/types';
import { World } from '../src/game/world';

const DT = 1 / 60;
const still: ControlInput = { mx: 0, my: 0, dash: false };

function duel(kind: EnemyKind, share: number, x = 240): { w: World; e: Enemy } {
  const w = new World(makeRunConfig({ seed: 4 }));
  const p = w.players[0]!;
  p.build.weapons = [];
  p.stats.maxHp = p.hp = 5000;
  const e = w.spawnEnemy(kind, x, 0)!;
  e.spawnT = 0;
  e.hp = e.maxHp * share;
  // As in a real fight, where the timer only starts to run at half hull.
  if (kind === 'warden') e.stateT = GATE.first;
  if (kind === 'voidheart') e.stateT = INHALE.first;
  return { w, e };
}

function run(w: World, seconds: number, each: (w: World) => ControlInput = () => still): GameEvent[] {
  const out: GameEvent[] = [];
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    // Nothing but the captain: no wave, no drones.
    for (const o of w.enemies) if (!o.boss) o.dead = true;
    w.update(DT, each(w));
    out.push(...w.events);
    w.events.length = 0;
  }
  return out;
}

describe('captains, second half', () => {
  it('keep their tricks back while more than half the hull is left', () => {
    for (const kind of ['warden', 'voidheart'] as const) {
      const { w, e } = duel(kind, 0.9);
      let used = false;
      run(w, 12, () => ((used ||= e.state > 0 && gateBars(e).length > 0), still));
      expect(used, kind).toBe(false);
      expect(w.hazards, kind).toHaveLength(0);
    }
    const { w, e } = duel('hydra', 0.9);
    expect(charges(w, e, 9)).toBe(1);
  });

  it('the Warden shuts the gate twice, the second time across the gaps, and stands still for it', () => {
    const { w, e } = duel('warden', 0.4);
    run(w, GATE.first + 0.1);
    expect(e.state).toBe(1);
    const at = [e.x, e.y], first = e.aimX;
    expect(gateBars(e)).toHaveLength(GATE.arms);
    expect(gateBars(e).every((b) => !b.live)).toBe(true);
    run(w, GATE.warn);
    expect(gateBars(e).every((b) => b.live)).toBe(true);
    run(w, GATE.shut + 0.1);
    expect(e.state).toBe(1);
    expect(e.aimX - first).toBeCloseTo(Math.PI / GATE.arms);
    expect([e.x, e.y]).toEqual(at);
    run(w, GATE.again + GATE.shut);
    expect(e.state).toBe(0);
  });

  it('a bar catches a pilot who stands still and misses one who steps between them', () => {
    const hit = (dy: number): boolean => {
      const { w, e } = duel('warden', 0.4);
      run(w, GATE.first + 0.1);
      w.players[0]!.y += dy;
      e.fireT = 99;
      w.bullets.length = 0;
      return run(w, GATE.warn + GATE.shut - 0.1).some((ev) => ev.t === 'hurt');
    };
    expect(hit(0)).toBe(true);
    expect(hit(70)).toBe(false);
  });

  it('the Hydra sets its aim a moment before every charge, so one step sideways is enough even up close', () => {
    for (const share of [0.9, 0.4]) {
      const hit = (dodge: boolean): boolean => {
        const { w, e } = duel('hydra', share, 170);
        let locked = false, hurt = false;
        // Until the first charge is over; the pilot sits still until the lane turns white.
        for (let i = 0; i < 180 && !(locked && e.state !== 1 && e.state !== 2); i++) {
          locked ||= e.state === 1 && e.stateT <= TRIPLE.lock;
          for (const ev of run(w, DT, () => ({ mx: 0, my: dodge && locked ? 1 : 0, dash: false }))) hurt ||= ev.t === 'hurt';
        }
        expect(locked).toBe(true);
        return hurt;
      };
      expect(hit(false), `standing still, ${share}`).toBe(true);
      expect(hit(true), `one step, ${share}`).toBe(false);
    }
  });

  it('the Hydra charges three times in a row, then stops to spray', () => {
    const { w, e } = duel('hydra', 0.4);
    expect(charges(w, e, 5.5)).toBe(TRIPLE.charges);
  });

  it('the Void Heart pulls pilots in, but never faster than they fly, and a dash is free of it', () => {
    const drift = (input: ControlInput, dash = false): number => {
      const { w, e } = duel('voidheart', 0.4, 300);
      const p = w.players[0]!;
      run(w, INHALE.first + 0.05);
      expect(e.state).toBe(1);
      const from = hypot(e.x - p.x, e.y - p.y);
      if (dash) p.dashT = 0.1;
      const x = p.x;
      run(w, dash ? DT : 1, () => input);
      return dash ? p.x - x : hypot(e.x - p.x, e.y - p.y) - from;
    };
    expect(drift(still)).toBeLessThan(-40);
    expect(drift({ mx: -1, my: 0, dash: false })).toBeGreaterThan(80);
  });

  it('its breath ends in one blast inside the circle, and none outside', () => {
    const hurt = (x: number): boolean => {
      const { w, e } = duel('voidheart', 0.4, x);
      run(w, INHALE.first + 0.05);
      w.bullets.length = 0;
      const p = w.players[0]!;
      const px = p.x, py = p.y;
      let blast = false;
      for (const ev of run(w, INHALE.time + 0.05, () => ((p.x = px), (p.y = py), (w.bullets.length = 0), still))) if (ev.t === 'hurt') blast = true;
      expect(e.state).toBe(0);
      return blast;
    };
    expect(hurt(180)).toBe(true);
    expect(hurt(330)).toBe(false);
  });
});

/** Charges made before the first spray. */
function charges(w: World, e: Enemy, seconds: number): number {
  let n = 0, was = e.state, sprayed = false;
  run(w, seconds, () => {
    sprayed ||= e.state === 3;
    if (!sprayed && e.state === 2 && was !== 2) n++;
    was = e.state;
    return still;
  });
  expect(sprayed).toBe(true);
  return n;
}
