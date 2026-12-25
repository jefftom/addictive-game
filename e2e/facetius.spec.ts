import { expect, test } from '@playwright/test';

const SAVE = { version: 2, rank: 5, tutorialDone: true, story: { introSeen: true }, stats: { runs: 5, bestScore: 5000, bestTime: 620, bestCombo: 160 } };

interface Foe { kind: string; dead: boolean; hp: number; maxHp: number; state: number; stateT: number; spawnT: number; heat: number; poem: { t: number; heckles: number } | null }
interface Pilot { x: number; y: number; invuln: number; dashT: number; stats: { maxHp: number }; hp: number }
interface Game {
  save: { achievements: Record<string, unknown>; settings: { crown: boolean } };
  renderer: { settings: { crown: boolean } };
  world: {
    time: number; boss: Foe | null; enemies: Foe[]; players: Pilot[]; runStats: { sulks: number };
    director: { bossIdx: number };
    addXp(v: number): void;
    damageEnemy(e: Foe, dmg: number, crit: boolean, dx: number, dy: number, knock: number): void;
  };
}

test('the Overlord comes in Overtime, reads, sulks when heckled, and leaves his crown', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((save) => {
    if (!localStorage.getItem('shardstorm.save')) localStorage.setItem('shardstorm.save', JSON.stringify(save));
  }, SAVE);
  await page.goto('/?seed=5');
  await page.locator('#screen-title [data-act="settings"]').click();
  await expect(page.locator('#set-trail')).toBeVisible();
  await expect(page.locator('#set-crown')).toHaveCount(0);
  await page.locator('#screen-settings [data-act="back"]').click();
  await page.locator('#screen-title [data-act="play"]').click();
  await page.waitForFunction(() => (window as unknown as { shardstorm: Game }).shardstorm.world?.time > 0.5);

  // Skip to one second before he is due; the gatekeepers have been and gone.
  await page.evaluate(() => {
    const { world: w } = (window as unknown as { shardstorm: Game }).shardstorm;
    w.director.bossIdx = 3;
    // What the light at 10:00 brings home would open a level-up first.
    w.addXp = () => {};
    w.time = 659;
    for (const p of w.players) p.stats.maxHp = p.hp = 1e7;
  });
  const cashOn = page.locator('#screen-victory [data-act="continue"]');
  await cashOn.click();
  await page.waitForFunction(() => (window as unknown as { shardstorm: Game }).shardstorm.world.boss?.kind === 'facetius');

  // He reads; a pilot who is always dashing breaks it up.
  await page.waitForFunction(() => {
    const { world: w } = (window as unknown as { shardstorm: Game }).shardstorm;
    for (const e of w.enemies) if (e.kind !== 'facetius') e.dead = true;
    const f = w.boss!;
    f.hp = f.maxHp;
    if (f.state === 0) f.stateT = 0;
    for (const p of w.players) p.dashT = 0.2;
    return w.runStats.sulks > 0;
  }, null, { timeout: 60_000 });

  // His crown is yours at once.
  await page.evaluate(() => {
    const { world: w } = (window as unknown as { shardstorm: Game }).shardstorm;
    w.boss!.hp = 1;
    w.boss!.heat = 0;
    w.damageEnemy(w.boss!, 50, false, 0, 1, 0);
  });
  await page.waitForFunction(() => (window as unknown as { shardstorm: Game }).shardstorm.renderer.settings.crown);
  await page.evaluate(() => {
    const { world: w } = (window as unknown as { shardstorm: Game }).shardstorm;
    for (const p of w.players) {
      p.invuln = 0;
      p.dashT = 0;
      p.hp = 0.001;
    }
  });
  await page.waitForFunction(() => !!(window as unknown as { shardstorm: Game }).shardstorm.save.achievements.facetius, null, { timeout: 60_000 });
  await page.reload();
  await expect(page.locator('#screen-title')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { shardstorm: Game }).shardstorm.renderer.settings.crown)).toBe(true);
  await page.locator('#screen-title [data-act="settings"]').click();
  await page.locator('#set-crown').uncheck();
  expect(await page.evaluate(() => (window as unknown as { shardstorm: Game }).shardstorm.renderer.settings.crown)).toBe(false);
  expect(errors).toEqual([]);
});
