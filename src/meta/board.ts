import { formatNumber } from '../core/math';
import { STORY } from '../story/script';
import type { SaveData } from './save';

/**
 * The Fleet Board: the high-score table of the old arcade cabinet in the crew's galley. Everyone on it is a
 * character from the story (ids in story/script.ts), and the game says so. It is a ladder to climb in every
 * run, not a leaderboard of other players.
 */
export interface Rival {
  id: string;
  /** For the HUD. */
  short: string;
  score: number;
  /** Only for those who have no place in the cast. */
  color?: string;
  /** What they say about their score, and what they say once you have beaten it. */
  boast: string;
  passed: string;
}

/** Lowest first. Score roughly doubles every minute of a good run, so the places come at a steady beat. */
export const RIVALS: readonly Rival[] = [
  { id: 'biscuit', short: 'BISCUIT', score: 1_000, boast: 'Mrrp. (Fell asleep on the fire button. New record.)', passed: 'Mrrp. (Has pushed the cabinet off the table.)' },
  { id: 'static', short: 'TILLY', score: 3_000, boast: 'I was answering a call at the same time! Three calls!', passed: 'You beat me! I am telling everyone! On every frequency!' },
  { id: 'wink', short: 'W.I.N.K.', score: 7_500, boast: 'My high score is a true work of art-ificial intelligence!', passed: 'Outscored by a human! I need a moment to re-boot my ego!' },
  { id: 'gasket', short: 'GASKET', score: 16_000, boast: 'Played it with a spanner. The left button has not been the same since.', passed: 'Fine flying! Now put the joystick back where you found it!' },
  { id: 'warden', short: 'THE WARDEN', score: 32_000, boast: 'Score filed, stamped and countersigned. Please do not exceed it.', passed: 'You have exceeded a posted limit. There will be a form.' },
  { id: 'gauge', short: 'LT. GAUGE', score: 60_000, boast: 'A statistically respectable score. I have the statistics.', passed: 'I have recalculated. You are now above average. Slightly.' },
  { id: 'rampart', short: 'RAMPART', score: 100_000, boast: 'I kept stopping to check that the little ships were all right!', passed: 'THAT is my lamb! Come here! No, ALL the way here!' },
  { id: 'loom', short: 'MADAME LOOM', score: 160_000, boast: 'I would have scored more, but the joystick was a dreadful green.', passed: 'Beaten me, have you? In THOSE colours? How brave.' },
  { id: 'starling', short: 'STARLING', score: 250_000, boast: 'I did it... for the galaxy. And for the free refills.', passed: 'You have surpassed me... as every student must. Eventually.' },
  { id: 'magpie', short: 'THE MAGPIE', score: 400_000, boast: 'Scored it? No, no. Bought it! Lovely thing, one previous owner!', passed: 'Sold! To the pilot with the very fast thumbs!' },
  { id: 'hotwire', short: 'HOTWIRE', score: 650_000, boast: 'Did the whole thing on one dash! Okay, forty! Forty dashes!', passed: 'No way! Best of three? Best of three hundred?' },
  { id: 'hydra', short: 'THE HYDRA', score: 1_000_000, boast: 'One score. Three heads. We do not discuss who was steering.', passed: 'Glom lost it. Glim says Glom lost it. Glam was at lunch.' },
  { id: 'ironwake', short: 'IRONWAKE', score: 1_600_000, boast: 'Did not move for ten minutes. The enemy got tired.', passed: 'Hm. Good.' },
  { id: 'metronome', short: 'THE METRONOME', score: 2_500_000, boast: 'Two and a half million, in four-four time, and not one rushed note.', passed: 'Faster than me. Not better. Faster.' },
  { id: 'nocturne', short: 'NOCTURNE', score: 4_000_000, boast: 'nobody saw me set this score. that is the whole point.', passed: 'you found me. i was never here. neither was that score.' },
  { id: 'voidheart', short: 'THE VOID HEART', score: 6_500_000, boast: 'My Sweet Prism put me on the board. He said it was just for fun.', passed: 'That rude little ship again! Are they eating enough?' },
  { id: 'facetius', short: 'FACETIUS', score: 9_999_999, boast: 'THE HIGHEST SCORE THAT FITS. I TYPED IT IN MYSELF.', passed: 'THAT IS TOO MANY DIGITS. WHO ALLOWED MORE DIGITS?' },
];

const COLORS = new Map(STORY.characters.map((c) => [c.id, c.color]));
const NAMES = new Map(STORY.characters.map((c) => [c.id, c.name]));
/** A friend's dare has no place in the cast, so it gets a colour nobody on the board wears. */
export const DARE_COLOR = '#ff6fd8';
export const rivalColor = (r: Rival): string => r.color ?? COLORS.get(r.id) ?? DARE_COLOR;

export interface BoardState {
  /** Best score in any mode but the Trials: solo, Daily or a squad's. */
  best: number;
  /** Rivals already paid for. */
  paid: number;
}

/** What stood between a score and the next place, when it was not much and the place is still to be won. */
export function boardClose(score: number, best: number): string | null {
  const r = nextRival(score);
  if (!r || best > r.score || score < r.score * 0.85) return null;
  const n = r.score - Math.floor(score) + 1;
  return `${formatNumber(n)} ${n === 1 ? 'point' : 'points'} short of beating ${NAMES.get(r.id) ?? r.short} on the Fleet Board.`;
}

export const passedBy = (score: number, ladder = RIVALS): number => ladder.filter((r) => score > r.score).length;

/** 1 = top. There is one more place than there are rivals: yours. */
export const boardPlace = (score: number): number => RIVALS.length + 1 - passedBy(score);

export const nextRival = (score: number): Rival | null => RIVALS[passedBy(score)] ?? null;

/** Cores for passing rival number `i` for the first time. */
export const rivalCores = (i: number): number => 10 + i * 5;

export function normalizeBoard(raw: unknown, save: Pick<SaveData, 'stats' | 'coop'>): BoardState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof BoardState, unknown>>;
  const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  const best = Math.max(num(r.best), num(save.stats.bestScore), ...Object.values(save.coop.best).map(num));
  // Older saves start on the place they had already earned.
  return { best, paid: raw ? Math.min(num(r.paid), passedBy(best)) : passedBy(best) };
}

export interface BoardResult {
  score: number;
  place: number;
  next: Rival | null;
  /** Rivals passed for the first time, lowest first, and the cores for them. */
  fresh: Rival[];
  cores: number;
}

export function applyBoard(save: SaveData, score: number): BoardResult {
  const b = save.board;
  b.best = Math.max(b.best, score);
  const fresh = RIVALS.slice(b.paid, passedBy(b.best));
  let cores = 0;
  for (const _ of fresh) cores += rivalCores(b.paid++);
  return { score, place: boardPlace(score), next: nextRival(score), fresh, cores };
}

// ───────────────────────────── pace ─────────────────────────────

/** Your best run as it unfolded: the score at every `PACE_STEP` seconds, and where it ended. */
export interface PaceLine {
  at: number[];
  time: number;
  score: number;
}

export const PACE_STEP = 10;
export const PACE_MAX = 180;

export function normalizePaceLine(raw: unknown): PaceLine | null {
  const l = raw as Partial<PaceLine> | null | undefined;
  const ok = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  return l && Array.isArray(l.at) && l.at.length <= PACE_MAX && l.at.every(ok) && ok(l.time) && ok(l.score) ? { at: l.at, time: l.time, score: l.score } : null;
}

export function normalizePace(raw: unknown): Record<string, PaceLine> {
  const out: Record<string, PaceLine> = {};
  for (const key of ['1', '2', '3', '4']) {
    const line = normalizePaceLine((raw as Record<string, unknown> | undefined)?.[key]);
    if (line) out[key] = line;
  }
  return out;
}

export class PaceTape {
  readonly at: number[] = [];

  frame(time: number, score: number): void {
    while (this.at.length < PACE_MAX && time >= (this.at.length + 1) * PACE_STEP) this.at.push(Math.round(score));
  }
}

/** Seconds ahead of the line (negative = behind): when did that run have this score? Null before it means anything, and once it is beaten or over. */
export function paceLead(line: PaceLine, time: number, score: number): number | null {
  if (time < 30 || time >= line.time || score >= line.score) return null;
  let t0 = 0;
  let s0 = 0;
  for (let i = 0; i <= line.at.length; i++) {
    const last = i === line.at.length;
    const t1 = last ? line.time : (i + 1) * PACE_STEP;
    const s1 = last ? line.score : line.at[i]!;
    if (score < s1) return t0 + ((score - s0) / (s1 - s0)) * (t1 - t0) - time;
    t0 = t1;
    s0 = s1;
  }
  return line.time - time;
}

// ───────────────────────────── the climb, live ─────────────────────────────

/** What the HUD shows of it. */
export interface ChaseHud {
  /** Null at the top of the board. */
  next: Rival | null;
  /** Progress from the last rival's score to the next one's. */
  k: number;
  /** Whole seconds ahead of (or behind) the run being raced; null when there is nothing to compare. */
  lead: number | null;
  /** Whose run that is. */
  against: 'BEST' | 'THEM';
  /** Just overtaken, and how long that stays up. */
  passed: Rival | null;
  passedT: number;
}

const PASSED_SHOW = 2;

/** Follows a run from outside the simulation. */
export class Chase {
  readonly tape = new PaceTape();
  readonly hud: ChaseHud;
  private count = 0;
  private leadT = 0;

  /** `line` is the run to race, if there is one, and `ladder` who there is to overtake, lowest first. */
  constructor(private readonly line: PaceLine | null, private readonly ladder: readonly Rival[] = RIVALS, against: ChaseHud['against'] = 'BEST') {
    this.hud = { next: ladder[0]!, k: 0, lead: null, against, passed: null, passedT: 0 };
  }

  /** Returns the highest rival overtaken this frame, if any. */
  frame(time: number, score: number, dt: number): Rival | null {
    this.tape.frame(time, score);
    const h = this.hud;
    if (h.passedT > 0) h.passedT = Math.max(0, h.passedT - dt);
    const n = passedBy(score, this.ladder);
    const from = n > 0 ? this.ladder[n - 1]!.score : 0;
    h.next = this.ladder[n] ?? null;
    h.k = h.next ? (score - from) / (h.next.score - from) : 1;
    // Once a second is enough, and it keeps the number still.
    this.leadT -= dt;
    if (this.leadT <= 0) {
      this.leadT = 1;
      const lead = this.line ? paceLead(this.line, time, score) : null;
      h.lead = lead === null ? null : Math.round(lead);
    }
    if (n <= this.count) return null;
    this.count = n;
    h.passed = this.ladder[n - 1]!;
    h.passedT = PASSED_SHOW;
    return h.passed;
  }
}
