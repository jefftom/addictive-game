import type { InputSlot, MenuAction } from '../core/bindings';
import { ASSIST, MAX_PLAYERS } from '../game/content/coop';
import type { Assist, RuleId, ShipId } from '../game/types';

/** A co-op roster device: a real input slot, or a bot-driven pilot (testing / `?bots`). */
export type RosterDevice = InputSlot | 'bot';

export interface RosterEntry {
  device: RosterDevice;
  ship: ShipId;
  /** Helping hand; absent = off. */
  assist?: Assist;
  /** What everybody calls them; absent = their number. */
  name?: string;
}

export interface LobbySlot extends RosterEntry {
  ready: boolean;
}

/** Seconds from "everyone ready" to launch. */
export const LOBBY_COUNTDOWN = 2;
export const MIN_COOP_PILOTS = 2;

/**
 * Co-op lobby state (pure: no DOM, unit-tested in tests/lobby.test.ts).
 *
 * Rules:
 * - A device's confirm joins it into the lowest free slot; one slot per device.
 * - Slots stay packed: when a pilot leaves, later pilots move up, so the slot
 *   index shown in the lobby (P#, colour) is always the pid they will fly as.
 * - Default ship: the device's remembered ship (last roster), else `p1Ship`
 *   for the first slot, else the next unlocked ship nobody has picked yet
 *   (duplicates are allowed once every unlocked ship is taken).
 * - left / right cycle the unlocked ships while not ready, up / down step the
 *   helping hand, jettison steps the name; confirm readies; back un-readies, or leaves when not ready.
 * - Any joined pilot can switch between the whole storm and the shorter runs (for party
 *   games: whether the crew fills the empty seats), ready or not. A running countdown starts over, so everybody sees it.
 * - With 2+ pilots joined and all ready, a 2 s countdown starts. Any change
 *   cancels it. When it runs out, update() returns 'start' once.
 */
export class CoopLobby {
  slots: (LobbySlot | null)[] = [null, null, null, null];
  /** Seconds left before launch; -1 = idle. */
  countdown = -1;
  /** A Coffee Break or Captains' Row instead of the whole storm; only where the lobby offers the choice. */
  shape: RuleId | null = null;
  /** Party games: the crew takes the seats nobody sits in. */
  crew = true;
  private started = false;
  private readonly unlocked: ShipId[];
  private readonly remembered = new Map<RosterDevice, ShipId>();
  private readonly helped = new Map<RosterDevice, Assist>();
  private readonly called = new Map<RosterDevice, string>();

  constructor(
    unlocked: readonly ShipId[],
    private readonly p1Ship: ShipId,
    prev: readonly RosterEntry[] = [],
    readonly shapes: readonly RuleId[] = [],
    /** Gathering for party games instead of a run. */
    readonly party = false,
    /** Names to pick from: the captains on this device, whoever is flying first, and then call-signs. */
    private readonly names: readonly string[] = [],
    /** Whether the first pilot is taken for whoever is flying. */
    private readonly known = false,
  ) {
    this.unlocked = unlocked.length > 0 ? [...unlocked] : [p1Ship];
    for (const r of prev) {
      if (this.unlocked.includes(r.ship)) this.remembered.set(r.device, r.ship);
      if (r.assist) this.helped.set(r.device, r.assist);
      if (r.name) this.called.set(r.device, r.name);
    }
  }

  /** Joined pilots in slot (= pid) order. */
  joined(): LobbySlot[] {
    return this.slots.filter((s): s is LobbySlot => s !== null);
  }

  /** Slot index of a device, or -1. */
  indexOf(device: RosterDevice): number {
    return this.slots.findIndex((s) => s !== null && s.device === device);
  }

  allReady(): boolean {
    const j = this.joined();
    return j.length >= MIN_COOP_PILOTS && j.every((s) => s.ready);
  }

  /** The roster to launch with (joined slots, packed, in pid order). */
  roster(): RosterEntry[] {
    return this.joined().map((s) => ({ device: s.device, ship: s.ship, ...(s.assist ? { assist: s.assist } : {}), ...(s.name ? { name: s.name } : {}) }));
  }

  /** Applies a menu action from a device. Returns true if the lobby changed (re-render). */
  action(device: RosterDevice, a: MenuAction): boolean {
    if (this.started) return false;
    const i = this.indexOf(device);
    if (i < 0) {
      if (a !== 'confirm') return false;
      return this.join(device);
    }
    const s = this.slots[i]!;
    let changed = false;
    if (a === 'back') {
      if (s.ready) s.ready = false;
      else this.leave(i);
      changed = true;
    } else if (a === 'confirm') {
      if (!s.ready) {
        s.ready = true;
        changed = true;
      }
    } else if ((a === 'left' || a === 'right') && !s.ready) {
      changed = this.cycle(i, a === 'left' ? -1 : 1);
    } else if (a === 'up' || a === 'down') {
      changed = this.help(i, a === 'up' ? 1 : -1);
    } else if (a === 'toss') {
      changed = this.rename(i);
    } else if (a === 'reroll') {
      changed = this.party ? this.setCrew(!this.crew) : this.setShape(this.nextShape());
    }
    if (changed) this.touch();
    return changed;
  }

  /** Joins a device into the lowest free slot. Bots join ready. */
  join(device: RosterDevice, ship?: ShipId): boolean {
    if (this.started) return false;
    if (device !== 'bot' && this.indexOf(device) >= 0) return false;
    const free = this.slots.findIndex((s) => s === null);
    if (free < 0 || free >= MAX_PLAYERS) return false;
    const pick = ship && this.unlocked.includes(ship) ? ship : this.defaultShip(device, free);
    const name = device === 'bot' ? '' : this.called.get(device) ?? (free === 0 && this.known ? this.names[0] : '');
    this.slots[free] = { device, ship: pick, ready: device === 'bot', assist: this.helped.get(device) ?? 0, ...(name && !this.taken(name) ? { name } : {}) };
    this.touch();
    return true;
  }

  /** Removes the pilot in slot `i` and packs the slots behind it. */
  leave(i: number): boolean {
    if (!this.slots[i]) return false;
    const rest = this.slots.filter((s, k) => s !== null && k !== i);
    this.slots = [0, 1, 2, 3].map((k) => rest[k] ?? null);
    this.touch();
    return true;
  }

  /** Steps the slot's ship through the unlocked list. */
  cycle(i: number, dir: -1 | 1): boolean {
    const s = this.slots[i];
    if (!s || s.ready || this.unlocked.length < 2) return false;
    const k = this.unlocked.indexOf(s.ship);
    const n = this.unlocked.length;
    s.ship = this.unlocked[(((k < 0 ? 0 : k) + dir) % n + n) % n]!;
    if (s.device !== 'bot') this.remembered.set(s.device, s.ship);
    this.touch();
    return true;
  }

  /** Steps the slot's helping hand: off, a little, a lot, and round again. */
  help(i: number, dir: -1 | 1 = 1): boolean {
    const s = this.slots[i];
    if (!s || s.ready || s.device === 'bot') return false;
    s.assist = (((s.assist ?? 0) + dir + ASSIST.length) % ASSIST.length) as Assist;
    this.helped.set(s.device, s.assist);
    this.touch();
    return true;
  }

  private taken(name: string): boolean {
    return this.slots.some((s) => s?.name === name);
  }

  /** The next name nobody else has, and after the last one back to a number. */
  rename(i: number): boolean {
    const name = this.slots[i]?.name;
    const from = name ? this.names.indexOf(name) : -1;
    return this.callThem(i, this.names.slice(from + 1).find((n) => !this.taken(n)) ?? '');
  }

  /** A name somebody typed. Empty: back to a number. */
  callThem(i: number, name: string): boolean {
    const s = this.slots[i];
    if (!s || s.ready || s.device === 'bot' || name === (s.name ?? '') || (name && this.taken(name))) return false;
    if (name) s.name = name;
    else delete s.name;
    this.called.set(s.device, name);
    this.touch();
    return true;
  }

  private nextShape(): RuleId | null {
    const all = [null, ...this.shapes];
    return all[(all.indexOf(this.shape) + 1) % all.length]!;
  }

  setShape(id: RuleId | null): boolean {
    if (this.started || id === this.shape || (id && !this.shapes.includes(id))) return false;
    this.shape = id;
    this.touch();
    return true;
  }

  setCrew(on: boolean): boolean {
    if (this.started || !this.party || on === this.crew) return false;
    this.crew = on;
    this.touch();
    return true;
  }

  /** Mouse / touch toggle for a slot's ready state. */
  toggleReady(i: number): boolean {
    const s = this.slots[i];
    if (!s) return false;
    s.ready = !s.ready;
    this.touch();
    return true;
  }

  /** Advances the countdown. Returns 'start' once, when it runs out. */
  update(dt: number): 'start' | null {
    if (this.started || this.countdown < 0) return null;
    this.countdown -= dt;
    if (this.countdown <= 0) {
      this.countdown = 0;
      this.started = true;
      return 'start';
    }
    return null;
  }

  /** Removes a device (e.g. its controller disconnected). */
  drop(device: RosterDevice): boolean {
    const i = this.indexOf(device);
    return i >= 0 ? this.leave(i) : false;
  }

  private defaultShip(device: RosterDevice, slot: number): ShipId {
    const mem = this.remembered.get(device);
    if (mem) return mem;
    if (slot === 0 && this.unlocked.includes(this.p1Ship) && !this.joined().some((s) => s.ship === this.p1Ship)) return this.p1Ship;
    const taken = new Set(this.joined().map((s) => s.ship));
    const order = this.unlocked.includes(this.p1Ship) ? [this.p1Ship, ...this.unlocked.filter((id) => id !== this.p1Ship)] : this.unlocked;
    return order.find((id) => !taken.has(id)) ?? order[slot % order.length]!;
  }

  /** Any change cancels a running countdown; all-ready (re)starts it. */
  private touch(): void {
    this.countdown = this.allReady() ? LOBBY_COUNTDOWN : -1;
  }
}
