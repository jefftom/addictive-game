import { describe, expect, it } from 'vitest';
import { MODULE_IDS } from '../src/game/content/modules';
import { WORKSHOP, workshopCost } from '../src/game/content/workshop';
import { THINGS, buyThing, nextPage, normalizeThings, thingsForSale, type ThingId } from '../src/meta/catalogue';
import { checkAchievements } from '../src/meta/achievements';
import { affordableUpgrades, baseCores, nextWorkshopGoal, outfitted } from '../src/meta/progression';
import { rankReward } from '../src/meta/rank';
import { defaultSave, migrate, type SaveData } from '../src/meta/save';
import { WISHES } from '../src/story/catalogue';
import { resolveSpeaker } from '../src/story/director';
import { bridgeHtml } from '../src/ui/bridge';
import { catalogueHtml } from '../src/ui/catalogue';

const at = (rank: number, cores: number): SaveData => Object.assign(defaultSave(), { rank, cores });
/** Everything in the Workshop bought. */
const done = (rank: number, cores: number): SaveData => {
  const save = at(rank, cores);
  for (const d of WORKSHOP) save.workshop[d.id] = d.maxLevel;
  save.modules.owned = [...MODULE_IDS];
  return save;
};

describe('the Everything Catalogue', () => {
  it('opens a page at a time, and every page is dearer than the last', () => {
    for (let i = 1; i < THINGS.length; i++) {
      expect(THINGS[i]!.rank).toBeGreaterThan(THINGS[i - 1]!.rank);
      expect(THINGS[i]!.cost).toBeGreaterThan(THINGS[i - 1]!.cost);
    }
    expect(thingsForSale(at(1, 1e6))).toEqual([]);
    expect(thingsForSale(at(4, 0)).map((t) => t.id)).toEqual(['plant', 'mug', 'rug']);
    expect(nextPage(at(4, 0))!.id).toBe('eyes');
    expect(nextPage(at(22, 0))).toBeNull();
    expect(rankReward(14)).toContain('a new page in the catalogue: A Confetti Cannon');
    expect(rankReward(17)).not.toContain('page');
  });

  it('sells a thing once, for its price, on an open page', () => {
    const save = at(3, 300);
    expect(buyThing(save, 'rug')).toBe(false);
    expect(buyThing(save, 'mug')).toBe(true);
    expect([save.cores, save.things]).toEqual([50, ['mug']]);
    expect(buyThing(save, 'mug')).toBe(false);
    expect(buyThing(save, 'plant')).toBe(false);
    expect(checkAchievements(save, null).map((a) => a.id)).toContain('mailorder');
    save.things = THINGS.map((t) => t.id);
    expect(checkAchievements(save, null).map((a) => a.id)).toContain('furnished');
  });

  it('is kept in the save, in the order of the pages, without anything it does not know', () => {
    expect(normalizeThings(['gong', 'plant', 'plant', 'sofa', 7])).toEqual(['plant', 'gong']);
    expect(normalizeThings('plant')).toEqual([]);
    expect(migrate({ things: ['moon'] }).things).toEqual(['moon']);
    expect(migrate({}).things).toEqual([]);
  });

  it('is what cores are for once the ship has everything', () => {
    const save = at(9, 200);
    expect(outfitted(save)).toBe(false);
    expect(nextWorkshopGoal(save)!.def.name).not.toBe('The Big Mug');
    const rich = done(9, 200);
    expect(outfitted(rich)).toBe(true);
    expect(affordableUpgrades(rich)).toBe(1);
    expect(nextWorkshopGoal(rich)).toMatchObject({ def: { id: 'mug' }, missing: 50 });
    // Until then a cheap plant is no reason to light up the Workshop button.
    expect(affordableUpgrades(at(9, 0))).toBe(0);
  });

  it('shows on the bridge what has been ordered, and in the Workshop what has not', () => {
    const save = at(6, 1000);
    save.things = ['plant', 'mug'];
    const bridge = bridgeHtml(save, [], 0), shop = catalogueHtml(save, 'mug');
    for (const { id } of THINGS) expect(bridge.includes(`data-thing="${id}"`), id).toBe(save.things.includes(id));
    expect([...shop.matchAll(/data-order="(\w+)"/g)].map((m) => m[1])).toEqual(['rug', 'eyes', 'box']);
    expect(shop).toContain('The Big Mug, delivered.');
    expect(shop).toContain('Page 7 opens at rank 7.');
    const all = at(30, 0);
    all.things = THINGS.map((t) => t.id);
    expect(catalogueHtml(all)).toContain('That was the last page.');
  });

  it('gives everybody lines that fit, in their own voice', () => {
    const all = Object.values(WISHES).flatMap((w) => [w.wish, ...w.lines]);
    expect(Object.keys(WISHES)).toEqual(THINGS.map((t) => t.id));
    expect(new Set(all.map((l) => l.text)).size).toBe(all.length);
    for (const w of Object.values(WISHES)) expect(w.lines.length).toBeGreaterThan(2);
    for (const { speaker, text } of all) {
      const { id } = resolveSpeaker(speaker, 'spark');
      expect(text.length, text).toBeLessThanOrEqual(72);
      if (speaker === '@villain') expect(text).toBe(text.toUpperCase());
      if (id === 'gauge') expect(text).not.toContain('!');
      if (id === 'biscuit') expect(text).toMatch(/^Mrrp/);
      if (id === 'nocturne') expect(text).toBe(text.toLowerCase());
    }
    for (const id of ['box'] as ThingId[]) expect(WISHES[id].wish.text).toContain('Page six');
    expect(THINGS.find((t) => t.id === 'box')!.rank).toBe(6);
    expect(WISHES.organ.wish.text).toContain('PAGE TWENTY');
    expect(THINGS.find((t) => t.id === 'organ')!.rank).toBe(20);
  });
});

describe('what cores buy', () => {
  it('a first run pays for a handful of upgrades, and the whole Workshop takes many', () => {
    // About what a first run comes to: five minutes, 60,000 points, some cores picked up, two ranks and four rivals.
    const first = baseCores(60_000, 300, 1) + 30 + 55 + 70;
    const steps = WORKSHOP.flatMap((d) => Array.from({ length: d.maxLevel }, (_, l) => workshopCost(d, l))).sort((a, b) => a - b);
    let left = first, n = 0;
    while (left >= steps[n]!) left -= steps[n++]!;
    expect(n).toBeGreaterThanOrEqual(4);
    expect(n).toBeLessThanOrEqual(8);
    // A run to 10:00 with a million and a half points and a good haul.
    const good = baseCores(1_500_000, 600, 1.3) + 400;
    const total = steps.reduce((a, b) => a + b, 0);
    expect(total / good).toBeGreaterThan(10);
    expect(total / good).toBeLessThan(20);
  });
});
