/** Two things a page has to ask for to feel like a game on a phone: the Back gesture, and a screen that stays on. */

const MARK = 'shardstorm';

/**
 * The phone's Back gesture and the browser's Back button do what Escape does instead of closing the game: a thumb that
 * steers near the rim makes that gesture by accident. While `guard` is on there is one entry of ours in the
 * history for them to use up.
 */
export class BackGuard {
  private armed: boolean;

  /** `back`: false if there is nothing to go back from, and the page may be left. */
  constructor(private readonly win: Window, back: () => boolean) {
    this.armed = this.ours(win.history.state);
    win.addEventListener('popstate', (e) => {
      if (this.ours(e.state)) {
        this.armed = true;
        return;
      }
      if (!this.armed) return;
      this.armed = false;
      if (!back()) win.history.back();
    });
  }

  guard(on: boolean): void {
    if (!on || this.armed) return;
    this.armed = true;
    this.win.history.pushState({ [MARK]: true }, '');
  }

  private ours(state: unknown): boolean {
    return !!state && typeof state === 'object' && MARK in state;
  }
}

/** Keeps the screen from going dark: a gamepad or a film is no touch, as far as a phone can tell. */
export class Awake {
  private lock: WakeLockSentinel | null = null;
  private wanted = false;

  constructor(private readonly nav: Navigator) {}

  set(on: boolean): void {
    this.wanted = on;
    if (!on) {
      void this.lock?.release().catch(() => undefined);
      this.lock = null;
      return;
    }
    // The browser takes it back whenever the page is hidden.
    if ((this.lock && !this.lock.released) || !this.nav.wakeLock) return;
    this.nav.wakeLock.request('screen').then(
      (lock) => {
        this.lock = lock;
        if (!this.wanted) this.set(false);
      },
      () => undefined,
    );
  }
}
