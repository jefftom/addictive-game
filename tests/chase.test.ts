import { describe, expect, it } from 'vitest';
import { hypot } from '../src/core/dmath';
import { CHASE } from '../src/game/enemyai';
import { makeRunConfig } from '../src/game/runconfig';
import type { EnemyKind } from '../src/game/types';
import { LOOM } from '../src/game/understudies';
import { World } from '../src/game/world';

const CAPTAINS: EnemyKind[] = ['warden', 'hydra', 'voidheart', 'loom', 'magpie', 'metronome'];

/** Flies straight away from a captain for `seconds` and returns how far behind it ends up. */
function flee(kind: EnemyKind, seconds: number, start = 300): number {
  const w = new World(makeRunConfig({ seed: 3 }));
  const p = w.players[0]!;
  const e = w.spawnEnemy(kind, -start, 0)!;
  e.spawnT = 0;
  for (let i = 0; i < seconds * 60; i++) {
    p.invuln = 1;
    w.update(1 / 60, { mx: 1, my: 0, dash: false });
    w.events.length = 0;
  }
  expect(e.dead).toBe(false);
  return hypot(e.x - p.x, e.y - p.y);
}

describe('captains give chase', () => {
  it('no captain can be flown away from', () => {
    for (const kind of CAPTAINS) expect(flee(kind, 20), kind).toBeLessThan(CHASE.far);
  });

  it('one left far behind comes back', () => {
    expect(flee('voidheart', 20, 1800)).toBeLessThan(CHASE.far + 40);
  });

  it('the burn starts outside the longest arm, so a sweep is never dragged onto the pilot', () => {
    expect(CHASE.near).toBeGreaterThanOrEqual(LOOM.reach);
  });

  it('up close a captain keeps its own slow pace', () => {
    const w = new World(makeRunConfig({ seed: 3 }));
    const e = w.spawnEnemy('warden', CHASE.near - 60, 0)!;
    e.spawnT = 0;
    w.players[0]!.invuln = 9;
    const from = e.x;
    for (let i = 0; i < 30; i++) w.update(1 / 60, { mx: 0, my: 0, dash: false });
    expect(from - e.x).toBeLessThan(e.speed);
  });
});
