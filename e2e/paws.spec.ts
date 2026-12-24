import { expect, test, type Page } from '@playwright/test';

const EIGHT = ['fish', 'loaf', 'whisker', 'roof', 'shelf', 'yarn', 'dignity', 'sun'];

async function boot(page: Page, paws: string[]): Promise<void> {
  await page.addInitScript((found) => {
    // Only on the first load: a reload must find what the game itself saved.
    if (!localStorage.getItem('shardstorm.save')) localStorage.setItem('shardstorm.save', JSON.stringify({ version: 2, tutorialDone: true, stats: { runs: 3 }, story: { introSeen: true }, paws: found }));
  }, paws);
  await page.goto('/?fx=0&seed=3');
}

test('eight prints, a cat who wants petting, and a box in the hangar that flies', async ({ page, isMobile }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const press = (sel: string) => page.locator(sel)[isMobile ? 'tap' : 'click']();
  await boot(page, EIGHT);

  await press('#screen-title [data-act="hangar"]');
  await expect(page.locator('[data-ship="carton"]')).toContainText('???');
  await expect(page.locator('[data-ship="carton"]')).toContainText('8/9');
  await expect(page.locator('#screen-hangar')).not.toContainText('Cardboard');
  await press('#screen-hangar [data-act="back"]');

  await press('#screen-title [data-act="log"]');
  await press('[data-tab="paws"]');
  await expect(page.locator('.paw-card')).toHaveCount(9);
  await expect(page.locator('.paw-card.found')).toHaveCount(8);
  await press('[data-tab="cast"]');
  await expect(page.locator('#screen-log')).not.toContainText('Captain Biscuit');
  for (let i = 0; i < 5; i++) await press('[data-act="pet"]');
  await expect(page.locator('body')).toContainText('Something has got out of its box');

  await page.reload();
  await press('#screen-title [data-act="hangar"]');
  await expect(page.locator('[data-ship="carton"]')).toContainText('Cardboard Box');
  await press('[data-ship="carton"] button');
  await press('#screen-hangar [data-act="back"]');
  await press('#screen-title [data-act="play"]');
  const world = () => page.evaluate(() => {
    const w = (window as unknown as { shardstorm: { world: { time: number; players: { ship: string; revivesUsed: number; hp: number; stats: { maxHp: number } }[] } | null } }).shardstorm.world;
    const p = w?.players[0];
    return w && p && w.time > 0.3 ? { ship: p.ship, used: p.revivesUsed, full: p.hp === p.stats.maxHp } : null;
  });
  await expect.poll(world).toEqual({ ship: 'carton', used: 0, full: true });
  await page.evaluate(() => {
    const w = (window as unknown as { shardstorm: { world: { director: { update(): void }; hurtPlayer(d: number, x: number, y: number, pid: number): void; players: { x: number; y: number; invuln: number }[] } } }).shardstorm.world;
    w.director.update = () => {};
    const p = w.players[0]!;
    p.invuln = 0;
    w.hurtPlayer(999, p.x + 5, p.y, 0);
  });
  await expect.poll(world).toEqual({ ship: 'carton', used: 1, full: true });
  expect(errors).toEqual([]);
});
