import { expect, test, type Page } from '@playwright/test';
import { skipIntro } from './helpers';

type Weapon = { id: string; level: number; evolved: boolean; refits: string[]; timer: number; phase: number };
type App = {
  world: {
    pendingLevelUps: number; refreshStats(): void; addXp(): void; director: { update(): void }; enemies: unknown[];
    players: { build: { weapons: Weapon[]; passives: Record<string, number>; fusions: { id: string }[] } }[];
  };
  state: string; openLevelUp(): void; pause(): void; endRun(): void; startRun(daily: boolean): void;
};

const on = <T>(page: Page, f: (app: App) => T): Promise<T> => page.evaluate(`(${f.toString()})(window.shardstorm)`) as Promise<T>;

test('two finished weapons are offered as a fusion, which shows up in the pause guide, the log and the results', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await skipIntro(page);
  await page.goto('/?seed=77&fx=0');
  await on(page, (a) => a.startRun(false));
  await on(page, (a) => {
    const { build } = a.world.players[0]!;
    // One refit short of a Thunderhead.
    build.weapons = [
      { id: 'nova', level: 5, evolved: false, refits: ['undertow'], timer: 9, phase: 0 },
      { id: 'arc', level: 5, evolved: false, refits: ['bigfinish', 'crescendo'], timer: 9, phase: 0 },
    ];
    build.passives = { power: 5, thrusters: 5, plating: 5, nanites: 5 };
    a.world.addXp = () => {};
    a.world.director.update = () => {};
    a.world.refreshStats();
    a.pause();
  });
  const pause = page.locator('#screen-pause');
  await pause.locator('[data-evolution-toggle]').click();
  const path = pause.locator('[data-fusion="thunderhead"]');
  await expect(path).toContainText('Nova + Arc Lightning → Thunderhead');
  await expect(path).toContainText('1 refit');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  await on(page, (a) => {
    a.world.players[0]!.build.weapons[0]!.refits.push('coldfront');
    a.world.pendingLevelUps = 1;
    a.openLevelUp();
  });
  // First in the hand, whatever else was drawn.
  const card = page.locator('#screen-levelup .offer').first();
  await expect(card).toContainText('Thunderhead');
  await expect(card).toContainText('FUSION', { ignoreCase: true });
  await page.waitForTimeout(600);
  await card.click();
  await expect.poll(() => on(page, (a) => a.world.players[0]!.build.fusions.map((f) => f.id))).toEqual(['thunderhead']);
  // Nothing is given up for it.
  expect(await on(page, (a) => a.world.players[0]!.build.weapons.map((w) => w.id))).toEqual(['nova', 'arc']);
  await expect.poll(() => on(page, (a) => a.state)).toBe('playing');

  await on(page, (a) => a.endRun());
  await expect(page.locator('#screen-results')).toContainText('Thunderhead');
  expect(errors).toEqual([]);
});
