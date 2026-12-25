/**
 * In-run comms panel: shows the StoryDirector's current CommsMessage as a
 * non-blocking DOM overlay (portrait glyph in the speaker's colour, name and
 * role, typewriter text, a thin timer bar).
 *
 * Placement (see style.css, "Comms"): bottom-centre on landscape screens, in
 * the band between the touch joystick (bottom-left) and the DASH button
 * (bottom-right); on portrait screens it docks under the canvas HUD's top rows.
 * It never takes pointer events, so touch steering works straight through it.
 */
import { PRIORITY, type CommsMessage } from '../story/director';
import { BOSS_IDS } from '../story/script';
import type { ChatterMode } from '../meta/save';
import type { ShipId } from '../game/types';
import type { World } from '../game/world';
import { el, esc } from './dom';
import { pilotName } from '../meta/names';

/** Speakers on the Lattice side (hostile styling). */
const HOSTILE = new Set<string>(BOSS_IDS);

/** Characters per second of the typewriter reveal (story lines are a touch slower). */
const TYPE_CPS = [70, 60, 48];

/** "Captain of the Glimmer of Hope (spark)" -> "Captain of the Glimmer of Hope". */
export function shortRole(role: string): string {
  return role.split(';')[0]!.replace(/\s*\([^)]*\)/g, '').trim();
}

/** Whether a message passes the "Crew chatter" setting. */
export function chatterAllows(mode: ChatterMode, msg: Pick<CommsMessage, 'priority'>): boolean {
  if (mode === 'off') return false;
  if (mode === 'important') return msg.priority >= PRIORITY.rare;
  return true;
}

/** Threats and present ships overlapping the panel; friendly shots and loot do not count. */
export function gameplayUnder(world: Pick<World, 'enemies' | 'bullets' | 'players'>, minX: number, minY: number, maxX: number, maxY: number): boolean {
  for (const e of world.enemies) if (!e.dead && e.x + e.r > minX && e.x - e.r < maxX && e.y + e.r > minY && e.y - e.r < maxY) return true;
  for (const b of world.bullets) if (!b.dead && b.x + b.r > minX && b.x - b.r < maxX && b.y + b.r > minY && b.y - b.r < maxY) return true;
  for (const p of world.players) if (p.alive && p.x + p.r > minX && p.x - p.r < maxX && p.y + p.r > minY && p.y - p.r < maxY) return true;
  return false;
}

/** Real-time probe throttle with a short hold after the last positive sample. */
export class FadeGate {
  under = false;
  private untilProbe = 0;
  private clearFor = 0;

  reset(): void { this.under = false; this.untilProbe = 0; this.clearFor = 0; }

  update(dt: number, probe: () => boolean): boolean {
    const before = this.under;
    this.clearFor += dt;
    this.untilProbe -= dt;
    if (this.untilProbe <= 1e-9) {
      this.untilProbe = 0.125;
      if (probe()) { this.under = true; this.clearFor = 0; }
    }
    if (this.clearFor >= 0.4) this.under = false;
    return before !== this.under;
  }
}

let reducedQuery: MediaQueryList | null | undefined;

/** Live prefers-reduced-motion check (the media query list is created once and stays current). */
export function prefersReducedMotion(): boolean {
  if (reducedQuery === undefined) {
    try {
      reducedQuery = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
    } catch {
      reducedQuery = null;
    }
  }
  return !!reducedQuery?.matches;
}

export class CommsPanel {
  readonly root: HTMLElement;
  private shownId: string | null = null;
  /** Message whose markup is in the panel (survives a hide, so a pause doesn't replay it). */
  private mountedId: string | null = null;
  private textShown!: HTMLElement;
  private textRest!: HTMLElement;
  private timerEl!: HTMLElement;
  private live: HTMLElement;
  private full = '';
  private typed = -1;
  private hideTimer = 0;
  /** Number of pilots in the run (co-op tags the speaking captain with P1..P4). */
  private players = 1;
  private coop = false;
  private readonly gate = new FadeGate();
  private rect: DOMRect | null = null;

  constructor(parent: HTMLElement = document.body) {
    this.root = el('<div id="comms" class="comms" aria-hidden="true" hidden></div>');
    parent.appendChild(this.root);
    // Screen readers get each line once, in full (the typewriter would spam them).
    this.live = el('<div class="sr-only" role="status" aria-live="polite"></div>');
    parent.appendChild(this.live);
    const invalidate = () => { this.rect = null; };
    window.addEventListener('resize', invalidate);
    window.addEventListener('orientationchange', invalidate);
    this.root.addEventListener('animationend', invalidate);
  }

  private resetFade(): void {
    this.rect = null;
    this.gate.reset();
    this.root.classList.remove('under');
  }

  updateFade(realDt: number, probe: (r: DOMRect) => boolean): void {
    if (this.shownId === null) { this.root.classList.remove('under'); return; }
    if (this.rect === null) {
      const r = this.root.getBoundingClientRect();
      this.rect = new DOMRect(r.x - 6, r.y - 6, r.width + 12, r.height + 12);
    }
    if (this.gate.update(realDt, () => probe(this.rect!))) this.root.classList.toggle('under', this.gate.under);
  }

  /** Bottom edge (CSS px) while the panel is docked in the upper half of the screen, else 0. */
  get dockedBottom(): number {
    const r = this.shownId === null ? null : this.rect;
    return r && r.top + r.height / 2 < window.innerHeight / 2 ? r.bottom : 0;
  }

  /** The pilots of the current run (call at run start). */
  setRun(ships: readonly ShipId[], coop: boolean): void {
    this.players = ships.length;
    this.coop = coop;
  }

  get visibleId(): string | null {
    return this.shownId;
  }

  /**
   * Shows `msg` (idempotent per message id) `elapsed` seconds into its time on
   * screen; drives the typewriter and the timer bar from that clock, so the
   * panel freezes while the run is paused.
   */
  show(msg: CommsMessage, elapsed: number): void {
    if (msg.id !== this.shownId) {
      if (msg.id === this.mountedId) this.resume(msg);
      else this.mount(msg);
    }
    const reduced = prefersReducedMotion();
    const cps = TYPE_CPS[msg.priority] ?? 60;
    const n = reduced ? this.full.length : Math.min(this.full.length, Math.floor(Math.max(0, elapsed - 0.12) * cps));
    if (n !== this.typed) {
      this.typed = n;
      // Unrevealed text stays in the layout (invisible), so the panel never reflows while typing.
      const chars = [...this.full];
      this.textShown.textContent = chars.slice(0, n).join('');
      this.textRest.textContent = chars.slice(n).join('');
      this.root.classList.toggle('typing', n < chars.length);
    }
    const k = msg.duration > 0 ? Math.min(1, Math.max(0, elapsed / msg.duration)) : 1;
    this.timerEl.style.transform = `scaleX(${(1 - k).toFixed(3)})`;
  }

  /** Fades the panel out (no-op when nothing is shown). */
  hide(): void {
    if (this.shownId === null) return;
    this.shownId = null;
    this.root.classList.remove('in', 'resume');
    this.root.classList.add('out');
    document.body.classList.remove('comms-on');
    window.clearTimeout(this.hideTimer);
    this.hideTimer = window.setTimeout(() => {
      if (this.shownId === null) this.root.hidden = true;
    }, prefersReducedMotion() ? 0 : 260);
  }

  /** Hides immediately (run ended, menus). */
  clear(): void {
    this.resetFade();
    this.shownId = null;
    this.mountedId = null;
    window.clearTimeout(this.hideTimer);
    this.root.hidden = true;
    this.root.classList.remove('in', 'out', 'resume');
    document.body.classList.remove('comms-on');
  }

  /** Brings back the line that was showing before a pause/level-up: a quick fade, no re-announce. */
  private resume(msg: CommsMessage): void {
    this.resetFade();
    window.clearTimeout(this.hideTimer);
    this.shownId = msg.id;
    this.root.hidden = false;
    this.root.classList.remove('out', 'in');
    void this.root.offsetWidth;
    this.root.classList.add('resume');
    document.body.classList.add('comms-on');
  }

  private mount(msg: CommsMessage): void {
    this.resetFade();
    window.clearTimeout(this.hideTimer);
    this.shownId = msg.id;
    this.mountedId = msg.id;
    this.full = msg.text;
    this.typed = -1;
    const sp = msg.speaker;
    const hostile = HOSTILE.has(sp.id);
    const prio = msg.priority === PRIORITY.story ? 'story' : msg.priority === PRIORITY.rare ? 'rare' : 'common';
    // Tag by player index, not ship: two pilots may fly the same ship.
    const tag = this.coop && msg.player !== null && msg.player < this.players ? `<span class="comms-tag">${esc(pilotName(msg.player))}</span>` : '';
    const eyebrow = prio === 'story' ? `<span class="comms-eyebrow">${hostile ? 'Hostile transmission' : 'Incoming transmission'}</span>` : '';
    this.root.className = `comms prio-${prio}${hostile ? ' hostile' : ''}`;
    this.root.style.setProperty('--cc', sp.color);
    this.root.dataset.speaker = sp.id;
    this.root.dataset.source = msg.source;
    this.root.innerHTML = `
      <div class="comms-portrait"><span class="comms-glyph">${esc(sp.glyph)}</span></div>
      <div class="comms-body">
        ${eyebrow}
        <div class="comms-head"><b class="comms-name">${esc(sp.name)}</b>${tag}<span class="comms-role">${esc(shortRole(sp.role))}</span></div>
        <p class="comms-text"><span class="shown"></span><span class="rest"></span></p>
      </div>
      <i class="comms-timer"></i>`;
    this.textShown = this.root.querySelector('.shown')!;
    this.textRest = this.root.querySelector('.rest')!;
    this.timerEl = this.root.querySelector('.comms-timer')!;
    this.root.hidden = false;
    // Restart the entrance animation for every new line.
    void this.root.offsetWidth;
    this.root.classList.add('in');
    document.body.classList.add('comms-on');
    this.live.textContent = `${sp.name}: ${msg.text}`;
  }
}
