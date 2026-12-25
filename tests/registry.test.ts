import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { NOUNS, WORDS, shipName } from '../src/game/content/names';
import { PASSIVE_IDS } from '../src/game/content/passives';
import { WEAPONS, WEAPON_IDS } from '../src/game/content/weapons';
import { makeRunConfig } from '../src/game/runconfig';
import type { PassiveId, ShipName } from '../src/game/types';
import { applyOffer, christen } from '../src/game/upgrades';
import { World } from '../src/game/world';
import { applyHouse } from '../src/meta/house';
import { applyRun } from '../src/meta/progression';
import { NAME_CORES, REGISTRY_SIZE, applyNames, freeName, nameRecipe, nameState, registered } from '../src/meta/registry';
import { resultFromWorld, type RunResult } from '../src/meta/result';
import { runCard } from '../src/meta/runcard';
import { defaultSave, migrate } from '../src/meta/save';
import { HULL_NOUNS, HULL_WORDS, hullLine } from '../src/story/hull';
import { hullPauseHtml, nameUnlocks, registryHtml } from '../src/ui/registry';

const toaster: ShipName = { weapon: 'arc', passive: 'nanites' };
const run = (over: Partial<RunResult> = {}): RunResult => ({
  score: 20_000, time: 200, level: 9, kills: 300, elites: 1, bossesKilled: [], dashKills: 5, perfects: 1, gems: 200, maxCombo: 200, evolutions: 1,
  coresCollected: 0, hitsTaken: 3, longestNoHit: 30, maxWeapons: 3, victory: false, daily: false, ship: 'spark', hard: false, coreGain: 1, ...over,
});

/** A world whose pilots hold these passives and a weapon ready to evolve. */
function ready(passives: Partial<Record<PassiveId, number>>, pilots = 1): World {
  const w = new World(makeRunConfig({ seed: 4, players: Array.from({ length: pilots }, () => ({ ship: 'spark' as const })) }));
  for (const p of w.players) {
    p.build.weapons = [{ ...p.build.weapons[0]!, id: 'arc', level: 5 }, { ...p.build.weapons[0]!, id: 'nova', level: 5 }];
    p.build.passives = { ...passives };
  }
  return w;
}

describe('the name on the hull', () => {
  it('comes from the first weapon to evolve and the strongest passive at that moment, and stays', () => {
    const w = ready({ crit: 1, nanites: 3, power: 3 });
    expect(resultFromWorld(w).names).toBeUndefined();
    applyOffer(w, { kind: 'evolve', id: 'arc' });
    // Two on the same level: the one that was picked first.
    expect(w.players[0]!.run.name).toEqual(toaster);
    w.players[0]!.build.passives.magnet = 5;
    applyOffer(w, { kind: 'evolve', id: 'nova' });
    expect(resultFromWorld(w).names).toEqual([toaster]);
    expect(shipName(toaster)).toBe('The Self-Cleaning Toaster');
  });

  it('belongs to one pilot of a squad', () => {
    const w = ready({ velocity: 2 }, 2);
    applyOffer(w, { kind: 'evolve', id: 'nova' }, 1);
    expect(resultFromWorld(w).names).toEqual([null, { weapon: 'nova', passive: 'velocity' }]);
  });

  it('every one of them can be had, no two are alike, and all of them fit on a phone', () => {
    const all = WEAPON_IDS.flatMap((weapon) => PASSIVE_IDS.map((passive) => shipName({ weapon, passive })));
    expect(new Set(all).size).toBe(REGISTRY_SIZE);
    for (const n of all) expect(n.length, n).toBeLessThanOrEqual(36);
    for (const weapon of WEAPON_IDS) {
      const { evolvesWith } = WEAPONS[weapon];
      // The partner has to be aboard, but another passive may well be the stronger one.
      for (const passive of PASSIVE_IDS) expect(christen({ passives: { [evolvesWith]: 1, [passive]: 2 } }, weapon)).toEqual({ weapon, passive });
    }
    expect(Object.keys(NOUNS).sort()).toEqual([...WEAPON_IDS].sort());
    expect(Object.keys(WORDS).sort()).toEqual([...PASSIVE_IDS].sort());
  });

  it('somebody aboard has something to say about it', () => {
    const said = new Set(Array.from({ length: 200 }, (_, i) => hullLine(toaster, new Rng(i)).text));
    expect([...said].sort()).toEqual([...HULL_NOUNS.arc, ...HULL_WORDS.nanites].map((l) => l.text).sort());
  });
});

describe('the registry', () => {
  it('pays for a new name once, and once more for the first win with it', () => {
    const save = defaultSave();
    const sum = applyRun(save, run({ names: [toaster] }), new Rng(1));
    expect(sum.names).toEqual([{ name: toaster, first: true, gold: false }]);
    expect(sum.rewards).toContainEqual({ label: 'A new name on the hull', amount: NAME_CORES });
    expect(nameState(save, toaster)).toBe(1);
    expect(applyRun(save, run({ names: [toaster] }), new Rng(1)).rewards.some((r) => /name/.test(r.label))).toBe(false);
    const won = applyRun(save, run({ names: [toaster], victory: true }), new Rng(1));
    expect(won.rewards).toContainEqual({ label: 'First win under that name', amount: NAME_CORES });
    expect(nameState(save, toaster)).toBe(2);
    // Losing with it afterwards takes nothing away.
    applyRun(save, run({ names: [toaster] }), new Rng(1));
    expect(nameState(save, toaster)).toBe(2);
    expect(applyRun(save, run(), new Rng(1)).names).toEqual([]);
  });

  it('a whole squad signs in, and two of the same count once', () => {
    const save = defaultSave();
    const names = applyNames(save, [toaster, null, toaster, { weapon: 'nova', passive: 'crit' }], true);
    expect(names.map((n) => [n.first, n.gold])).toEqual([[true, true], [false, false], [true, true]]);
    expect(registered(save)).toBe(2);
  });

  it('a Coffee Break counts; a run with a twist has a name, but nobody writes it down', () => {
    const save = defaultSave();
    const twist = applyHouse(save, run({ names: [toaster], house: ['dark'] }));
    expect(twist.names).toEqual([{ name: toaster, first: false, gold: false }]);
    expect(registered(save)).toBe(0);
    expect(applyHouse(save, run({ names: [toaster], house: ['coffee'] })).rewards).toContainEqual({ label: 'A new name on the hull', amount: NAME_CORES });
    expect(registered(save)).toBe(1);
  });

  it('suggests a free name that can be had today, and another one after the next run', () => {
    const save = defaultSave();
    const seen = new Set<string>();
    for (let i = 0; i < 6; i++) {
      const n = freeName(save)!;
      expect(WEAPONS[n.weapon].unlockRank).toBeLessThanOrEqual(save.rank);
      seen.add(shipName(n));
      save.stats.runs++;
    }
    expect(seen.size).toBe(6);
    for (const weapon of WEAPON_IDS) for (const passive of PASSIVE_IDS) applyNames(save, [{ weapon, passive }], false);
    expect(freeName(save)).toBeNull();
    expect(registryHtml(save)).toContain('out of paint');
  });

  it('survives a save, and drops what it does not know', () => {
    const save = defaultSave();
    applyNames(save, [toaster], true);
    const raw = JSON.parse(JSON.stringify(save));
    Object.assign(raw.registry, { 'arc.nonsense': 1, 'nova.crit': 7, 'constructor': 1 });
    expect(migrate(raw).registry).toEqual({ 'arc.nanites': 2 });
    expect(migrate({ ...raw, registry: 'all' }).registry).toEqual({});
  });
});

describe('where it is written', () => {
  it('the pause menu says it, or what it would be as things stand', () => {
    expect(hullPauseHtml({ name: toaster }, 'crit')).toContain('The Self-Cleaning Toaster');
    expect(hullPauseHtml({ name: null }, 'crit')).toContain('The Nitpicking …');
    expect(hullPauseHtml({ name: null }, null)).toBe('');
  });

  it('the results screen has news only when there is some', () => {
    const save = defaultSave();
    const first = applyNames(save, [toaster], false);
    expect(nameUnlocks(first, save)).toContain(`The Self-Cleaning Toaster · 1 of ${REGISTRY_SIZE}`);
    expect(nameUnlocks(applyNames(save, [toaster], false), save)).toBe('');
    expect(nameUnlocks(applyNames(save, [toaster], true), save)).toContain('FIRST WIN');
  });

  it('the registry keeps the weapon half to itself until it has flown, and says how to get each one', () => {
    const save = defaultSave();
    applyNames(save, [toaster], false);
    const html = registryHtml(save);
    expect(html).toContain('Toaster');
    expect(html).not.toContain('Garden Gnome</h3>');
    expect(html).toContain(nameRecipe({ weapon: 'buoys', passive: 'crit' }));
  });

  it('the run card carries it', () => {
    expect(runCard(run({ names: [toaster] }), [])).toContain('Glimmer of Hope · The Self-Cleaning Toaster');
    expect(runCard(run(), []).split('\n').at(-1)).toBe('Glimmer of Hope');
  });
});
