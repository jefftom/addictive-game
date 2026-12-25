/**
 * The web game on a phone's home screen: whether it can go there, and starting without a connection
 * (web/sw.js, web/manifest.webmanifest; both only exist in the web build).
 */

/** What Chrome, Edge and Samsung's browser hand over when a page may be installed. */
interface InstallPrompt extends Event {
  prompt(): Promise<unknown>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export class HomeScreen {
  /** Running as an app of its own already. Asked at the start: the game's own fullscreen looks the same later. */
  readonly installed: boolean;
  private offer: InstallPrompt | null = null;
  private readonly apple: boolean;

  /** `changed`: the answer to `way` may be another one now. */
  constructor(private readonly win: Window, changed: () => void) {
    const nav = win.navigator as Navigator & { standalone?: boolean };
    const mode = (m: string): boolean => win.matchMedia(`(display-mode: ${m})`).matches;
    this.installed = nav.standalone === true || mode('standalone') || mode('fullscreen');
    // An iPad says that it is a Mac, but no Mac has a touch screen.
    this.apple = (/iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1)) && win.top === win;
    win.addEventListener('beforeinstallprompt', (e) => {
      // Asked for in Settings, not in the middle of a run.
      e.preventDefault();
      this.offer = e as InstallPrompt;
      changed();
    });
    win.addEventListener('appinstalled', () => {
      this.offer = null;
      changed();
    });
  }

  /** How it gets there: with a button of ours, by hand from the Share menu, or not at all. */
  get way(): 'button' | 'share' | null {
    if (this.installed || !hasManifest(this.win.document)) return null;
    return this.offer ? 'button' : this.apple ? 'share' : null;
  }

  async install(): Promise<void> {
    const { offer } = this;
    if (!offer) return;
    // Every offer works once; the browser makes another one if it was turned down.
    this.offer = null;
    await offer.prompt();
  }

  /** Keeps the game's files for when there is no connection. */
  keepFiles(): void {
    const { navigator: nav, document: doc, isSecureContext } = this.win;
    if (!isSecureContext || !hasManifest(doc) || !('serviceWorker' in nav)) return;
    nav.serviceWorker.register('./sw.js').catch(() => undefined);
    // Browsers clear out pages that have not been used for a while. An app may ask them not to.
    if (this.installed) void nav.storage?.persist?.().catch(() => undefined);
  }
}

/** The single-file build and the desktop shell have nothing to install. */
const hasManifest = (doc: Document): boolean => !!doc.querySelector('link[rel="manifest"]');
