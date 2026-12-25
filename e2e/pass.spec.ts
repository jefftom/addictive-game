import { expect, test, type Page } from '@playwright/test';

type Dbg = { state: string; world: { time: number; trial: { value: number }; cfg: { seed: number } } };

async function open(page: Page): Promise<void> {
  await page.addInitScript(() => {
    if (!localStorage.getItem('shardstorm.save')) localStorage.setItem('shardstorm.save', JSON.stringify({ version: 2, tutorialDone: true, rank: 8, cores: 77, story: { introSeen: true }, stats: { runs: 20, bestScore: 40000 } }));
  });
  await page.goto('/?seed=5');
  await page.locator('#screen-title [data-act="party"]').click();
  await page.locator('#screen-party [data-act="pass"]').click();
}

/** Flies the turn that is up, and comes home with `value`. */
async function fly(page: Page, value: number): Promise<number> {
  const go = page.locator('#screen-pass [data-act="go"]');
  // The thumb that was still steering does not start the next one's turn.
  await expect(async () => {
    if (await page.evaluate(() => (window as unknown as { shardstorm: Dbg }).shardstorm.state) !== 'playing') await go.click({ timeout: 500 });
    expect(await page.evaluate(() => (window as unknown as { shardstorm: Dbg }).shardstorm.state)).toBe('playing');
  }).toPass();
  const seed = await page.evaluate((v) => {
    const { world } = (window as unknown as { shardstorm: Dbg }).shardstorm;
    // Whatever is flying about now is not to change the number.
    Object.defineProperty(world.trial, 'value', { get: () => v, set: () => undefined });
    world.time = 44.9;
    return world.cfg.seed;
  }, value);
  await page.waitForFunction(() => (window as unknown as { shardstorm: Dbg }).shardstorm.state === 'results');
  return seed;
}

test('a device goes round the table: everybody flies the same storm, the last one picks, and the last round counts double', async ({ page }) => {
  await open(page);
  const names = page.locator('.pass-names input');
  await expect(names).toHaveCount(2);
  await names.nth(0).fill('Ada');
  await names.nth(1).fill('Pip');
  await page.locator('[data-act="more"]').click();
  await expect(names).toHaveCount(3);
  await expect(names.nth(2)).toBeFocused();
  await names.nth(2).fill('ada');
  await page.locator('[data-act="more"]').click();
  await expect(names.nth(2)).toHaveValue('ada 2');
  await page.locator('[data-act="less"]').nth(3).click();
  await expect(names).toHaveCount(3);
  await page.locator('[data-rounds="3"]').click();
  await page.locator('.pass-form [type="submit"]').click();
  const box = page.locator('#screen-pass .pass-box');
  await expect(box).toContainText('Round 1 of 3');
  await expect(box).toContainText('goes first');

  const first = (await page.locator('.pass-up b').textContent())!.replace(' goes first', '');
  const seeds = [await fly(page, 20)];
  await expect(box.locator('h2')).toContainText(first);
  await expect(box).toContainText('That is the mark to beat.');
  await expect(box.locator('.pass-table .waiting')).toHaveCount(2);
  const second = (await page.locator('.pass-up b').textContent())!.replace('Pass it to ', '');
  seeds.push(await fly(page, 35));
  await expect(box).toContainText(`In the lead, ahead of ${first}.`);
  seeds.push(await fly(page, 5));
  expect(new Set(seeds).size).toBe(1);

  await expect(box.locator('h2')).toHaveText(`${second} wins the round`);
  await expect(box.locator('.pass-table li')).toHaveCount(3);
  await expect(box.locator('.pass-table li').first()).toContainText('+2');
  const last = (await box.locator('.pass-table li').last().locator('.party-name').textContent())!;
  await expect(box.locator('.pass-choice')).toContainText(`${last} picks what comes next`);
  await expect(box.locator('[data-game]')).toHaveCount(3);

  for (let round = 2; round <= 3; round++) {
    await expect(async () => {
      await box.locator('[data-game]').first().click({ timeout: 500 });
      await expect(box).toContainText(`Round ${round} of 3`, { timeout: 300 });
    }).toPass();
    // Whoever leads shows the others how.
    if (round === 2) await expect(page.locator('.pass-up b')).toHaveText(`${second} goes first`);
    else await expect(box).toContainText('counts double');
    for (const v of [1, 2, 3]) await fly(page, v);
  }
  await expect(box.locator('h2')).toContainText('cup');
  await expect(box.locator('[data-act="again"]')).toBeVisible();

  // It is everybody's game: nothing of it is written into the captain's own.
  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('shardstorm.save')!));
  expect([save.cores, save.stats.runs, save.stats.bestScore, save.party.crowd]).toEqual([77, 20, 40000, ['Ada', 'Pip', 'ada 2']]);
  expect(Object.values(save.trials ?? {}).every((t) => !(t as { runs?: number }).runs)).toBe(true);
});

test('whoever taps twice does not start the turn before the device has been handed over', async ({ page }) => {
  await open(page);
  // Both at once: a slow machine takes longer than that between two of its own.
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('.pass-form [type="submit"]')!.click();
    document.querySelector<HTMLElement>('#screen-pass [data-act="go"]')!.click();
  });
  await expect(page.locator('#screen-pass [data-act="go"]')).toBeVisible();
  await page.waitForTimeout(400);
  await page.locator('#screen-pass [data-act="go"]').click();
  await expect(page.locator('#screen-pass')).toBeHidden();
});

test('a turn can be paused but not flown twice, and it takes two presses to stop the game for everybody', async ({ page, isMobile }) => {
  await open(page);
  await page.locator('.pass-form [type="submit"]').click();
  const go = page.locator('#screen-pass [data-act="go"]');
  await expect(async () => {
    await go.click({ timeout: 500 });
    await expect(page.locator('#screen-pass')).toBeHidden({ timeout: 300 });
  }).toPass();
  await page.locator('#pause-btn').click();
  const pause = page.locator('#screen-pause');
  await expect(pause).toContainText('Pass It On');
  await expect(pause.locator('[data-act="retry"], [data-act="later"]')).toHaveCount(0);
  if (!isMobile) {
    await page.keyboard.press('r');
    await expect(pause).toBeVisible();
  }
  await pause.locator('[data-act="resume"]').click();
  await fly(page, 12);
  const leave = page.locator('#screen-pass [data-act="leave"]');
  await expect(async () => {
    // Pressed again only if the first press was not taken: the second one counts.
    if ((await leave.textContent({ timeout: 500 })) !== 'Stop for everybody?') await leave.click({ timeout: 500 });
    await expect(leave).toHaveText('Stop for everybody?', { timeout: 300 });
  }).toPass();
  await expect(leave).toBeVisible();
  await leave.click();
  await expect(page.locator('#screen-party')).toBeVisible();
  // And a trial afterwards is a trial again, with nobody's name on it.
  await page.evaluate(() => (window as unknown as { shardstorm: { ui: { cb: { openTrials(): void } } } }).shardstorm.ui.cb.openTrials());
  await page.locator('#screen-trials [data-trial="derby"]').click();
  await expect(page.locator('#screen-trials')).toBeHidden();
  await page.locator('#pause-btn').click();
  await expect(pause).toContainText('Trial ·');
  await expect(pause.locator('[data-act="retry"]')).toBeVisible();
});
