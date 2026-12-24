import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { botInput, botResolvePending } from '../src/game/bot';
import { makeRunConfig, type RunConfigInput } from '../src/game/runconfig';
import { applyOffer } from '../src/game/upgrades';
import { World } from '../src/game/world';

/**
 * Solo golden master. Captured on commit 18b7adc, before the co-op refactor.
 * Re-captured on commit 2980d33 after moving the sim to deterministic math (src/core/dmath.ts)
 * so runs are identical on every CPU architecture.
 * Re-captured for the ship ultimates: the bot now fires them, which changes every run after the
 * first full meter (with the bot's ultimates switched off, the previous values still matched).
 * Re-captured for elite affixes and mid-run signals. The 45 s checkpoints (before the first elite
 * and the first signal) stayed bit-identical; everything after them changes on purpose.
 * Solo play must stay bit-for-bit identical, so these values must never change
 * unless a deliberate gameplay change is made (and then re-captured on purpose,
 * see `capture` below).
 */

const DT = 1 / 60;

interface Checkpoint {
  T: number | 'death';
  t: number;
  score: number;
  kills: number;
  level: number;
  x: number;
  y: number;
  hp: number;
  enemies: number;
  combo: number;
  weapons: string;
  next: number;
}

interface Case {
  name: string;
  input: RunConfigInput;
  checkpoints: Checkpoint[];
}

const CASES: Case[] = [
  {
    name: 'seed 77, rank 1',
    input: { seed: 77, rank: 1 },
    checkpoints: [
      { T: 45, t: 45, score: 2395, kills: 94, level: 5, x: 449.371294, y: -320.430724, hp: 100, enemies: 41, combo: 94, weapons: 'pulse3 arc1', next: 0.4707469723653048 },
      { T: 120, t: 120, score: 25074, kills: 639, level: 12, x: -1125.729677, y: 328.624699, hp: 100, enemies: 37, combo: 165, weapons: 'pulse4 arc3 orbit2', next: 0.7761568995192647 },
      { T: 'death', t: 506.3333, score: 638929, kills: 9233, level: 39, x: 1062.960738, y: -2400.110385, hp: 0, enemies: 170, combo: 88, weapons: 'pulse5 arc* orbit* nova5', next: 0.22171299485489726 },
    ],
  },
  {
    name: 'seed 1001, rank 6, vanguard, workshop',
    input: { seed: 1001, rank: 6, ship: 'vanguard', workshop: { hull: 3, might: 2 } },
    checkpoints: [
      { T: 45, t: 45, score: 265, kills: 4, level: 1, x: -433.497459, y: -3581.225211, hp: 170, enemies: 140, combo: 1, weapons: 'orbit1', next: 0.7677986866328865 },
      { T: 120, t: 120, score: 715, kills: 17, level: 2, x: 349.524, y: -2034.872386, hp: 170, enemies: 420, combo: 0, weapons: 'orbit1', next: 0.25450349412858486 },
      { T: 'death', t: 283.9333, score: 63652, kills: 1567, level: 15, x: 1288.543792, y: -2302.489442, hp: 0, enemies: 73, combo: 42, weapons: 'orbit4 mines3 arc1 lance1', next: 0.2108260071836412 },
    ],
  },
  {
    name: 'seed 2024, rank 10, phantom, revival',
    input: { seed: 2024, rank: 10, ship: 'phantom', workshop: { revival: 1, reflex: 2 } },
    checkpoints: [
      { T: 45, t: 45, score: 3045, kills: 114, level: 5, x: 1423.415625, y: -514.493781, hp: 70, enemies: 17, combo: 114, weapons: 'seeker2 arc1 lance1', next: 0.9613311791326851 },
      { T: 120, t: 120, score: 35992, kills: 708, level: 13, x: 1836.49465, y: 1262.44447, hp: 70, enemies: 14, combo: 708, weapons: 'seeker* arc3 lance3 pulse1', next: 0.6810618499293923 },
      { T: 'death', t: 724.1667, score: 2260141, kills: 21329, level: 54, x: 5318.030587, y: -2297.561301, hp: 0, enemies: 214, combo: 414, weapons: 'seeker* arc5 lance5 pulse*', next: 0.6568932177033275 },
    ],
  },
  {
    name: 'seed 31337, rank 8, bastion, hard mode',
    input: { seed: 31337, rank: 8, ship: 'bastion', hardMode: true },
    checkpoints: [
      { T: 45, t: 45, score: 4299, kills: 123, level: 6, x: 414.334708, y: -280.918789, hp: 120, enemies: 26, combo: 109, weapons: 'nova2 mines2 pulse1', next: 0.9545216944534332 },
      { T: 120, t: 120, score: 56636, kills: 687, level: 13, x: -1462.859818, y: -442.653519, hp: 120, enemies: 30, combo: 676, weapons: 'nova4 mines3 pulse2 seeker3', next: 0.4718698284123093 },
      { T: 'death', t: 888.4667, score: 6949801, kills: 45800, level: 70, x: -2132.424916, y: -2936.239534, hp: 0, enemies: 301, combo: 1475, weapons: 'nova5 mines* pulse* seeker5', next: 0.38711878890171647 },
    ],
  },
  {
    name: 'seed 4242, rank 3, tempest, daily swarm',
    input: { seed: 4242, rank: 3, ship: 'tempest', daily: 'swarm' },
    checkpoints: [
      { T: 45, t: 45, score: 4630, kills: 158, level: 7, x: 497.883627, y: -226.757463, hp: 80, enemies: 45, combo: 158, weapons: 'arc5 seeker1', next: 0.44685144373215735 },
      { T: 120, t: 120, score: 64398, kills: 1180, level: 15, x: 3199.251623, y: 67.922837, hp: 80, enemies: 20, combo: 1180, weapons: 'arc5 seeker* nova1 orbit1', next: 0.05640617571771145 },
      { T: 300, t: 300, score: 495864, kills: 6054, level: 37, x: -2782.366442, y: -1907.259852, hp: 60, enemies: 205, combo: 6054, weapons: 'arc5 seeker* nova5 orbit5', next: 0.12685258872807026 },
    ],
  },
];

const r6 = (v: number): number => Number(v.toFixed(6));

type Observed = Omit<Checkpoint, 'T' | 't'>;

/**
 * Plays `c` with the bot and calls `at` at each checkpoint time (or at the
 * death of the run); `at` returns false to stop early.
 */
function play(c: Case, at: (cp: Checkpoint, w: World, got: Observed) => boolean | void): void {
  const w = new World(makeRunConfig(c.input));
  const rng = new Rng(c.input.seed ^ 0xabcdef);
  for (const cp of c.checkpoints) {
    const end = cp.T === 'death' ? Infinity : cp.T;
    while (!w.gameOver && w.time < end - 1e-9) {
      w.update(DT, botInput(w, rng, { skill: 0.6 }));
      botResolvePending(w, rng, (o) => applyOffer(w, o));
      w.events.length = 0;
    }
    const p = w.player;
    const got: Observed = {
      score: w.score,
      kills: w.runStats.kills,
      level: w.level,
      x: r6(p.x),
      y: r6(p.y),
      hp: r6(p.hp),
      enemies: w.enemies.length,
      combo: w.combo,
      weapons: w.build.weapons.map((wp) => `${wp.id}${wp.evolved ? '*' : wp.level}`).join(' '),
      next: w.rng.next(),
    };
    if (at(cp, w, got) === false) return;
  }
}

/**
 * Re-capture on purpose (never to make a failing run pass by accident):
 *   GOLDEN_CAPTURE=1 npx vitest run tests/golden.solo.test.ts
 * prints every case's `checkpoints` in this file's format, to paste above.
 * A run that dies before a timed checkpoint is recorded as `T: 'death'`.
 */
function capture(c: Case): string {
  const lines: string[] = [];
  play(c, (cp, w, got) => {
    const T = w.gameOver ? `'death'` : String(cp.T);
    const t = Number(w.time.toFixed(4));
    const fields = Object.entries(got).map(([k, v]) => `${k}: ${typeof v === 'string' ? `'${v}'` : String(v)}`);
    lines.push(`      { T: ${T}, t: ${t}, ${fields.join(', ')} },`);
    return !w.gameOver;
  });
  return `    name: '${c.name}',\n    checkpoints: [\n${lines.join('\n')}\n    ],`;
}

if (process.env.GOLDEN_CAPTURE) {
  describe('solo golden master (capture mode)', () => {
    it('prints the checkpoints', () => {
      console.log(CASES.map(capture).join('\n\n'));
    }, 300_000);
  });
} else {
  describe('solo golden master (must stay bit-for-bit identical)', () => {
    for (const c of CASES) {
      it(c.name, () => {
        play(c, (cp, w, got) => {
          const { T: _T, t, ...want } = cp;
          expect(got, `${c.name} @ ${String(cp.T)}`).toEqual(want);
          expect(w.time).toBeCloseTo(t, 3);
          if (cp.T === 'death') expect(w.gameOver).toBe(true);
        });
      });
    }
  });
}
