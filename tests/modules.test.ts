import { describe, expect, it } from 'vitest';
import { MODULES, MODULE_BAYS, MODULE_IDS } from '../src/game/content/modules';
import { OPEN_SPACE } from '../src/game/content/routes';
import { WEAPON_IDS } from '../src/game/content/weapons';
import { makeRunConfig, makeTrialConfig } from '../src/game/runconfig';
import type { ModuleId } from '../src/game/types';
import { generateOffers } from '../src/game/upgrades';
import { World } from '../src/game/world';
import { checkAchievements } from '../src/meta/achievements';
import { BAY_RANKS, buyModule, modulesForSale, normalizeModules, toggleModule } from '../src/meta/modules';
import { affordableUpgrades, nextWorkshopGoal } from '../src/meta/progression';
import { resultFromWorld } from '../src/meta/result';
import { defaultSave, migrate } from '../src/meta/save';

const fly = (modules: ModuleId[], over: Partial<Parameters<typeof makeRunConfig>[0]> = {}): World =>
  new World(makeRunConfig({ seed: 21, rank: 10, modules, ...over }));

const rich = (rank: number) => Object.assign(defaultSave(), { rank, cores: 100_000 });

describe('modules in a run', () => {
  const plain = fly([]);

  it('change nothing when none is fitted', () => {
    expect(plain.routes.mods).toBe(OPEN_SPACE);
    expect(plain.mounts).toBe(4);
    expect(plain.hasPendingPicks()).toBe(false);
  });

  it('every one gives something and takes something', () => {
    for (const id of MODULE_IDS) {
      const { pay, price, tune, mods, mounts, levels, caches } = MODULES[id];
      expect(pay && price, id).toBeTruthy();
      expect(tune ?? mods ?? mounts ?? levels ?? caches, id).toBeDefined();
    }
  });

  it('percentages count the whole build', () => {
    const w = fly(['canopy']);
    expect(w.players[0]!.stats.maxHp).toBe(Math.round(plain.players[0]!.stats.maxHp * 0.65));
    expect(w.players[0]!.hp).toBe(w.players[0]!.stats.maxHp);
    w.players[0]!.build.passives = { plating: 3 };
    w.refreshStats(0);
    const p = fly([]);
    p.players[0]!.build.passives = { plating: 3 };
    p.refreshStats(0);
    expect(w.players[0]!.stats.maxHp).toBe(Math.round(p.players[0]!.stats.maxHp * 0.65));
  });

  it('two work together, and with a route on top', () => {
    const w = fly(['salvage', 'speaker']);
    expect(w.routes.mods).toMatchObject({ hull: 1.15, pace: 1.15, xp: 1.15, score: 1 });
    w.routes.active = 'yard';
    expect(w.routes.mods.hull).toBeCloseTo(1.15 * 1.25, 9);
    expect(w.routes.mods.cores).toBe(3);
    w.routes.captainDown();
    expect(w.routes.mods.hull).toBe(1.15);
  });

  it('Big Breakfast launches with three upgrades, Lucky Shelf with a cache for every pilot', () => {
    const w = fly(['breakfast']);
    expect(w.level).toBe(4);
    let picks = 0;
    while (w.beginPick()) picks++;
    expect(picks).toBe(3);
    const squad = fly(['shelf'], { players: [{ ship: 'spark' }, { ship: 'tempest' }] });
    expect([squad.beginPick(), squad.beginPick(), squad.beginPick()]).toEqual([{ pid: 0, cache: true }, { pid: 1, cache: true }, null]);
  });

  it('Two Big Guns never offers a third weapon', () => {
    const w = fly(['guns']);
    w.addWeapon(WEAPON_IDS.find((id) => id !== w.players[0]!.build.weapons[0]!.id)!, 0);
    for (let i = 0; i < 60; i++) {
      expect(generateOffers(w, 3, false, 0).some((o) => o.kind === 'weapon' && o.isNew)).toBe(false);
    }
  });

  it('Loaded Dice leaves nothing to reroll or jettison', () => {
    const p = fly(['dice']).players[0]!;
    expect([p.rerolls, p.jettisons]).toEqual([0, 0]);
    expect(p.stats.crit).toBeCloseTo(plain.players[0]!.stats.crit + 0.1, 9);
  });

  it('stay home in the Daily Run and in Trials, and never exceed the bays', () => {
    expect(makeRunConfig({ seed: 1, modules: ['guns'], daily: 'blitz' }).modules).toEqual([]);
    expect(makeTrialConfig('duel').modules).toEqual([]);
    expect(makeRunConfig({ seed: 1, modules: [...MODULE_IDS] }).modules).toHaveLength(MODULE_BAYS);
  });
});

describe('module bays', () => {
  it('open at two ranks, and nothing is for sale before the first', () => {
    const s = rich(BAY_RANKS[0] - 1);
    expect(modulesForSale(s)).toEqual([]);
    expect(buyModule(s, 'tank')).toBe(false);
    s.rank = BAY_RANKS[0];
    expect(buyModule(s, 'tank')).toBe(true);
    expect(s.cores).toBe(100_000 - MODULES.tank.cost);
    expect(s.modules).toEqual({ owned: ['tank'], fitted: ['tank'] });
    expect(buyModule(s, 'tank')).toBe(false);
  });

  it('a full bay makes room for the next part, oldest out first', () => {
    const s = rich(BAY_RANKS[1]);
    for (const id of ['tank', 'canopy', 'ram'] as const) buyModule(s, id);
    expect(s.modules.fitted).toEqual(['tank', 'canopy']);
    toggleModule(s, 'ram');
    expect(s.modules.fitted).toEqual(['canopy', 'ram']);
    toggleModule(s, 'canopy');
    expect(s.modules.fitted).toEqual(['ram']);
    expect(toggleModule(s, 'dice')).toBe(false);
  });

  it('counts in the Workshop badge and the next goal', () => {
    const s = rich(BAY_RANKS[0]);
    const before = affordableUpgrades(s);
    buyModule(s, 'tank');
    expect(affordableUpgrades(s)).toBe(before - 1);
    s.workshop = Object.fromEntries(['hull', 'might', 'reach', 'haste', 'growth', 'greed', 'reflex', 'recovery', 'armor', 'reroll', 'airlock', 'revival'].map((id) => [id, 9]));
    s.cores = 500;
    expect(nextWorkshopGoal(s)).toMatchObject({ def: { id: 'grabby' }, missing: MODULES.grabby.cost - 500 });
  });

  it('old and damaged saves load', () => {
    expect(migrate({ version: 2, rank: 9 }).modules).toEqual({ owned: [], fitted: [] });
    const raw = { owned: ['ram', 'nope', 'ram', 'tank'], fitted: ['tank', 'dice', 'ram'] };
    expect(normalizeModules(raw, 9)).toEqual({ owned: ['ram', 'tank'], fitted: ['tank', 'ram'] });
    expect(normalizeModules(raw, 5).fitted).toEqual(['tank']);
    expect(normalizeModules('junk', 9)).toEqual({ owned: [], fitted: [] });
  });

  it('achievements: a win with both bays full, and the whole shelf', () => {
    const s = rich(BAY_RANKS[1]);
    const w = fly(['tank', 'ram']);
    w.victory = true;
    const got = checkAchievements(s, resultFromWorld(w)).map((a) => a.id);
    expect(got).toContain('warranty');
    expect(got).not.toContain('showroom');
    for (const id of MODULE_IDS) buyModule(s, id);
    expect(checkAchievements(s, null).map((a) => a.id)).toContain('showroom');
  });
});
