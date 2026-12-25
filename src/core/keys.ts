/** What a captain on their own can put on a key of their choice, next to the usual ones. */
export const KEY_ACTIONS = ['up', 'left', 'down', 'right', 'dash', 'ult'] as const;
export type KeyAction = (typeof KEY_ACTIONS)[number];
export const KEY_ACTION_NAMES: Record<KeyAction, string> = { up: 'Up', left: 'Left', down: 'Down', right: 'Right', dash: 'Dash', ult: 'Ultimate' };

/** Physical keys (KeyboardEvent.code) by what they do. A key in here does nothing else any more. */
export type OwnKeys = Partial<Record<KeyAction, string>>;

/** Pausing always works, and nobody can lock themselves out of the browser's or the system's keys. */
const TAKEN = /^(Escape|KeyP|Tab|F\d+|Meta.*|Alt.*|Control.*|OS.*|ContextMenu|CapsLock|NumLock|ScrollLock|PrintScreen|Pause|Backspace|Delete|Unidentified)$/;
export const bindable = (code: string): boolean => /^[A-Za-z][A-Za-z0-9]{0,23}$/.test(code) && !TAKEN.test(code);

/** `code` for `action`, taken from whatever it did before. No code: the usual keys only. */
export function withKey(keys: OwnKeys, action: KeyAction, code: string | null): OwnKeys {
  const out: OwnKeys = {};
  for (const a of KEY_ACTIONS) if (a !== action && keys[a] && keys[a] !== code) out[a] = keys[a];
  if (code && bindable(code)) out[action] = code;
  return out;
}

export function normalizeKeys(raw: unknown): OwnKeys {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return KEY_ACTIONS.reduce<OwnKeys>((keys, a) => (typeof r[a] === 'string' ? withKey(keys, a, r[a] as string) : keys), {});
}

const NAMES: Record<string, string> = {
  Space: 'SPACE', Enter: 'ENTER', NumpadEnter: 'NUM ↵', ShiftLeft: 'L-SHIFT', ShiftRight: 'R-SHIFT', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`',
  NumpadAdd: 'NUM +', NumpadSubtract: 'NUM -', NumpadMultiply: 'NUM *', NumpadDivide: 'NUM /', NumpadDecimal: 'NUM .',
  PageUp: 'PG UP', PageDown: 'PG DN', IntlBackslash: '<',
};

/** What is printed on the keys, where the browser knows: the game goes by where a key is, and a French W says Z. */
let printed: ReadonlyMap<string, string> | null = null;

export async function readLayout(): Promise<void> {
  const keyboard = typeof navigator === 'undefined' ? undefined : (navigator as unknown as { keyboard?: { getLayoutMap?(): Promise<ReadonlyMap<string, string>> } }).keyboard;
  // Refused inside a frame, for one: then it is the names every keyboard has had so far.
  printed = (await keyboard?.getLayoutMap?.().catch(() => null)) ?? printed;
}

export function keyName(code: string): string {
  const real = printed?.get(code);
  if (real && real.trim()) return real.toUpperCase();
  if (NAMES[code]) return NAMES[code];
  return code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'NUM ').toUpperCase();
}

/** What dashes and what fires the ultimate without anybody having set anything. The first one is what the hints name. */
export const USUAL_KEYS: Record<'dash' | 'ult', readonly string[]> = { dash: ['Space', 'ShiftLeft', 'ShiftRight', 'KeyK', 'KeyJ'], ult: ['KeyQ', 'KeyE', 'KeyF', 'Slash', 'Enter'] };

/** The key to name for `action`: the captain's own, or the first of the usual ones that does nothing else now. */
export function hintKey(keys: OwnKeys, action: 'dash' | 'ult'): string {
  const taken = Object.values(keys), usual = USUAL_KEYS[action];
  return keyName(keys[action] ?? usual.find((c) => !taken.includes(c)) ?? usual[0]!);
}

/** What to steer with: the ways that are whole, and the captain's own four if there are that many. */
export function hintSteer(keys: OwnKeys): string[] {
  const moves = ['up', 'left', 'down', 'right'] as const, taken = Object.values(keys);
  const free = (...codes: string[]): boolean => !codes.some((c) => taken.includes(c));
  const own = moves.every((m) => keys[m]) ? [moves.map((m) => keyName(keys[m]!)).join(' ')] : [];
  const ways = [...own, ...(free('KeyW', 'KeyA', 'KeyS', 'KeyD') ? [wasd()] : []), ...(free('ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight') ? ['arrows'] : [])];
  return ways.length > 0 ? ways : [wasd()];
}

/** "WASD", or what those four keys say on this keyboard. */
export const wasd = (): string => ['KeyW', 'KeyA', 'KeyS', 'KeyD'].map(keyName).join('');
