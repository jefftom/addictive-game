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
 * Re-captured for the Lattice's specialists and understudies: Fuse Pods, Parasols, Needlers and Tether Twins
 * join the spawn table from 3:15, three alternate captains may hold the gates from rank 4, capital ships
 * have armour against damage spikes, and the bot steps off beams.
 * Re-captured for the captains' chase: a capital ship that is left behind now burns after its target. The 45 s
 * checkpoints, before any captain, stayed bit-identical.
 * Re-captured for the captains' second-half moves (gate bars, a triple charge, an inhale). Everything before a
 * captain drops below half its hull stayed bit-identical.
 * Re-captured for routes: one run flies through a gate after its last captain. The gates and their rules draw
 * from their own stream, so every run and checkpoint that never touches a gate stayed bit-identical.
 * Re-captured for Overlord Facetius, who comes at 11:00 of Overtime. Only the one run that lives that long changes,
 * and only its last line: every other checkpoint stayed bit-identical.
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
      { T: 'death', t: 216.7, score: 62053, kills: 1547, level: 18, x: 226.694912, y: 111.707782, hp: 0, enemies: 26, combo: 25, weapons: 'pulse5 disc3 nova5 orbit4', next: 0.22212928999215364 },
    ],
  },
  {
    name: 'seed 1001, rank 6, vanguard, workshop',
    input: { seed: 1001, rank: 6, ship: 'vanguard', workshop: { hull: 3, might: 2 } },
    checkpoints: [
      { T: 45, t: 45, score: 305, kills: 8, level: 2, x: -2293.649179, y: -2517.161476, hp: 170, enemies: 136, combo: 2, weapons: 'orbit1', next: 0.8568533575162292 },
      { T: 120, t: 120, score: 930, kills: 42, level: 3, x: 266.092242, y: -3282.637848, hp: 190, enemies: 420, combo: 0, weapons: 'orbit1', next: 0.8001117140520364 },
      { T: 'death', t: 309.2333, score: 66227, kills: 1953, level: 21, x: 789.19735, y: -1751.570826, hp: 0, enemies: 44, combo: 29, weapons: 'orbit4 mines3 arc4 nova5', next: 0.19431329891085625 },
    ],
  },
  {
    name: 'seed 2024, rank 10, phantom, revival',
    input: { seed: 2024, rank: 10, ship: 'phantom', workshop: { revival: 1, reflex: 2 } },
    checkpoints: [
      { T: 45, t: 45, score: 2930, kills: 108, level: 5, x: 10.648563, y: 750.089284, hp: 70, enemies: 23, combo: 108, weapons: 'seeker2 mines1 starfall1', next: 0.7505576279945672 },
      { T: 120, t: 120, score: 36950, kills: 706, level: 12, x: -94.846789, y: 119.583242, hp: 70, enemies: 18, combo: 706, weapons: 'seeker5 mines3 starfall5 arc1', next: 0.34251555404625833 },
      { T: 'death', t: 939.7833, score: 5045977, kills: 36460, level: 76, x: -1568.0525, y: 5506.913592, hp: 0, enemies: 238, combo: 502, weapons: 'seeker5 mines5 starfall* arc*', next: 0.412696679122746 },
    ],
  },
  {
    name: 'seed 31337, rank 8, bastion, hard mode',
    input: { seed: 31337, rank: 8, ship: 'bastion', hardMode: true },
    checkpoints: [
      { T: 45, t: 45, score: 2495, kills: 71, level: 4, x: 2879.910381, y: 17.196324, hp: 120, enemies: 78, combo: 74, weapons: 'nova1 lance2 orbit1', next: 0.2453528600744903 },
      { T: 120, t: 120, score: 43580, kills: 626, level: 9, x: 5669.600719, y: -5222.798536, hp: 120, enemies: 88, combo: 632, weapons: 'nova4 lance3 orbit2', next: 0.16034548683091998 },
      { T: 'death', t: 238.75, score: 146679, kills: 1745, level: 19, x: 5198.435859, y: -3884.02375, hp: 0, enemies: 67, combo: 32, weapons: 'nova5 lance5 orbit3 buoys2', next: 0.0930691291578114 },
    ],
  },
  {
    name: 'seed 4242, rank 3, tempest, daily swarm',
    input: { seed: 4242, rank: 3, ship: 'tempest', daily: 'swarm' },
    checkpoints: [
      { T: 45, t: 45, score: 4245, kills: 152, level: 7, x: 832.914302, y: -368.129924, hp: 80, enemies: 51, combo: 152, weapons: 'arc4 seeker1 nova1', next: 0.12478033569641411 },
      { T: 120, t: 120, score: 62008, kills: 1149, level: 16, x: 845.758156, y: -284.450245, hp: 80, enemies: 47, combo: 1149, weapons: 'arc5 seeker3 nova5 orbit2', next: 0.9728481725323945 },
      { T: 300, t: 300, score: 446507, kills: 5880, level: 33, x: 1753.535552, y: 968.21638, hp: 60, enemies: 122, combo: 1605, weapons: 'arc5 seeker* nova* orbit5', next: 0.40189756150357425 },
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
