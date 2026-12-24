import { expect, test } from '@playwright/test';

/** The parts of the band this test looks at. */
interface Band {
  playing: boolean;
  wanted: { song: string; tier: number; hurt: boolean };
  muffled: boolean;
  restart: boolean;
}
interface Game {
  state: string;
  audio: { music: Band | null };
  world: {
    time: number; combo: number; comboTimer: number; boss: { hp: number; maxHp: number } | null; director: { update(): void };
    addXp(n: number): void; players: { x: number; y: number; hp: number; ultCharge: number; stats: { maxHp: number } }[];
    spawnEnemy(k: string, x: number, y: number): { hp: number; maxHp: number } | null;
  };
}

test('the band follows the run: players join with the combo, a captain changes the song, cards put it under water', async ({ page, isMobile }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('shardstorm.save', JSON.stringify({ version: 2, tutorialDone: true, stats: { runs: 3 }, story: { introSeen: true } })));
  await page.goto('/?fx=0&seed=3');
  const band = () => page.evaluate(() => {
    const m = (window as unknown as { shardstorm: Game }).shardstorm.audio.music;
    return m && { ...m.wanted, under: m.muffled };
  });
  await page.locator('#screen-title [data-act="play"]')[isMobile ? 'tap' : 'click']();
  await expect.poll(band).toEqual({ song: 'whorl', tier: 0, hurt: false, under: false });

  await page.evaluate(() => {
    const w = (window as unknown as { shardstorm: Game }).shardstorm.world;
    w.director.update = () => {};
    const p = w.players[0]!;
    p.stats.maxHp = p.hp = 99999;
    w.combo = 160;
    w.comboTimer = 60;
  });
  await expect.poll(band).toMatchObject({ song: 'whorl', tier: 4 });

  await page.evaluate(() => {
    const w = (window as unknown as { shardstorm: Game }).shardstorm.world;
    const p = w.players[0]!;
    const e = w.spawnEnemy('warden', p.x + 500, p.y)!;
    e.hp = e.maxHp = 1e7;
  });
  await expect.poll(band).toMatchObject({ song: 'gate', hurt: false });
  await page.evaluate(() => { const b = (window as unknown as { shardstorm: Game }).shardstorm.world.boss!; b.hp = b.maxHp * 0.4; });
  await expect.poll(band).toMatchObject({ song: 'gate', hurt: true });

  await page.evaluate(() => (window as unknown as { shardstorm: Game }).shardstorm.world.addXp(7));
  await expect.poll(band).toMatchObject({ song: 'gate', under: true });
  await page.locator('[data-pick]').first()[isMobile ? 'tap' : 'click']();
  await expect.poll(() => page.evaluate(() => (window as unknown as { shardstorm: Game }).shardstorm.state)).not.toBe('levelup');
  await expect.poll(band).toMatchObject({ song: 'gate', under: false });
  expect(errors).toEqual([]);
});
