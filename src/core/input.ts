import type { ControlInput } from '../game/types';
import type { Outlet } from './haptics';
import type { KeyAction, OwnKeys } from './keys';
import { tapped, touchVector } from './touch';
import { INPUT_SLOTS, PAD, PAD_DASH_BUTTONS, PAD_ULT_BUTTONS, isPadSlot, moveFor, padIndex, slotForKey, type InputSlot, type MenuAction, type MenuContext } from './bindings';

export type Device = 'keyboard' | 'touch' | 'gamepad' | 'mouse';

/** Solo maps: every keyboard key merges into P1 (co-op uses src/core/bindings.ts). */
const MOVE_KEYS: Record<string, [number, number]> = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};
const DASH_KEYS = new Set(['Space', 'ShiftLeft', 'ShiftRight', 'KeyK', 'KeyJ']);
const ULT_KEYS = new Set(['KeyQ', 'KeyE', 'KeyF', 'Slash', 'Enter']);
const PAUSE_KEYS = new Set(['Escape', 'KeyP']);

const OWN_MOVES: Partial<Record<KeyAction, [number, number]>> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

export interface StickState {
  active: boolean;
  id: number;
  ox: number;
  oy: number;
  x: number;
  y: number;
}

/** Where and when a finger came down. */
interface Landing {
  x: number;
  y: number;
  t: number;
}

export interface GamepadNav {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  confirm: boolean;
  back: boolean;
  alt: boolean;
  alt2: boolean;
}

/** Per-gamepad polling state (index = Gamepad.index, 0..3). */
interface PadState {
  connected: boolean;
  prev: boolean[];
  axes: { x: number; y: number };
  navPrev: GamepadNav;
}

const noStick = (): StickState => ({ active: false, id: -1, ox: 0, oy: 0, x: 0, y: 0 });

const noNav = (): GamepadNav => ({ up: false, down: false, left: false, right: false, confirm: false, back: false, alt: false, alt2: false });

const NAV_ACTIONS: [keyof GamepadNav, MenuAction][] = [
  ['up', 'up'],
  ['down', 'down'],
  ['left', 'left'],
  ['right', 'right'],
  ['confirm', 'confirm'],
  ['back', 'back'],
  ['alt', 'reroll'],
  ['alt2', 'toss'],
];

const noSlots = (): Record<InputSlot, boolean> => ({ kbA: false, kbB: false, pad0: false, pad1: false, pad2: false, pad3: false });

/**
 * Unified input: keyboard, mouse (hold to steer, right-click to dash, middle-click
 * for the ultimate), touch (floating stick + dash and ultimate buttons / second
 * finger / a tap or a flick) and gamepad.
 * Values from touch are in *device* pixels to match the canvas HUD.
 *
 * Solo mode (default, and always on touch): every device merges into P1 via
 * `read()`. Co-op mode: each pilot reads only their own device through
 * `readSlot()`; touch is ignored and the mouse steers kbA if kbA has joined.
 * Table mode: two pilots share one touch screen, each with a stick and a dash
 * button in their own half (`readSeat()`); nothing else steers.
 * While `menuMode` is set, keyboard and gamepad menu actions are routed per
 * device to `onMenu` (the co-op lobby and co-op level-up picks).
 */
export class Input {
  private keys = new Set<string>();
  private dashQueued = false;
  private ultQueued = false;
  private pauseQueued = false;
  lastDevice: Device = 'keyboard';
  readonly stick: StickState = noStick();
  /** Table mode: one stick per half of the screen. */
  readonly sticks: readonly [StickState, StickState] = [noStick(), noStick()];
  private seatDash = [false, false];
  /** By stick: where its finger came down, and where a flick goes that no tick has read yet. */
  private readonly landed = new Map<StickState, Landing>();
  private readonly flicked = new Map<StickState, { mx: number; my: number }>();
  /** The pilot's own keys, for a run on their own. What is in here does nothing else. */
  private own: ReadonlyMap<string, KeyAction> = new Map();
  private mouseSteer = { active: false, x: 0, y: 0 };
  private padAxes = { x: 0, y: 0 };
  /** Fired for menu navigation edges from a gamepad (solo: the first pad; co-op: any pad). */
  onPadNav: ((nav: GamepadNav) => void) | null = null;

  /** 'coop' while a co-op run is live, 'table' while two pilots share a touch screen (set by the app). */
  mode: 'solo' | 'coop' | 'table' = 'solo';
  /** Devices that joined the co-op run, in pid order. */
  slots: InputSlot[] = [];
  /** Slot-routed menu currently open ('none' = normal DOM menus). */
  menuMode: 'none' | MenuContext = 'none';
  /** Desktop (Electron) build only: RightCtrl is a kbB dash key (in a browser RightCtrl+W closes the tab). */
  allowCtrlDash = false;
  /** Per-device menu actions while `menuMode` is set. */
  onMenu: ((slot: InputSlot, action: MenuAction) => void) | null = null;
  /** A joined gamepad disconnected during a co-op run. */
  onSlotLost: ((slot: InputSlot) => void) | null = null;
  /** The set of connected gamepads changed (lobby hints). */
  onPadsChanged: (() => void) | null = null;
  private dashQueuedBy = noSlots();
  private ultQueuedBy = noSlots();
  private readonly pads: PadState[] = [0, 1, 2, 3].map(() => ({ connected: false, prev: [], axes: { x: 0, y: 0 }, navPrev: noNav() }));
  /** Whether the game is consuming movement (disables page-level key handling). */
  gameActive = false;
  private canvas: HTMLCanvasElement | null = null;
  /** Hit test for the on-screen dash button (device px). */
  dashButtonHit: (x: number, y: number) => boolean = () => false;
  /** Hit test for the on-screen ultimate button (device px). */
  ultButtonHit: (x: number, y: number) => boolean = () => false;
  /** Table mode: whose half this is, and whether it is on their dash button (device px). */
  seatHit: (x: number, y: number) => { seat: 0 | 1; dash: boolean } = () => ({ seat: 0, dash: false });
  stickRadius = 56;

  setKeys(keys: OwnKeys): void {
    this.own = new Map(Object.entries(keys).map(([action, code]) => [code, action as KeyAction]));
  }

  /** Which way a key steers a captain who flies alone. */
  private steers(code: string): [number, number] | undefined {
    const own = this.own.get(code);
    return own ? OWN_MOVES[own] : MOVE_KEYS[code];
  }

  private does(code: string, action: 'dash' | 'ult'): boolean {
    const own = this.own.get(code);
    return own ? own === action : (action === 'dash' ? DASH_KEYS : ULT_KEYS).has(code);
  }

  attach(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    window.addEventListener('keydown', (e) => this.keyDown(e));
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.dropSticks();
      this.mouseSteer.active = false;
      this.clearQueued();
    });

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => this.pointerDown(e));
    canvas.addEventListener('pointermove', (e) => this.pointerMove(e));
    const up = (e: PointerEvent) => this.pointerUp(e);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('lostpointercapture', up);
  }

  private keyDown(e: KeyboardEvent): void {
    const routed = this.menuMode !== 'none' || this.mode === 'coop';
    const b = routed ? slotForKey(e.code, this.allowCtrlDash) : null;
    const coopGame = this.mode === 'coop' && this.gameActive;
    if (e.repeat) {
      // Re-register held keys (they are cleared by releaseAll on pause/level-up) but skip edge actions.
      if (this.steers(e.code)) this.keys.add(e.code);
      if (this.gameActive && (this.steers(e.code) || this.does(e.code, 'dash'))) e.preventDefault();
      if (b && (coopGame || this.menuMode !== 'none')) e.preventDefault();
      return;
    }
    this.lastDevice = 'keyboard';
    this.keys.add(e.code);
    if (this.menuMode !== 'none' && b) {
      // Bound keys never reach the page (no button activation, no scrolling, no browser back).
      e.preventDefault();
      const action = b[this.menuMode];
      if (action) this.onMenu?.(b.slot, action);
    }
    if (coopGame) {
      // Co-op: only the owning pilot's dash, and no browser shortcut on any game key.
      if (b) {
        e.preventDefault();
        if (b.dash && this.slots.includes(b.slot)) this.dashQueuedBy[b.slot] = true;
        if (b.ult && this.slots.includes(b.slot)) this.ultQueuedBy[b.slot] = true;
      } else if (e.code === 'ControlRight' || e.code === 'Tab') {
        e.preventDefault();
      }
    } else if (this.gameActive) {
      if (this.does(e.code, 'dash')) {
        this.dashQueued = true;
        e.preventDefault();
      }
      if (this.does(e.code, 'ult')) {
        this.ultQueued = true;
        e.preventDefault();
      }
      if (this.steers(e.code)) e.preventDefault();
    }
    // In a menu these keys belong to the menu: Escape in Settings goes back to the pause, and not on into the fight.
    if (this.gameActive && PAUSE_KEYS.has(e.code)) this.pauseQueued = true;
  }

  private devicePos(e: PointerEvent): [number, number] {
    const rect = this.canvas!.getBoundingClientRect();
    return [(e.clientX - rect.left) * this.canvas!.width / Math.max(1, rect.width),
      (e.clientY - rect.top) * this.canvas!.height / Math.max(1, rect.height)];
  }

  private pointerDown(e: PointerEvent): void {
    if (!this.gameActive) return;
    const [x, y] = this.devicePos(e);
    if (this.mode === 'coop') {
      // Touch is solo-only; the mouse belongs to kbA, if kbA joined.
      if (e.pointerType !== 'mouse' || !this.slots.includes('kbA')) return;
    }
    if (e.pointerType === 'mouse') {
      this.lastDevice = 'mouse';
      if (e.button === 2) {
        if (this.mode === 'coop') this.dashQueuedBy.kbA = true;
        else this.dashQueued = true;
      } else if (e.button === 1) {
        e.preventDefault();
        if (this.mode === 'coop') this.ultQueuedBy.kbA = true;
        else this.ultQueued = true;
      } else if (e.button === 0) {
        this.mouseSteer = { active: true, x, y };
        this.canvas?.setPointerCapture(e.pointerId);
      }
      return;
    }
    this.lastDevice = 'touch';
    e.preventDefault();
    if (this.mode === 'table') {
      const { seat, dash } = this.seatHit(x, y), stick = this.sticks[seat];
      // As in solo: a second finger in the same half dashes too.
      if (dash || stick.active) this.seatDash[seat] = true;
      else this.grab(stick, e, x, y);
      return;
    }
    if (this.dashButtonHit(x, y)) {
      this.dashQueued = true;
      return;
    }
    if (this.ultButtonHit(x, y)) {
      this.ultQueued = true;
      return;
    }
    if (!this.stick.active) {
      this.grab(this.stick, e, x, y);
    } else {
      // A second finger anywhere dashes.
      this.dashQueued = true;
    }
  }

  private grab(stick: StickState, e: PointerEvent, x: number, y: number): void {
    Object.assign(stick, { active: true, id: e.pointerId, ox: x, oy: y, x, y });
    this.landed.set(stick, { x, y, t: performance.now() });
    this.canvas?.setPointerCapture(e.pointerId);
  }

  /** The stick this finger holds, if any. */
  private held(e: PointerEvent): StickState | undefined {
    return [this.stick, ...this.sticks].find((s) => s.active && s.id === e.pointerId);
  }

  private dropSticks(): void {
    for (const s of [this.stick, ...this.sticks]) s.active = false;
  }

  private pointerMove(e: PointerEvent): void {
    const [x, y] = this.devicePos(e);
    if (e.pointerType === 'mouse') {
      if (this.mouseSteer.active) {
        this.mouseSteer.x = x;
        this.mouseSteer.y = y;
      }
      return;
    }
    const stick = this.held(e);
    if (stick) {
      stick.x = x;
      stick.y = y;
      // Floating stick: drag the origin along when pulled far.
      const r = this.stickRadius;
      const dx = x - stick.ox;
      const dy = y - stick.oy;
      const d = Math.hypot(dx, dy);
      if (d > r) {
        stick.ox = x - (dx / d) * r;
        stick.oy = y - (dy / d) * r;
      }
    }
  }

  private pointerUp(e: PointerEvent): void {
    if (e.pointerType === 'mouse') {
      if (e.button === 0 || e.type !== 'pointerup') this.mouseSteer.active = false;
      return;
    }
    const stick = this.held(e);
    if (stick) {
      stick.active = false;
      stick.id = -1;
      if (e.type === 'pointerup') this.tap(stick, ...this.devicePos(e));
    }
  }

  /** One thumb is enough: lift it, and a tap dashes on, a flick dashes that way. */
  private tap(stick: StickState, x: number, y: number): void {
    const from = this.landed.get(stick)!;
    const flick = this.gameActive && tapped(x - from.x, y - from.y, performance.now() - from.t, this.stickRadius);
    if (!flick) return;
    if (stick === this.stick) this.dashQueued = true;
    else this.seatDash[this.sticks.indexOf(stick)] = true;
    if (flick.mx || flick.my) this.flicked.set(stick, flick);
  }

  /** Where this stick points: where it is held, or for one tick where it was flicked. */
  private pointing(stick: StickState): { mx: number; my: number } {
    const flick = this.flicked.get(stick);
    this.flicked.delete(stick);
    return flick ?? (stick.active ? touchVector(stick.x - stick.ox, stick.y - stick.oy, this.stickRadius) : { mx: 0, my: 0 });
  }

  /**
   * Polls every gamepad; call once per frame. Solo reads the first connected
   * pad exactly as before co-op; co-op routes each pad to its own slot.
   */
  pollGamepad(): void {
    const list = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    const seen: (Gamepad | null)[] = [null, null, null, null];
    let first = -1;
    for (const p of list) {
      if (!p || !p.connected || p.index < 0 || p.index > 3) continue;
      seen[p.index] = p;
      if (first < 0) first = p.index;
    }
    let changed = false;
    for (let i = 0; i < 4; i++) {
      const st = this.pads[i]!;
      const pad = seen[i];
      if (!pad) {
        if (st.connected) {
          st.connected = false;
          st.prev = [];
          st.navPrev = noNav();
          changed = true;
          const slot = INPUT_SLOTS[2 + i]!;
          if (this.mode === 'coop' && this.slots.includes(slot)) this.onSlotLost?.(slot);
        }
        st.axes.x = 0;
        st.axes.y = 0;
        continue;
      }
      if (!st.connected) changed = true;
      st.connected = true;
      this.pollPad(i, pad, i === first);
    }
    if (first < 0) {
      this.padAxes.x = 0;
      this.padAxes.y = 0;
    }
    if (changed) this.onPadsChanged?.();
  }

  private pollPad(i: number, pad: Gamepad, isFirst: boolean): void {
    const st = this.pads[i]!;
    const slot = INPUT_SLOTS[2 + i]!;
    const pressed = pad.buttons.map((b) => b.pressed || b.value > 0.5);
    const edge = (b: number) => !!pressed[b] && !st.prev[b];
    let ax = pad.axes[0] ?? 0;
    let ay = pad.axes[1] ?? 0;
    if (pressed[PAD.left]) ax = -1;
    if (pressed[PAD.right]) ax = 1;
    if (pressed[PAD.up]) ay = -1;
    if (pressed[PAD.down]) ay = 1;
    const mag = Math.hypot(ax, ay);
    if (mag < 0.2) {
      ax = 0;
      ay = 0;
    }
    st.axes.x = ax;
    st.axes.y = ay;
    const coop = this.mode === 'coop';
    if (isFirst && !coop) {
      this.padAxes.x = ax;
      this.padAxes.y = ay;
    }
    if (mag >= 0.2 || pressed.some(Boolean)) this.lastDevice = 'gamepad';
    if (this.gameActive && PAD_DASH_BUTTONS.some(edge)) {
      if (!coop) {
        if (isFirst) this.dashQueued = true;
      } else if (this.slots.includes(slot)) {
        this.dashQueuedBy[slot] = true;
      }
    }
    if (this.gameActive && PAD_ULT_BUTTONS.some(edge)) {
      if (!coop) {
        if (isFirst) this.ultQueued = true;
      } else if (this.slots.includes(slot)) {
        this.ultQueuedBy[slot] = true;
      }
    }
    // Pause: the first pad in solo, any pad in co-op.
    if (edge(PAD.start) && (isFirst || coop)) this.pauseQueued = true;

    const nav: GamepadNav = {
      up: ay < -0.6,
      down: ay > 0.6,
      left: ax < -0.6,
      right: ax > 0.6,
      confirm: !!pressed[PAD.a],
      back: !!pressed[PAD.b],
      alt: !!pressed[PAD.x],
      alt2: !!pressed[PAD.y],
    };
    const prev = st.navPrev;
    const navEdge: GamepadNav = {
      up: nav.up && !prev.up,
      down: nav.down && !prev.down,
      left: nav.left && !prev.left,
      right: nav.right && !prev.right,
      confirm: nav.confirm && !prev.confirm,
      back: nav.back && !prev.back,
      alt: nav.alt && !prev.alt,
      alt2: nav.alt2 && !prev.alt2,
    };
    st.navPrev = nav;
    st.prev = pressed;
    if (!Object.values(navEdge).some(Boolean)) return;
    if (this.menuMode !== 'none') {
      for (const [k, action] of NAV_ACTIONS) if (navEdge[k]) this.onMenu?.(slot, action);
    } else if (!this.gameActive && this.onPadNav && (isFirst || coop)) {
      this.onPadNav(navEdge);
    }
  }

  /** Whether somebody has pressed dash since the last tick that was read. */
  get dashWaiting(): boolean {
    return this.dashQueued || Object.values(this.dashQueuedBy).some(Boolean);
  }

  /** Reads the control state for one simulation tick (dash and ultimate are edge-triggered). */
  read(playerScreenX: number, playerScreenY: number): ControlInput {
    let mx = 0;
    let my = 0;
    for (const code of this.keys) {
      const v = this.steers(code);
      if (v) {
        mx += v[0];
        my += v[1];
      }
    }
    if (this.stick.active || this.flicked.has(this.stick)) {
      const move = this.pointing(this.stick);
      mx += move.mx;
      my += move.my;
    } else if (this.mouseSteer.active) {
      const dx = this.mouseSteer.x - playerScreenX;
      const dy = this.mouseSteer.y - playerScreenY;
      const d = Math.hypot(dx, dy);
      if (d > 12) {
        const k = Math.min(1, d / 120);
        mx += (dx / d) * k;
        my += (dy / d) * k;
      }
    }
    mx += this.padAxes.x;
    my += this.padAxes.y;
    const m = Math.hypot(mx, my);
    if (m > 1) {
      mx /= m;
      my /= m;
    }
    const dash = this.dashQueued;
    const ult = this.ultQueued;
    this.dashQueued = false;
    this.ultQueued = false;
    return { mx, my, dash, ult };
  }

  /**
   * Co-op: the control state of one pilot's device for one tick (dash and
   * ultimate are edge-triggered). The mouse steers kbA relative to that pilot's screen
   * position (device px).
   */
  readSlot(slot: InputSlot, playerScreenX: number, playerScreenY: number): ControlInput {
    let mx = 0;
    let my = 0;
    if (isPadSlot(slot)) {
      const st = this.pads[padIndex(slot)]!;
      if (st.connected) {
        mx += st.axes.x;
        my += st.axes.y;
      }
    } else {
      for (const code of this.keys) {
        const v = moveFor(slot, code);
        if (v) {
          mx += v[0];
          my += v[1];
        }
      }
      if (slot === 'kbA' && this.mouseSteer.active) {
        const dx = this.mouseSteer.x - playerScreenX;
        const dy = this.mouseSteer.y - playerScreenY;
        const d = Math.hypot(dx, dy);
        if (d > 12) {
          const k = Math.min(1, d / 120);
          mx += (dx / d) * k;
          my += (dy / d) * k;
        }
      }
    }
    const m = Math.hypot(mx, my);
    if (m > 1) {
      mx /= m;
      my /= m;
    }
    const dash = this.dashQueuedBy[slot];
    this.dashQueuedBy[slot] = false;
    const ult = this.ultQueuedBy[slot];
    this.ultQueuedBy[slot] = false;
    return { mx, my, dash, ult };
  }

  /** Table mode: the control state of the pilot at the bottom (0) or the top (1) of the screen for one tick. */
  readSeat(seat: 0 | 1): ControlInput {
    const s = this.sticks[seat], dash = this.seatDash[seat]!;
    this.seatDash[seat] = false;
    return { ...this.pointing(s), dash };
  }

  /** Solo (every device is P1), co-op with the joined devices in pid order, or two pilots at one touch screen. */
  setMode(mode: 'solo' | 'coop' | 'table', slots: readonly InputSlot[] = []): void {
    this.mode = mode;
    this.slots = mode === 'coop' ? [...slots] : [];
    this.releaseAll();
  }

  padConnected(i: number): boolean {
    return !!this.pads[i]?.connected;
  }

  /** Indices (0..3) of connected gamepads. */
  connectedPads(): number[] {
    const out: number[] = [];
    for (let i = 0; i < 4; i++) if (this.pads[i]!.connected) out.push(i);
    return out;
  }

  /** What a pilot is holding, for vibration. Solo goes by the device used last; the crew holds nothing. */
  outlet(pid: number): Outlet {
    if (this.mode === 'coop') {
      const slot = this.slots[pid];
      return slot && isPadSlot(slot) && this.padConnected(padIndex(slot)) ? padIndex(slot) : null;
    }
    if (pid > (this.mode === 'table' ? 1 : 0)) return null;
    if (this.lastDevice === 'touch') return 'phone';
    return this.lastDevice === 'gamepad' ? (this.connectedPads()[0] ?? null) : null;
  }

  anyGamepad(): boolean {
    return this.pads.some((p) => p.connected);
  }

  consumePause(): boolean {
    const p = this.pauseQueued;
    this.pauseQueued = false;
    return p;
  }

  clearQueued(): void {
    this.dashQueued = false;
    this.ultQueued = false;
    this.pauseQueued = false;
    this.flicked.clear();
    this.seatDash = [false, false];
    this.dashQueuedBy = noSlots();
    this.ultQueuedBy = noSlots();
  }

  /**
   * Drops pointer steering and queued actions when a menu opens. Held keys are
   * kept: keyup is tracked in every state, so a key still held when play
   * resumes keeps steering (they are cleared on window blur instead).
   */
  releaseAll(): void {
    this.dropSticks();
    this.mouseSteer.active = false;
    this.clearQueued();
  }

  isTouch(): boolean {
    return this.lastDevice === 'touch';
  }
}
