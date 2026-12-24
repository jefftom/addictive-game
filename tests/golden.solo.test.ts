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
      { T: 120, t: 120, score: 23450, kills: 623, level: 12, x: 465.440621, y: -640.474167, hp: 100, enemies: 36, combo: 470, weapons: 'pulse5 arc3 orbit4', next: 0.5896309621166438 },
      { T: 'death', t: 257.4, score: 110070, kills: 2197, level: 22, x: 438.493293, y: -3665.545909, hp: 0, enemies: 55, combo: 90, weapons: 'pulse5 arc5 orbit* nova5', next: 0.7414143439382315 },
    ],
  },
  {
    name: 'seed 1001, rank 6, vanguard, workshop',
    input: { seed: 1001, rank: 6, ship: 'vanguard', workshop: { hull: 3, might: 2 } },
    checkpoints: [
      { T: 45, t: 45, score: 265, kills: 4, level: 1, x: -433.497459, y: -3581.225211, hp: 170, enemies: 140, combo: 1, weapons: 'orbit1', next: 0.7677986866328865 },
      { T: 120, t: 120, score: 26395, kills: 617, level: 10, x: 2166.567065, y: -4279.902926, hp: 170, enemies: 55, combo: 522, weapons: 'orbit3 mines1 lance3 pulse1', next: 0.10547632002271712 },
      { T: 300, t: 300, score: 202115, kills: 2934, level: 24, x: 864.075967, y: -6132.032384, hp: 128, enemies: 73, combo: 1176, weapons: 'orbit5 mines5 lance5 pulse*', next: 0.19222110649570823 },
    ],
  },
  {
    name: 'seed 2024, rank 10, phantom, revival',
    input: { seed: 2024, rank: 10, ship: 'phantom', workshop: { revival: 1, reflex: 2 } },
    checkpoints: [
      { T: 45, t: 45, score: 3045, kills: 114, level: 5, x: 1423.415625, y: -514.493781, hp: 70, enemies: 17, combo: 114, weapons: 'seeker2 arc1 lance1', next: 0.9613311791326851 },
      { T: 120, t: 120, score: 31135, kills: 648, level: 11, x: 770.252005, y: -108.551904, hp: 70, enemies: 21, combo: 648, weapons: 'seeker5 arc2 lance4', next: 0.4479181228671223 },
      { T: 'death', t: 1132.45, score: 6478230, kills: 60106, level: 86, x: 3583.98762, y: 8525.63679, hp: 0, enemies: 415, combo: 525, weapons: 'seeker5 arc5 lance5 nova*', next: 0.06376468460075557 },
    ],
  },
  {
    name: 'seed 31337, rank 8, bastion, hard mode',
    input: { seed: 31337, rank: 8, ship: 'bastion', hardMode: true },
    checkpoints: [
      { T: 45, t: 45, score: 4299, kills: 123, level: 6, x: 414.334708, y: -280.918789, hp: 120, enemies: 26, combo: 109, weapons: 'nova2 mines2 pulse1', next: 0.9545216944534332 },
      { T: 120, t: 120, score: 34984, kills: 683, level: 12, x: 499.737295, y: -1029.318464, hp: 120, enemies: 19, combo: 275, weapons: 'nova4 mines3 pulse3 lance2', next: 0.5208000657148659 },
      { T: 'death', t: 213.0833, score: 91760, kills: 1632, level: 18, x: 177.285914, y: -4488.3452, hp: 0, enemies: 35, combo: 38, weapons: 'nova5 mines4 pulse5 lance3', next: 0.8988225497305393 },
    ],
  },
  {
    name: 'seed 4242, rank 3, tempest, daily swarm',
    input: { seed: 4242, rank: 3, ship: 'tempest', daily: 'swarm' },
    checkpoints: [
      { T: 45, t: 45, score: 4630, kills: 158, level: 7, x: 497.883627, y: -226.757463, hp: 80, enemies: 45, combo: 158, weapons: 'arc5 seeker1', next: 0.44685144373215735 },
      { T: 120, t: 120, score: 60665, kills: 1183, level: 16, x: 7.079629, y: 348.55668, hp: 80, enemies: 17, combo: 1183, weapons: 'arc5 seeker* nova1 orbit1', next: 0.3553592630196363 },
      { T: 300, t: 300, score: 504165, kills: 6265, level: 33, x: -648.8558, y: -2076.987567, hp: 80, enemies: 53, combo: 5026, weapons: 'arc5 seeker* nova5 orbit*', next: 0.9172296703327447 },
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
