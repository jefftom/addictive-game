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
 * Re-captured for refits: maxed weapons are offered new parts, tuning cards come in three sizes and hulls thicken from 5:30.
 * With no refit offered and the old hulls, every checkpoint stayed bit-identical but the end of one run, which takes sized tuning cards.
 * Re-captured for close shaves: a near miss charges the ultimate and holds the combo. With both rewards set to
 * zero, every run and checkpoint stayed bit-identical.
 * Re-captured for stray comets, which drift by from 1:00 and which the bot dashes into. They draw from their own stream: with none
 * coming, every run and checkpoint stayed bit-identical.
 * Re-captured for local weather: gas, sinkholes and lightning in the sectors past the first gate. It draws from its own
 * stream: with a clear sky everywhere, every run and checkpoint stayed bit-identical.
 * Re-captured for weapon fusions: two finished weapons of a pair are offered as one, which frees a mount. With no fusion on offer,
 * every run and checkpoint stayed bit-identical.
 * Re-captured for the Hydra's aim, which is now set a quarter of a second before each charge. With the aim following the pilot to
 * the end, as before, every run and checkpoint stayed bit-identical.
 * Re-captured for Engine overboard: a lone pilot's first defeat throws the engine clear and gives a few seconds to
 * catch it. With that switched off (engineSpent from the start) every previous value still matched, and every
 * checkpoint before a run's first defeat stayed bit-identical.
 * Re-captured for the evolution moment: a weapon that evolves, or a fusion, throws the aliens close by clear and clears their
 * shots (unveil.ts). Without the shove every previous value still matched, and every checkpoint before a run's first
 * evolution stayed bit-identical.
 * Re-captured for the light that breaks at 10:00 (dawn.ts): it clears the arena, and for its two seconds nobody is hurt and nothing
 * new arrives. Without it every previous value still matched; with it only the ends of the two runs that live past 10:00 change.
 * Re-captured for cards worth picking: Halo Saw has a second ring, Phoenix Wake jumps from enemy to enemy, Velocity Coil is not dealt
 * to a ship that would not feel it (which changes the deal of every run without a weapon for it), and hits double every three
 * minutes from 15:00 on.
 * Re-captured for the parades of the first forty seconds (parade.ts), which draw from their own stream. With none coming, every
 * previous value still matched.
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
      { T: 45, t: 45, score: 3945, kills: 121, level: 5, x: -559.08516, y: 763.139954, hp: 100, enemies: 46, combo: 121, weapons: 'pulse3 disc1', next: 0.6213937641587108 },
      { T: 120, t: 120, score: 35530, kills: 628, level: 13, x: -2503.225234, y: 413.086278, hp: 100, enemies: 80, combo: 628, weapons: 'pulse4 disc5 nova2', next: 0.559919428313151 },
      { T: 'death', t: 555.4833, score: 1710165, kills: 12929, level: 50, x: -5609.237425, y: 1195.04868, hp: 0, enemies: 112, combo: 62, weapons: 'pulse5 nova5 arc* orbit5 disc*', next: 0.9908860714640468 },
    ],
  },
  {
    name: 'seed 1001, rank 6, vanguard, workshop',
    input: { seed: 1001, rank: 6, ship: 'vanguard', workshop: { hull: 3, might: 2 } },
    checkpoints: [
      { T: 45, t: 45, score: 295, kills: 7, level: 2, x: -1315.883157, y: -2360.811686, hp: 170, enemies: 145, combo: 1, weapons: 'orbit1', next: 0.5367528698407114 },
      { T: 120, t: 120, score: 16365, kills: 543, level: 11, x: 575.02017, y: -4781.626613, hp: 170, enemies: 99, combo: 273, weapons: 'orbit3 mines1 disc1 seeker1', next: 0.816033264156431 },
      { T: 'death', t: 381.8333, score: 160838, kills: 3287, level: 25, x: -2645.561834, y: -6638.576977, hp: 0, enemies: 90, combo: 44, weapons: 'orbit5 mines4 disc5 seeker5', next: 0.38806673884391785 },
    ],
  },
  {
    name: 'seed 2024, rank 10, phantom, revival',
    input: { seed: 2024, rank: 10, ship: 'phantom', workshop: { revival: 1, reflex: 2 } },
    checkpoints: [
      { T: 45, t: 45, score: 4865, kills: 130, level: 6, x: 909.808233, y: -140.050911, hp: 70, enemies: 30, combo: 130, weapons: 'seeker2 mines1 starfall2', next: 0.6483557438477874 },
      { T: 120, t: 120, score: 38835, kills: 727, level: 13, x: 1438.721766, y: -718.823602, hp: 70, enemies: 24, combo: 727, weapons: 'seeker5 mines3 starfall4 pulse2', next: 0.02520318957976997 },
      { T: 'death', t: 679.9, score: 1758202, kills: 16137, level: 50, x: 827.510135, y: -2218.707163, hp: 0, enemies: 66, combo: 3075, weapons: 'seeker* mines5 starfall5 pulse5 lance5 arc5', next: 0.8132137616630644 },
    ],
  },
  {
    name: 'seed 31337, rank 8, bastion, hard mode',
    input: { seed: 31337, rank: 8, ship: 'bastion', hardMode: true },
    checkpoints: [
      { T: 45, t: 45, score: 5706, kills: 133, level: 5, x: 2441.08158, y: 439.972013, hp: 120, enemies: 33, combo: 136, weapons: 'nova1 lance2 orbit2', next: 0.21759900823235512 },
      { T: 120, t: 120, score: 42108, kills: 611, level: 9, x: 2305.729086, y: 5688.729875, hp: 120, enemies: 122, combo: 614, weapons: 'nova1 lance4 orbit3 wake1', next: 0.97826595348306 },
      { T: 'death', t: 251.9167, score: 160210, kills: 1902, level: 20, x: 898.382212, y: 5363.087788, hp: 0, enemies: 42, combo: 37, weapons: 'nova5 lance5 orbit4 wake4', next: 0.7503254292532802 },
    ],
  },
  {
    name: 'seed 4242, rank 3, tempest, daily swarm',
    input: { seed: 4242, rank: 3, ship: 'tempest', daily: 'swarm' },
    checkpoints: [
      { T: 45, t: 45, score: 7115, kills: 209, level: 8, x: -2316.812477, y: 149.95298, hp: 80, enemies: 15, combo: 209, weapons: 'arc5 disc1 seeker1', next: 0.6616369732655585 },
      { T: 120, t: 120, score: 65000, kills: 1184, level: 17, x: -1042.282454, y: 988.531788, hp: 80, enemies: 35, combo: 1184, weapons: 'arc5 disc4 seeker* orbit1', next: 0.3600975361187011 },
      { T: 300, t: 300, score: 502996, kills: 6024, level: 34, x: -554.158215, y: 5190.109942, hp: 60, enemies: 31, combo: 3224, weapons: 'arc5 seeker* orbit5 disc*', next: 0.11761993472464383 },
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
