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
      { T: 120, t: 120, score: 27554, kills: 656, level: 11, x: 803.830904, y: 435.52776, hp: 100, enemies: 24, combo: 485, weapons: 'pulse3 disc5 nova2 orbit1', next: 0.059853302547708154 },
      { T: 'death', t: 681.8333, score: 980956, kills: 13604, level: 49, x: 1201.268071, y: 1119.343021, hp: 0, enemies: 168, combo: 45, weapons: 'pulse5 nova5 arc5 orbit5 disc*', next: 0.1388702727854252 },
    ],
  },
  {
    name: 'seed 1001, rank 6, vanguard, workshop',
    input: { seed: 1001, rank: 6, ship: 'vanguard', workshop: { hull: 3, might: 2 } },
    checkpoints: [
      { T: 45, t: 45, score: 305, kills: 8, level: 2, x: -2293.649179, y: -2517.161476, hp: 170, enemies: 136, combo: 2, weapons: 'orbit1', next: 0.8568533575162292 },
      { T: 120, t: 120, score: 28008, kills: 625, level: 8, x: -3103.483768, y: -4387.354811, hp: 210, enemies: 62, combo: 25, weapons: 'orbit2 mines1 lance1 arc1', next: 0.9864601804874837 },
      { T: 'death', t: 876.0167, score: 4152709, kills: 32270, level: 74, x: -1372.545597, y: -6077.255975, hp: 0, enemies: 417, combo: 190, weapons: 'orbit5 mines* lance5 arc*', next: 0.6572760418057442 },
    ],
  },
  {
    name: 'seed 2024, rank 10, phantom, revival',
    input: { seed: 2024, rank: 10, ship: 'phantom', workshop: { revival: 1, reflex: 2 } },
    checkpoints: [
      { T: 45, t: 45, score: 2930, kills: 108, level: 5, x: 10.648563, y: 750.089284, hp: 70, enemies: 23, combo: 108, weapons: 'seeker2 mines1 starfall1', next: 0.7505576279945672 },
      { T: 120, t: 120, score: 37438, kills: 708, level: 12, x: -1597.455025, y: 920.825488, hp: 70, enemies: 16, combo: 708, weapons: 'seeker5 mines2 starfall5 wake2', next: 0.971367625053972 },
      { T: 'death', t: 1264.9667, score: 7732969, kills: 66735, level: 94, x: 708.254159, y: -1138.294827, hp: 0, enemies: 420, combo: 1017, weapons: 'seeker5 mines5 starfall* wake* disc5', next: 0.8189131633844227 },
    ],
  },
  {
    name: 'seed 31337, rank 8, bastion, hard mode',
    input: { seed: 31337, rank: 8, ship: 'bastion', hardMode: true },
    checkpoints: [
      { T: 45, t: 45, score: 2495, kills: 71, level: 4, x: 2879.910381, y: 17.196324, hp: 120, enemies: 78, combo: 74, weapons: 'nova1 lance2 orbit1', next: 0.2453528600744903 },
      { T: 120, t: 120, score: 54336, kills: 682, level: 12, x: 571.82242, y: 624.08271, hp: 120, enemies: 38, combo: 688, weapons: 'nova5 lance3 orbit3 seeker2', next: 0.978904296644032 },
      { T: 'death', t: 309.8, score: 271213, kills: 2907, level: 23, x: 2408.862856, y: -672.075978, hp: 0, enemies: 135, combo: 61, weapons: 'nova5 lance5 orbit5 seeker3', next: 0.7425969443283975 },
    ],
  },
  {
    name: 'seed 4242, rank 3, tempest, daily swarm',
    input: { seed: 4242, rank: 3, ship: 'tempest', daily: 'swarm' },
    checkpoints: [
      { T: 45, t: 45, score: 5045, kills: 171, level: 7, x: -334.790253, y: 271.930952, hp: 80, enemies: 32, combo: 171, weapons: 'arc5 disc1', next: 0.17881159391254187 },
      { T: 120, t: 120, score: 62995, kills: 1166, level: 17, x: -173.688006, y: -341.694731, hp: 80, enemies: 34, combo: 1166, weapons: 'arc5 disc3 nova4 pulse2', next: 0.9906817723531276 },
      { T: 300, t: 300, score: 480864, kills: 5932, level: 34, x: -3543.965674, y: 690.584711, hp: 80, enemies: 54, combo: 3682, weapons: 'disc* nova* arc5 pulse5 orbit4', next: 0.23057472659274936 },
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
