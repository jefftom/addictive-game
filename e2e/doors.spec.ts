import { expect, test, type Page } from '@playwright/test';
import type { World } from '../src/game/world';
import type { SaveData } from '../src/meta/save';

type Probe = Window & { shardstorm: { world: World; save: SaveData; endRun(): void } };

const doors = (page: Page): Promise<string[]> => page.locator('#screen-title .menu-grid [data-act]').evaluateAll((all) => all.map((b) => (b as HTMLElement).dataset.act!).filter((id) => id !== 'coop'));

async function fly(page: Page): Promise<void> {
  await page.evaluate(() => {
    const a = (window as unknown as Probe).shardstorm;
    a.world.time = 40;
    a.endRun();
  });
  await expect(page.locator('#screen-results')).toBeVisible();
}

test('the first visit asks one question, and each early run opens something new', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('shardstorm.save')) localStorage.setItem('shardstorm.save', JSON.stringify({ version: 2, tutorialDone: true, story: { introSeen: true } }));
  });
  await page.goto('/');
  const title = page.locator('#screen-title');
  await expect(title.locator('[data-act="play"]')).toBeFocused();
  expect(await doors(page)).toEqual(['log', 'settings']);
  await expect(title.locator('.title-right')).toBeHidden();

  await title.locator('[data-act="play"]').click();
  await fly(page);
  await expect(page.locator('#screen-results .door-unlock')).toContainText('Coffee Break');
  await page.waitForTimeout(1100);
  await page.locator('#screen-results [data-act="menu"]').click();
  expect(await doors(page)).toEqual(['break', 'daily', 'hangar', 'workshop', 'log', 'records', 'settings']);
  await expect(title.locator('.title-right')).toBeVisible();

  // Four minutes count as well.
  await title.locator('[data-act="break"]').click();
  await fly(page);
  await expect(page.locator('#screen-results .door-unlock')).toContainText('TRIALS');
  await page.waitForTimeout(1100);
  await page.locator('#screen-results [data-act="menu"]').click();
  expect(await doors(page)).toContain('trials');
  expect(await doors(page)).not.toContain('house');
});

test('a dare can be pasted right onto the title screen', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('shardstorm.save', JSON.stringify({ version: 2, tutorialDone: true, story: { introSeen: true }, stats: { runs: 1 } })));
  await page.goto('/');
  await expect(page.locator('#screen-title [data-act="trials"]')).toHaveCount(0);
  await page.locator('#screen-title [data-act="play"]').click();
  await page.evaluate(() => {
    const a = (window as unknown as Probe).shardstorm;
    a.world.time = 95;
    a.world.score = 4321;
    for (const p of a.world.players) p.invuln = 1e9;
  });
  await page.waitForTimeout(300);
  const text = await page.evaluate(() => {
    const a = (window as unknown as { shardstorm: { world: World; dareMessage(w: World, line: object, marks: string[]): string; chase: { tape: { at: number[] } } } }).shardstorm;
    return a.dareMessage(a.world, { at: a.chase.tape.at, time: a.world.time, score: a.world.score }, []);
  });
  await fly(page);
  await page.waitForTimeout(1100);
  await page.locator('#screen-results [data-act="menu"]').click();
  await expect(page.locator('#screen-title')).toBeVisible();
  const paste = (what: string): Promise<void> => page.evaluate((t) => {
    const data = new DataTransfer();
    data.setData('text', t);
    document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }));
  }, what);
  await paste('nothing to see here');
  await expect(page.locator('#screen-title')).toBeVisible();
  await paste(text);
  await expect(page.locator('#screen-dare')).toContainText('Beat 4,3');
});
