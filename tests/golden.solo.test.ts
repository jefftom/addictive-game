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
 * Re-captured for the second arsenal: four new weapons, 15 relics with resonances, cache jackpots, a
 * relic limit, tuning cards, retuned blades, novas and lances, and steeper enemy hulls (Overtime most of all).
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
      { T: 45, t: 45, score: 2140, kills: 85, level: 5, x: 509.990776, y: -424.957735, hp: 100, enemies: 50, combo: 85, weapons: 'pulse3 disc1', next: 0.46943064220249653 },
      { T: 120, t: 120, score: 20908, kills: 597, level: 12, x: 427.439711, y: 1072.540287, hp: 100, enemies: 75, combo: 33, weapons: 'pulse3 disc3 nova2 orbit2', next: 0.30333540099672973 },
      { T: 'death', t: 704.1, score: 1431544, kills: 18594, level: 56, x: 1689.509801, y: 3251.144573, hp: 0, enemies: 417, combo: 86, weapons: 'pulse5 disc* nova* orbit5', next: 0.7413468998856843 },
    ],
  },
  {
    name: 'seed 1001, rank 6, vanguard, workshop',
    input: { seed: 1001, rank: 6, ship: 'vanguard', workshop: { hull: 3, might: 2 } },
    checkpoints: [
      { T: 45, t: 45, score: 305, kills: 8, level: 2, x: -2293.649179, y: -2517.161476, hp: 170, enemies: 136, combo: 2, weapons: 'orbit1', next: 0.8568533575162292 },
      { T: 120, t: 120, score: 930, kills: 42, level: 3, x: 266.092242, y: -3282.637848, hp: 190, enemies: 420, combo: 0, weapons: 'orbit1', next: 0.8001117140520364 },
      { T: 'death', t: 859.8167, score: 4038311, kills: 37451, level: 73, x: 4040.503668, y: -3373.00821, hp: 0, enemies: 362, combo: 36542, weapons: 'orbit* mines5 arc* nova5', next: 0.8299072610680014 },
    ],
  },
  {
    name: 'seed 2024, rank 10, phantom, revival',
    input: { seed: 2024, rank: 10, ship: 'phantom', workshop: { revival: 1, reflex: 2 } },
    checkpoints: [
      { T: 45, t: 45, score: 2930, kills: 108, level: 5, x: 10.648563, y: 750.089284, hp: 70, enemies: 23, combo: 108, weapons: 'seeker2 mines1 starfall1', next: 0.7505576279945672 },
      { T: 120, t: 120, score: 36950, kills: 706, level: 12, x: -94.846789, y: 119.583242, hp: 70, enemies: 18, combo: 706, weapons: 'seeker5 mines3 starfall5 arc1', next: 0.34251555404625833 },
      { T: 'death', t: 1028.5, score: 5548257, kills: 53537, level: 74, x: -4218.541012, y: -3787.148479, hp: 0, enemies: 420, combo: 203, weapons: 'seeker5 mines* starfall5 arc*', next: 0.42792884493246675 },
    ],
  },
  {
    name: 'seed 31337, rank 8, bastion, hard mode',
    input: { seed: 31337, rank: 8, ship: 'bastion', hardMode: true },
    checkpoints: [
      { T: 45, t: 45, score: 2495, kills: 71, level: 4, x: 2879.910381, y: 17.196324, hp: 120, enemies: 78, combo: 74, weapons: 'nova1 lance2 orbit1', next: 0.2453528600744903 },
      { T: 120, t: 120, score: 43580, kills: 626, level: 9, x: 5669.600719, y: -5222.798536, hp: 120, enemies: 88, combo: 632, weapons: 'nova4 lance3 orbit2', next: 0.16034548683091998 },
      { T: 'death', t: 392.6167, score: 431610, kills: 4069, level: 28, x: 8940.668298, y: -2027.167952, hp: 0, enemies: 119, combo: 189, weapons: 'nova5 lance5 orbit* buoys5', next: 0.21821607556194067 },
    ],
  },
  {
    name: 'seed 4242, rank 3, tempest, daily swarm',
    input: { seed: 4242, rank: 3, ship: 'tempest', daily: 'swarm' },
    checkpoints: [
      { T: 45, t: 45, score: 4245, kills: 152, level: 7, x: 832.914302, y: -368.129924, hp: 80, enemies: 51, combo: 152, weapons: 'arc4 seeker1 nova1', next: 0.12478033569641411 },
      { T: 120, t: 120, score: 62008, kills: 1149, level: 16, x: 845.758156, y: -284.450245, hp: 80, enemies: 47, combo: 1149, weapons: 'arc5 seeker3 nova5 orbit2', next: 0.9728481725323945 },
      { T: 300, t: 300, score: 478606, kills: 5925, level: 34, x: 2319.618777, y: -1718.429416, hp: 80, enemies: 80, combo: 3229, weapons: 'arc5 seeker* nova5 orbit5', next: 0.1194409504532814 },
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
