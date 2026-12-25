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
      { T: 45, t: 45, score: 5505, kills: 145, level: 6, x: -646.342148, y: -773.934035, hp: 100, enemies: 22, combo: 145, weapons: 'pulse3 disc1', next: 0.8585794290993363 },
      { T: 120, t: 120, score: 36197, kills: 644, level: 13, x: -1256.751765, y: 1771.783556, hp: 100, enemies: 64, combo: 644, weapons: 'pulse4 disc* orbit1', next: 0.568412755150348 },
      { T: 'death', t: 715.6833, score: 3107119, kills: 20147, level: 56, x: -3285.614527, y: 9985.946924, hp: 0, enemies: 420, combo: 168, weapons: 'pulse5 orbit* disc* nova* arc5', next: 0.27386190253309906 },
    ],
  },
  {
    name: 'seed 1001, rank 6, vanguard, workshop',
    input: { seed: 1001, rank: 6, ship: 'vanguard', workshop: { hull: 3, might: 2 } },
    checkpoints: [
      { T: 45, t: 45, score: 295, kills: 7, level: 2, x: -1324.671748, y: -2364.508474, hp: 170, enemies: 144, combo: 1, weapons: 'orbit1', next: 0.5949218499008566 },
      { T: 120, t: 120, score: 28545, kills: 629, level: 10, x: -297.286842, y: -1926.23246, hp: 170, enemies: 46, combo: 602, weapons: 'orbit3 mines2 lance1 buoys3', next: 0.4990750583820045 },
      { T: 'death', t: 723.8333, score: 2162428, kills: 18571, level: 55, x: -1772.87914, y: -1265.495241, hp: 0, enemies: 388, combo: 184, weapons: 'orbit5 mines5 lance5 buoys5', next: 0.6544880853034556 },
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
      { T: 45, t: 45, score: 6420, kills: 129, level: 6, x: 1137.869789, y: 1626.438033, hp: 120, enemies: 46, combo: 135, weapons: 'nova1 lance2 orbit3', next: 0.09445104422047734 },
      { T: 120, t: 120, score: 61725, kills: 722, level: 13, x: 3051.444708, y: 3591.160111, hp: 120, enemies: 26, combo: 731, weapons: 'nova3 lance3 orbit4 seeker2', next: 0.766189266461879 },
      { T: 'death', t: 571, score: 1424263, kills: 10287, level: 47, x: 3468.197826, y: 848.824932, hp: 0, enemies: 262, combo: 399, weapons: 'nova5 lance5 orbit* seeker*', next: 0.5304384164046496 },
    ],
  },
  {
    name: 'seed 4242, rank 3, tempest, daily swarm',
    input: { seed: 4242, rank: 3, ship: 'tempest', daily: 'swarm' },
    checkpoints: [
      { T: 45, t: 45, score: 6435, kills: 186, level: 8, x: -1688.512014, y: 235.89463, hp: 80, enemies: 42, combo: 186, weapons: 'arc5 disc1 seeker1', next: 0.9089840329252183 },
      { T: 120, t: 120, score: 64668, kills: 1196, level: 17, x: -2941.015351, y: 489.885917, hp: 80, enemies: 27, combo: 713, weapons: 'arc5 disc3 seeker4 pulse3', next: 0.14091575797647238 },
      { T: 300, t: 300, score: 501528, kills: 6039, level: 34, x: -6179.695838, y: 4406.632568, hp: 80, enemies: 54, combo: 4544, weapons: 'arc* disc* pulse5 seeker*', next: 0.2124338299036026 },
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
