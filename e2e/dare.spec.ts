import { expect, test, type Page } from '@playwright/test';
import { skipIntro } from './helpers';

type App = {
  state: string; endRun(): void;
  chase: { tape: { at: number[] } };
  reelPaint: string | null;
  save: { mastery: Record<string, number>; loadout: { paint: Record<string, string> } };
  world: { time: number; score: number; cfg: { seed: number; ship: string; storm: number }; players: { invuln: number }[] } | null;
};
const on = <T>(page: Page, f: (a: App) => T): Promise<T> => page.evaluate(`(${f.toString()})(window.shardstorm)`) as Promise<T>;
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('shardstorm.save')!));
/** Seed 4275878552, the Already Gone, Storm Level 4, 123,456 points in 7:42. */
const CODE = 'SHD-A2K_ty6mCOsAAAAEQRgCUBzgAAAeJALyFK01T9SVTV1Z9x3vheP5npGubhwnMdZ4Pq_T_o';

async function open(page: Page, query = '', runs = 0): Promise<void> {
  await skipIntro(page, runs);
  await page.addInitScript(() => {
    // The message is read back from here: the test browsers do not all have a clipboard or a share sheet.
    Object.defineProperty(navigator, 'share', { value: undefined });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t: string) => { (window as unknown as { copied: string }).copied = t; } } });
    if (!localStorage.getItem('shardstorm.save')) localStorage.setItem('shardstorm.save', JSON.stringify({ version: 2, tutorialDone: true, story: { introSeen: true } }));
  });
  await page.goto(`/${query}`);
}
const copied = (page: Page) => page.evaluate(() => (window as unknown as { copied: string }).copied);

test('a dare opens from its link, is flown in the same storm, beaten and sent back', async ({ page }) => {
  await open(page, `?dare=${CODE}`);
  const dare = page.locator('#screen-dare');
  await expect(dare).toBeVisible();
  await expect(dare).toContainText('123,456');
  expect(new URL(page.url()).search).toBe('');
  expect(await dare.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  await dare.locator('[data-act="accept"]').click();
  await expect.poll(() => on(page, (a) => a.state)).toBe('playing');
  expect(await on(page, (a) => [a.world!.cfg.seed, a.world!.cfg.ship, a.world!.cfg.storm])).toEqual([4275878552, 'tempest', 4]);

  // Giving up early books a try and nothing else.
  await on(page, (a) => { a.world!.players[0]!.invuln = 1e9; });
  await page.locator('#pause-btn').click();
  await expect(page.locator('#screen-pause')).toContainText('123,456 to beat');
  await page.locator('#screen-pause [data-act="quit"]').click();
  const end = page.locator('#screen-trialend');
  await expect(end).toContainText('The dare stands');
  await page.waitForTimeout(600);
  await end.locator('[data-act="retry"]').click();
  await expect.poll(() => on(page, (a) => a.state)).toBe('playing');

  await on(page, (a) => { a.world!.players[0]!.invuln = 1e9; a.world!.time = 200; a.world!.score = 200_000; });
  await expect.poll(() => on(page, (a) => a.chase.tape.at.length)).toBe(20);
  await on(page, (a) => {
    a.save.mastery.tempest = 1e6;
    a.save.loadout.paint.tempest = 'ace';
    a.endRun();
  });
  await expect(end).toContainText('Dare beaten!');
  // Flown in the ship as it left the yard, and so are the highlights.
  expect(await on(page, (a) => a.reelPaint)).toBeNull();
  await page.waitForTimeout(600);
  await end.locator('[data-act="dare-back"]').click();
  await expect(end).toContainText('Copied');
  const text = await copied(page);
  expect(text).toContain('Dare beaten! Now beat 200,');
  expect(text).toMatch(/\/\?dare=SHD-A/);

  const save = await saved(page);
  expect(save.dares).toHaveLength(1);
  expect(save.dares[0].tries).toBe(2);
  expect([save.stats.runs, save.stats.bestScore, save.history.length, save.board.best]).toEqual([0, 0, 0, 0]);
  expect(save.cores).toBeGreaterThan(100);
  await end.locator('[data-act="list"]').click();
  await expect(page.locator('.dare-row')).toContainText('Beaten with 200,');
});

test('a run can be sent as a dare, and the whole message pasted back in', async ({ page }) => {
  await open(page, '?seed=99', 2);
  await page.locator('#screen-title [data-act="play"]').click();
  await expect.poll(() => on(page, (a) => a.state)).toBe('playing');
  await on(page, (a) => { a.world!.players[0]!.invuln = 1e9; a.world!.time = 95; a.world!.score = 4321; });
  await expect.poll(() => on(page, (a) => a.chase.tape.at.length)).toBe(9);
  await on(page, (a) => a.endRun());
  await page.waitForTimeout(1000);
  await page.locator('#screen-results [data-act="dare"]').click();
  await expect(page.locator('#screen-results [data-act="dare"]')).toContainText('Copied');
  const text = await copied(page);
  expect(text).toContain('I dare you to beat 4,');

  await page.locator('#screen-results [data-act="menu"]').click();
  await page.locator('#screen-title [data-act="trials"]').click();
  const box = page.locator('[data-dare-paste]');
  await box.fill('hello');
  await expect(page.locator('[data-dare-bad]')).toContainText('no dare in that');
  await box.fill(text);
  await expect(page.locator('#screen-dare')).toContainText('Beat 4,');
  await page.locator('#screen-dare [data-act="later"]').click();
  await expect(page.locator('#screen-title [data-act="trials"]')).toContainText('DARE');
});
