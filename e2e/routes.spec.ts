import { expect, test, type Page } from '@playwright/test';
import { skipIntro } from './helpers';

interface Game {
  world: {
    players: { x: number; y: number; invuln: number }[];
    xpNext: number;
    routes: { gates: { id: string; x: number; y: number }[]; t: number; active: string | null; captainDown(): void };
    hurtPlayer(raw: number, x: number, y: number): void;
  };
}

const ids = (page: Page): Promise<string[]> => page.evaluate(() => (window as unknown as { shardstorm: Game }).shardstorm.world.routes.gates.map((g) => g.id));

test('two gates open after a captain, one is flown, and the results name the route', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await skipIntro(page);
  await page.goto('/?seed=5');
  await page.locator('#screen-title [data-act="play"]').click();
  await page.waitForFunction(() => (window as unknown as { shardstorm: Game }).shardstorm.world?.players[0]);
  await page.evaluate(() => {
    const w = (window as unknown as { shardstorm: Game }).shardstorm.world;
    w.players[0]!.invuln = 60;
    w.xpNext = 1e9; // no level-up cards in the way
    w.routes.captainDown();
  });
  await expect.poll(async () => (await ids(page)).length, { timeout: 20_000 }).toBe(2);
  await page.waitForFunction(() => (window as unknown as { shardstorm: Game }).shardstorm.world.routes.t > 1);
  const id = await page.evaluate(() => {
    const w = (window as unknown as { shardstorm: Game }).shardstorm.world;
    const g = w.routes.gates[0]!;
    w.players[0]!.x = g.x;
    w.players[0]!.y = g.y;
    return g.id;
  });
  await expect.poll(() => page.evaluate(() => (window as unknown as { shardstorm: Game }).shardstorm.world.routes.active)).toBe(id);
  expect(await ids(page)).toEqual([]);
  await page.evaluate(() => {
    const w = (window as unknown as { shardstorm: Game }).shardstorm.world;
    w.players[0]!.invuln = 0;
    w.hurtPlayer(1e6, 0, 0);
  });
  await expect(page.locator('#screen-results')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.res-review')).toContainText('Route:');
  expect(errors).toEqual([]);
});
