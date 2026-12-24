import { expect, test } from '@playwright/test';

test('a gas cloud past the first gate: explained, lit with a dash, and gone with everyone in it', async ({ page, isMobile }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Past the basic tutorial, which has the line to itself.
  await page.addInitScript(() => localStorage.setItem('shardstorm.save', JSON.stringify({ version: 2, tutorialDone: true, stats: { runs: 3 }, story: { introSeen: true } })));
  await page.goto('/?fx=0&seed=3');
  await page.locator('#screen-title [data-act="play"]')[isMobile ? 'tap' : 'click']();
  await page.waitForFunction(() => ((window as unknown as { shardstorm: { world: { time: number } | null } }).shardstorm.world?.time ?? 0) > 0.3);
  await page.evaluate(() => {
    interface Foe { spawnT: number; hp: number }
    const w = (window as unknown as { shardstorm: { world: {
      sector: number; director: { update(): void }; signals: { update(): void }; addXp(): void; nearestEnemy(): null; players: { x: number; y: number; hp: number; stats: { maxHp: number } }[];
      spawnEnemy(k: string, x: number, y: number): Foe | null; weather: { add(w: unknown, id: string, x: number, y: number): { t: number; vx: number; vy: number } };
    } } }).shardstorm.world;
    w.director.update = () => {};
    w.signals.update = () => {};
    w.addXp = () => {};
    w.nearestEnemy = () => null;
    const p = w.players[0]!;
    p.stats.maxHp = p.hp = 9999;
    for (let i = 0; i < 16; i++) {
      const e = w.spawnEnemy('drifter', p.x - 170 + (i % 4) * 14, p.y - 60 + 30 * Math.floor(i / 4));
      if (e) e.spawnT = 0;
    }
    const f = w.weather.add(w, 'gas', p.x + 60, p.y);
    f.t = 2;
    f.vx = f.vy = 0;
  });
  await expect(page.locator('body')).toContainText('DASH THROUGH THE CLOUD');
  await page.evaluate(() => { const p = (window as unknown as { shardstorm: { world: { players: { dashBuffer: number }[] } } }).shardstorm.world.players[0]!; p.dashBuffer = 0.15; });
  await expect.poll(() => page.evaluate(() => (window as unknown as { shardstorm: { world: { runStats: { bestFlash: number } } } }).shardstorm.world.runStats.bestFlash)).toBeGreaterThanOrEqual(12);
  expect(errors).toEqual([]);
});
