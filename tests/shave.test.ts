import { describe, expect, it } from 'vitest';
import { SHAVE } from '../src/game/content/ults';
import { makeRunConfig } from '../src/game/runconfig';
import type { Bullet, ControlInput } from '../src/game/types';
import { World } from '../src/game/world';
import { missionDef } from '../src/meta/missions';
import { resultFromWorld } from '../src/meta/result';

const DT = 1 / 60;
const IDLE = { mx: 0, my: 0, dash: false } as unknown as ControlInput;

/** Flies one shot past a ship that sits still, `off` units off its centre line, and returns the shaves. */
function pass(off: number, prep: (w: World, b: Bullet) => void = () => {}, seconds = 1.2): { w: World; shaves: number; hits: number } {
  const w = new World(makeRunConfig({ seed: 4 }));
  const p = w.players[0]!;
  p.invuln = 0;
  const b: Bullet = { x: p.x - 200, y: p.y + off, vx: 400, vy: 0, r: 6, damage: 5, life: 9, grazed: false, shaved: false, dead: false };
  w.bullets.push(b);
  prep(w, b);
  let shaves = 0;
  for (let i = 0; i < seconds * 60; i++) {
    w.update(DT, IDLE);
    shaves += w.events.filter((e) => e.t === 'shave').length;
    w.events.length = 0;
  }
  return { w, shaves, hits: p.run.hitsTaken };
}

describe('close shaves', () => {
  const p = new World(makeRunConfig({ seed: 4 })).players[0]!;
  const hit = 6 + p.r * 0.75;

  it('counts a shot that only just misses, once, and no other', () => {
    expect(pass(hit + SHAVE.reach / 2)).toMatchObject({ shaves: 1, hits: 0 });
    expect(pass(-hit - 1)).toMatchObject({ shaves: 1, hits: 0 });
    expect(pass(hit + SHAVE.reach + 2)).toMatchObject({ shaves: 0, hits: 0 });
    // A hit is a hit, however close it came first.
    expect(pass(0)).toMatchObject({ shaves: 0, hits: 1 });
  });

  it('pays nothing for being untouchable or for a shot already dashed through', () => {
    const y = hit + 6;
    expect(pass(y, (w) => { w.players[0]!.invuln = 9; }).shaves).toBe(0);
    // The dash's own reward is the perfect.
    expect(pass(y, (_, b) => { b.shaved = true; }).shaves).toBe(0);
  });

  it('fills the same share of the ultimate early and late, and gives the combo time back', () => {
    for (const time of [5, 500]) {
      const { w } = pass(hit + 6, (x) => { x.time = time; x.director.update = () => {}; });
      expect(w.players[0]!.ultCharge, `${time} s`).toBeCloseTo(SHAVE.charge, 2);
    }
    const combo = (off: number): number => pass(off, (w) => { w.combo = 40; w.comboTimer = 1.1; w.director.update = () => {}; }, 0.7).w.comboTimer;
    expect(combo(hit + 6) - combo(hit + 90)).toBeCloseTo(SHAVE.combo, 5);
  });

  it('is counted for the pilot and for the mission', () => {
    const { w } = pass(hit + 6);
    expect(w.players[0]!.run.shaves).toBe(1);
    expect(missionDef('shaves_total')!.metric(resultFromWorld(w))).toBe(1);
  });
});
