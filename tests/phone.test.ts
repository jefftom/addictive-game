import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Awake, BackGuard } from '../src/core/phone';

/** A window with a history of its own. */
function browser(...ours: unknown[]) {
  const entries: unknown[] = ['before', null, ...ours];
  let at = entries.length - 1, left = false;
  const heard: ((e: { state: unknown }) => void)[] = [];
  const win = {
    addEventListener: (_: string, fn: (e: { state: unknown }) => void) => heard.push(fn),
    history: {
      get state() { return entries[at]; },
      pushState(s: unknown) { entries.splice(++at, entries.length, s); },
      back() {
        if (--at === 0) left = true;
        else for (const fn of heard) fn({ state: entries[at] });
      },
      forward() {
        if (at < entries.length - 1) at++;
        for (const fn of heard) fn({ state: entries[at] });
      },
    },
  };
  return { win: win as unknown as Window, back: () => win.history.back(), forward: () => win.history.forward(), get left() { return left; } };
}

describe('the Back gesture', () => {
  it('is used up by the game while there is something to go back from, and leaves the page when there is not', () => {
    const b = browser(), did: string[] = [];
    let holds = true;
    const guard: BackGuard = new BackGuard(b.win, () => {
      did.push('back');
      if (holds) guard.guard(true);
      return holds;
    });
    guard.guard(true);
    guard.guard(true);
    b.back();
    b.back();
    expect([did.length, b.left]).toEqual([2, false]);
    // One press is enough to leave, even if our entry is still there.
    holds = false;
    b.back();
    expect([did.length, b.left]).toEqual([3, true]);
  });

  it('goes on after a reload in the middle, and after going forward again', () => {
    const b = browser({ shardstorm: true });
    let n = 0;
    new BackGuard(b.win, () => (n++, true));
    // The reloaded page stands on our entry, so that press is ours.
    b.back();
    expect([n, b.left]).toEqual([1, false]);
    b.forward();
    b.back();
    expect([n, b.left]).toEqual([2, false]);
    b.back();
    expect([n, b.left]).toEqual([2, true]);
  });

  it('does nothing at all until it is asked to', () => {
    const b = browser();
    let n = 0;
    new BackGuard(b.win, () => (n++, true)).guard(false);
    b.back();
    expect([n, b.left]).toEqual([0, true]);
  });
});

describe('a screen that stays on', () => {
  it('asks again after the page was hidden, lets go when it is no longer needed, and lives without it', async () => {
    let asked = 0, open = 0;
    const locks: { released: boolean; release(): Promise<void> }[] = [];
    const nav = {
      wakeLock: {
        request: async () => {
          asked++;
          open++;
          const lock = { released: false, release: async () => { if (!lock.released) open--; lock.released = true; } };
          locks.push(lock);
          return lock;
        },
      },
    } as unknown as Navigator;
    const awake = new Awake(nav), settle = () => new Promise((r) => setTimeout(r));
    awake.set(true);
    await settle();
    awake.set(true);
    await settle();
    expect(asked).toBe(1);
    await locks[0]!.release();
    awake.set(true);
    await settle();
    expect(asked).toBe(2);
    awake.set(false);
    await settle();
    expect(open).toBe(0);
    // Let go before the answer came.
    awake.set(true);
    awake.set(false);
    await settle();
    expect(open).toBe(0);
    expect(() => new Awake({} as Navigator).set(true)).not.toThrow();
  });
});

describe('the files for the home screen', () => {
  it('stay inside their own folder, whatever address the game is put under', () => {
    const m = JSON.parse(readFileSync('web/manifest.webmanifest', 'utf8')) as { start_url: string; scope: string; id: string; icons: { src: string; purpose: string }[] };
    expect([m.start_url, m.scope, m.id]).toEqual(['./', './', './']);
    for (const i of m.icons) {
      expect(i.src.startsWith('./icons/')).toBe(true);
      expect(readFileSync(`web/${i.src.slice(2)}`).subarray(1, 4).toString()).toBe('PNG');
    }
    expect(m.icons.map((i) => i.purpose)).toContain('maskable');
    const sw = readFileSync('web/sw.js', 'utf8');
    // vite.config.ts fills these in.
    expect(sw).toContain("'__VERSION__'");
    expect(sw).toContain("['__FILES__']");
  });
});
