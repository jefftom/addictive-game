import { MATE_IDS, MAX_STARS } from '../game/content/mates';
import { MODULE_BAYS, MODULE_IDS } from '../game/content/modules';
import { SHIP_IDS } from '../game/content/ships';
import { MAX_STORM } from '../game/content/storm';
import { ULTS } from '../game/content/ults';
import { WORKSHOP } from '../game/content/workshop';
import { GATEKEEPERS } from '../game/content/enemies';
import type { EnemyKind, MateConfig, ModuleId, ShipId, UltId } from '../game/types';
import { PACE_MAX, type PaceLine } from './board';

/**
 * A dare is a whole run setup and the score to beat, packed into a line of text: seed, ship, parts, weather
 * and how the score grew. Whoever pastes it flies the same ship in the same storm. The game sends it nowhere.
 */
export interface Dare {
  seed: number;
  ship: ShipId;
  ult: UltId;
  workshop: Record<string, number>;
  modules: ModuleId[];
  mate: MateConfig | null;
  rescue: MateConfig | null;
  rank: number;
  storm: number;
  /** The captain who had the ship's bell, when one did. */
  bell?: EnemyKind;
  /** The crew had packed lunch. */
  lunch?: true;
  line: PaceLine;
}

// ───────────────────────────── the code ─────────────────────────────

/** Starts every code. A new letter at the end means the layout below, or the order of any content table, has changed. */
const PREFIX = 'SHD-A';
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
/** One mark for every second pace sample is enough to race against. */
const THIN = 2;
const FINE = 1023;
/** In the place of a Storm Level: a captain with the ship's bell comes first, and the level after that. */
const BELL = 15;
/** The same, before any bell: there were lunchboxes at launch. */
const LUNCH = 14;
const ULT_IDS = Object.keys(ULTS) as UltId[];

class Bits {
  private pos = 0;
  constructor(private readonly bits: number[] = []) {}

  static from(code: string): Bits {
    return new Bits([...code].flatMap((c) => Array.from({ length: 6 }, (_, i) => (ALPHABET.indexOf(c) >> (5 - i)) & 1)));
  }

  put(value: number, size: number): void {
    const v = Math.max(0, Math.min(2 ** size - 1, Math.floor(value)));
    for (let i = size - 1; i >= 0; i--) this.bits.push(Math.floor(v / 2 ** i) % 2);
  }

  /** NaN once the code has run out. */
  take(size: number): number {
    let v = 0;
    for (let i = 0; i < size; i++) v = v * 2 + (this.bits[this.pos++] ?? NaN);
    return v;
  }

  /** Characters read so far. */
  get read(): number {
    return Math.ceil(this.pos / 6);
  }

  toString(): string {
    let out = '';
    for (let i = 0; i < this.bits.length; i += 6) out += ALPHABET[parseInt(this.bits.slice(i, i + 6).join('').padEnd(6, '0'), 2)];
    return out;
  }
}

/** Catches a code that lost a character on the way. */
function checksum(body: string): string {
  let h = 7;
  for (const c of body) h = (h * 67 + ALPHABET.indexOf(c) + 1) % 4093;
  return ALPHABET[h >> 6]! + ALPHABET[h & 63]!;
}

const putMate = (b: Bits, m: MateConfig | null): void => {
  b.put(m ? MATE_IDS.indexOf(m.id) + 1 : 0, 4);
  b.put(m?.stars ?? 0, 2);
};

function takeMate(b: Bits): MateConfig | null | undefined {
  const i = b.take(4);
  const stars = b.take(2);
  if (i === 0) return null;
  const id = MATE_IDS[i - 1];
  return id && stars >= 1 && stars <= MAX_STARS ? { id, stars } : undefined;
}

export function encodeDare(d: Dare): string {
  const b = new Bits();
  b.put(d.seed, 32);
  b.put(SHIP_IDS.indexOf(d.ship), 4);
  b.put(ULT_IDS.indexOf(d.ult), 4);
  for (const w of WORKSHOP) b.put(Math.min(w.maxLevel, d.workshop[w.id] ?? 0), 3);
  for (let i = 0; i < MODULE_BAYS; i++) b.put(d.modules[i] ? MODULE_IDS.indexOf(d.modules[i]!) + 1 : 0, 5);
  putMate(b, d.mate);
  putMate(b, d.rescue);
  b.put(d.rank, 6);
  if (d.lunch) b.put(LUNCH, 4);
  if (d.bell) {
    b.put(BELL, 4);
    b.put(GATEKEEPERS.indexOf(d.bell), 3);
  }
  b.put(d.storm, 4);
  b.put(d.line.time, 14);
  b.put(d.line.score, 40);
  const marks = d.line.at.filter((_, i) => i % THIN === THIN - 1);
  b.put(marks.length, 7);
  // Scores double every minute, so they are kept as a share of the final one's logarithm.
  const top = Math.log1p(d.line.score);
  for (const s of marks) b.put(top > 0 ? Math.round((Math.log1p(s) / top) * FINE) : 0, 10);
  const body = b.toString();
  return PREFIX + checksum(body) + body;
}

/** Finds a dare in whatever was pasted: the bare code, a link or a whole message. */
export function decodeDare(text: string): Dare | null {
  const flat = text.replace(/\s+/g, '');
  for (let at = flat.indexOf(PREFIX); at >= 0; at = flat.indexOf(PREFIX, at + 1)) {
    const code = /^[-\w]*/.exec(flat.slice(at + PREFIX.length))![0];
    const d = readCode(code.slice(0, 2), code.slice(2));
    if (d) return d;
  }
  return null;
}

function readCode(sum: string, body: string): Dare | null {
  const b = Bits.from(body);
  const seed = b.take(32);
  const ship = SHIP_IDS[b.take(4)];
  const ult = ULT_IDS[b.take(4)];
  const workshop: Record<string, number> = {};
  let fair = true;
  for (const w of WORKSHOP) {
    const level = b.take(3);
    if (level > w.maxLevel) fair = false;
    if (level > 0) workshop[w.id] = level;
  }
  const modules: ModuleId[] = [];
  for (let i = 0; i < MODULE_BAYS; i++) {
    const n = b.take(5);
    if (n === 0) continue;
    const id = MODULE_IDS[n - 1];
    if (!id || modules.includes(id)) fair = false;
    else modules.push(id);
  }
  const mate = takeMate(b);
  const rescue = takeMate(b);
  const rank = b.take(6);
  let storm = b.take(4);
  const lunch = storm === LUNCH;
  if (lunch) storm = b.take(4);
  let bell: EnemyKind | undefined;
  if (storm === BELL) {
    bell = GATEKEEPERS[b.take(3)];
    if (!bell) fair = false;
    storm = b.take(4);
  }
  const time = b.take(14);
  const score = b.take(40);
  const n = b.take(7);
  if (!fair || !ship || !ult || mate === undefined || rescue === undefined || !(rank >= 1) || !(storm <= MAX_STORM) || !(time > 0) || !(score > 0) || !(n * THIN <= PACE_MAX)) return null;
  const top = Math.log1p(score);
  const marks = Array.from({ length: n }, () => Math.expm1((b.take(10) / FINE) * top));
  if (marks.some((v) => Number.isNaN(v)) || checksum(body.slice(0, b.read)) !== sum) return null;
  // The samples left out sat between their neighbours, on the curve and not on the straight line.
  const line: number[] = [];
  marks.forEach((v, i) => line.push(Math.expm1((Math.log1p(marks[i - 1] ?? 0) + Math.log1p(v)) / 2), v));
  return { seed, ship, ult, workshop, modules, mate, rescue, rank, storm, ...(bell ? { bell } : {}), ...(lunch ? { lunch } : {}), line: { at: line, time, score } };
}

// ───────────────────────────── the ones you were sent ─────────────────────────────

export interface DareRecord {
  code: string;
  tries: number;
  best: number;
}

/** How many dares the Trials screen remembers. */
export const KEPT_DARES = 6;

export function normalizeDares(raw: unknown): DareRecord[] {
  if (!Array.isArray(raw)) return [];
  const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  const out: DareRecord[] = [];
  for (const r of raw as Partial<DareRecord>[]) {
    const d = typeof r?.code === 'string' ? decodeDare(r.code) : null;
    if (!d) continue;
    const code = encodeDare(d);
    if (!out.some((o) => o.code === code)) out.push({ code, tries: num(r.tries), best: num(r.best) });
  }
  return out.slice(0, KEPT_DARES);
}
