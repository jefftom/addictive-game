import { expect, test, type Page } from '@playwright/test';
import { skipIntro } from './helpers';

type Weapon = { id: string; level: number; evolved: boolean; refits: string[]; timer: number; phase: number };
type App = {
  world: { pendingLevelUps: number; enemies: unknown[]; refreshStats(): void; players: { build: { weapons: Weapon[]; passives: Record<string, number> } }[] };
  state: string; openLevelUp(): void; pause(): void; endRun(): void; startRun(daily: boolean): void;
};

const on = <T>(page: Page, f: (app: App) => T): Promise<T> => page.evaluate(`(${f.toString()})(window.shardstorm)`) as Promise<T>;

test('a maxed weapon is offered refits, which show up in the pause guide, the log and the results', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await skipIntro(page);
  await page.goto('/?seed=77');
  await on(page, (a) => a.startRun(false));
  await on(page, (a) => {
    const { build } = a.world.players[0]!;
    // Nothing else left to take: four weapons at the top, four maxed passives that evolve none of them.
    build.weapons = ['pulse', 'orbit', 'nova', 'arc'].map((id) => ({ id, level: 5, evolved: true, refits: id === 'pulse' ? ['rearguard'] : ['x', 'x'], timer: 9, phase: 0 }));
    build.weapons.slice(1).forEach((w) => { w.refits = { orbit: ['outerring', 'swatter'], nova: ['undertow', 'coldfront'], arc: ['bigfinish', 'crescendo'] }[w.id]!; });
    build.passives = { power: 5, thrusters: 5, plating: 5, nanites: 5 };
    a.world.refreshStats();
    a.world.pendingLevelUps = 1;
    a.openLevelUp();
  });
  const card = page.locator('#screen-levelup .offer', { hasText: 'Bank Shot' });
  await expect(card).toContainText('REFIT 2 OF 2', { ignoreCase: true });
  await expect(card).toContainText('Photon Storm');
  await page.waitForTimeout(600);
  await card.click();
  await expect.poll(() => on(page, (a) => a.world.players[0]!.build.weapons[0]!.refits)).toEqual(['rearguard', 'bankshot']);
  await expect.poll(() => on(page, (a) => a.state)).toBe('playing');

  await on(page, (a) => a.pause());
  const pause = page.locator('#screen-pause');
  await pause.locator('[data-evolution-toggle]').click();
  await expect(pause.locator('[data-evolution="pulse"]')).toContainText('A spent bolt bounces to one more enemy');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  await on(page, (a) => a.endRun());
  await expect(page.locator('#screen-results')).toContainText('Bank Shot');
  expect(errors).toEqual([]);
});
