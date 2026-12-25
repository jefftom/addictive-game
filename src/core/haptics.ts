import { BALL } from '../game/content/ships';
import type { GameEvent } from '../game/types';

/** One thump: the deep motor and the fine one (0..1), and how long. */
export interface Pulse {
  deep: number;
  fine: number;
  ms: number;
}

/** Where a pilot can feel something: the phone in their hand, a gamepad (its index), or nowhere. */
export type Outlet = 'phone' | number | null;

/** Quieter thumps than this are for gamepads only: a phone motor knows on and off, not softly. */
const PHONE_FLOOR = 0.25;
/** Two light taps closer together than this run into a buzz, so the second one is dropped. */
const GAP = 70;

const p = (deep: number, fine: number, ms: number): Pulse => ({ deep, fine, ms });

/** What an event feels like and who feels it (null: everybody). Only what a pilot does, takes or must not miss. */
export function pulseOf(ev: GameEvent): { pulse: Pulse; pid: number | null } | null {
  switch (ev.t) {
    case 'dash': return { pulse: p(0, 0.25, 18), pid: ev.pid };
    case 'perfect': return { pulse: p(0.4, 0.8, 70), pid: ev.pid };
    case 'shave': return { pulse: p(0, 0.2, 16), pid: ev.pid };
    case 'comet': return { pulse: p(Math.min(1, 0.5 + 0.12 * ev.n), 0.6, 70 + 15 * ev.n), pid: ev.pid };
    case 'gasend': return { pulse: p(0.7, 0.5, 170), pid: ev.pid };
    case 'sling': return { pulse: p(0.2, 0.6, 80), pid: ev.pid };
    case 'charged': return { pulse: p(0.6, 1, 190), pid: ev.pid };
    case 'ultready': return { pulse: p(0, 0.5, 45), pid: ev.pid };
    case 'ult': return { pulse: p(0.9, 0.9, 240), pid: ev.pid };
    case 'clang': return ev.v > 700 ? { pulse: p(0.5, 0.3, 45), pid: ev.pid } : null;
    case 'thrown': return ev.n >= BALL.full ? { pulse: p(0.9, 0.7, 130), pid: ev.pid } : null;
    case 'ultend': return ev.id === 'reddot' || ev.id === 'swing' ? { pulse: p(1, 0.6, 200), pid: ev.pid } : null;
    case 'tagteam': return { pulse: p(1, 1, 320), pid: null };
    case 'tagend': return ev.r > 0 ? { pulse: p(1, 0.6, 260), pid: null } : null;
    case 'hurt': return { pulse: p(0.8, 0.5, 130), pid: ev.pid };
    case 'shieldbreak': return { pulse: p(0.4, 0.9, 110), pid: ev.pid };
    case 'downed': return { pulse: p(1, 0.6, 320), pid: ev.pid };
    case 'overboard': return { pulse: p(1, 0.8, 420), pid: ev.pid };
    case 'party': return partyPulse(ev);
    case 'cooling': return { pulse: p(0.25, 0.1, 45), pid: null };
    case 'bump': return { pulse: p(0.5, 0.3, 70), pid: ev.pid };
    case 'caught': return { pulse: p(0.8, 1, 320), pid: ev.pid };
    case 'revived':
    case 'revive': return { pulse: p(0.5, 0.7, 160), pid: ev.pid };
    case 'evolve':
    case 'fusion': return { pulse: p(0.8, 1, 300), pid: ev.pid };
    case 'loop': return ev.n > 0 ? { pulse: p(0.6, 0.4, 130), pid: ev.pid } : null;
    case 'lunch': return { pulse: p(0.3, 0.7, 90), pid: ev.pid };
    case 'jackpot': return { pulse: p(0.3, 0.8, 120), pid: ev.pid };
    case 'heckle': return { pulse: p(0.3, 0.7, 80), pid: ev.pid };
    case 'boss': return { pulse: p(0.6, 0.2, 380), pid: null };
    case 'bell': return { pulse: p(0.6, 1, 380), pid: null };
    case 'bossdead': return { pulse: p(1, 1, 420), pid: null };
    case 'bomb': return { pulse: p(0.8, 0.4, 200), pid: null };
    case 'victory': return { pulse: p(0.5, 0.8, 450), pid: null };
    case 'death': return { pulse: p(1, 0.8, 520), pid: null };
    // The Metronome is easier to dodge with the beat in your hands.
    case 'beat': return ev.accent ? { pulse: p(0.35, 0, 45), pid: null } : null;
    default: return null;
  }
}

/** In a party game: what you land, what lands on you, and the engine in your lap. */
function partyPulse(ev: Extract<GameEvent, { t: 'party' }>): { pulse: Pulse; pid: number | null } | null {
  const { pid } = ev;
  switch (ev.e) {
    case 'hit':
    case 'spill': return { pulse: p(0.8, 0.5, 130), pid };
    case 'clash': return { pulse: p(0.6, 0.9, 110), pid: null };
    case 'burn':
    case 'splat': return { pulse: p(0.9, 0.7, 180), pid };
    case 'out': return { pulse: p(1, 0.6, 320), pid };
    case 'pass': return { pulse: p(0.7, 0.9, 150), pid };
    case 'tick': return { pulse: p(0.3 + 0.5 * ev.n, 0.2, 40), pid };
    case 'boom': return { pulse: p(1, 1, 320), pid: null };
    case 'crown': return { pulse: p(0.2, 0.7, 90), pid };
    case 'thump': return { pulse: p(0.5, 0.3, 70), pid };
    case 'toss': return { pulse: p(0, 0.4, 25), pid };
    case 'launch':
    case 'return': return { pulse: p(0.5, 0.7, 80), pid };
    case 'win': return { pulse: p(0.5, 0.8, 350), pid };
    default: return null;
  }
}

const weight = (q: Pulse): number => (q.deep + q.fine) * q.ms;

/** Puts a thump on the device. Browsers without a motor, or without permission, simply do nothing. */
export function drive(to: Exclude<Outlet, null>, q: Pulse): void {
  try {
    if (to === 'phone') {
      // On or off is all it knows, so a softer thump is a shorter one.
      navigator.vibrate?.(Math.max(10, Math.round(q.ms * (0.4 + 0.6 * Math.max(q.deep, q.fine)))));
      return;
    }
    const pad = navigator.getGamepads?.()[to];
    void pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: q.ms, strongMagnitude: q.deep, weakMagnitude: q.fine }).catch(() => {});
  } catch {
    /* no motor */
  }
}

/** Turns the game's events into thumps, one at a time for each pilot: the strongest of a frame, and never a steady buzz. */
export class Haptics {
  /** The player's setting, 0 (off) .. 1. */
  level = 1;
  private busy = new Map<number, { until: number; weight: number }>();

  constructor(private outlet: (pid: number) => Outlet, private send: typeof drive = drive, private now: () => number = () => performance.now()) {}

  consume(events: readonly GameEvent[], pilots: number): void {
    if (this.level <= 0 || events.length === 0) return;
    const best: (Pulse | undefined)[] = [];
    for (const ev of events) {
      const hit = pulseOf(ev);
      if (!hit) continue;
      for (let pid = 0; pid < pilots; pid++) {
        if (hit.pid !== null && hit.pid !== pid) continue;
        const had = best[pid];
        if (!had || weight(hit.pulse) > weight(had)) best[pid] = hit.pulse;
      }
    }
    best.forEach((q, pid) => q && this.feel(q, pid));
  }

  /** `pid` feels this now, unless something stronger is still going. */
  feel(q: Pulse, pid = 0): void {
    const to = this.outlet(pid);
    if (to === null || this.level <= 0) return;
    if (to === 'phone' && Math.max(q.deep, q.fine) < PHONE_FLOOR) return;
    const now = this.now();
    const last = this.busy.get(pid);
    if (last && now < last.until && weight(q) <= last.weight) return;
    this.busy.set(pid, { until: now + q.ms + GAP, weight: weight(q) });
    this.send(to, { deep: q.deep * this.level, fine: q.fine * this.level, ms: q.ms });
  }
}
