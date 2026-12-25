import { formatNumber, formatTime } from '../core/math';
import { SHIPS } from '../game/content/ships';
import { SHIP_ULT } from '../game/content/ults';
import { makeRunConfig } from '../game/runconfig';
import type { RunConfig } from '../game/types';
import { PACE_STEP, type PaceLine, type Rival } from './board';
import { KEPT_DARES, encodeDare, type Dare, type DareRecord } from './darecode';
import { baseCores } from './progression';
import type { SaveData } from './save';

/** A run shorter than this is nothing to brag about. */
export const DARE_MIN = 60;

// ───────────────────────────── flying one ─────────────────────────────

/** The dare a finished solo run makes; null when there is nothing in it to beat, or a helping hand was on: a friend would fly it without. */
export function dareFrom(cfg: RunConfig, line: PaceLine): Dare | null {
  if (cfg.players.length > 1 || cfg.players[0]!.assist || cfg.rules.length > 0 || cfg.trial || line.time < DARE_MIN || line.score < 1) return null;
  return {
    seed: cfg.seed,
    ship: cfg.ship,
    ult: cfg.players[0]!.ult ?? SHIP_ULT[cfg.ship],
    workshop: cfg.workshop,
    modules: [...cfg.modules],
    mate: cfg.mate,
    rescue: cfg.rescue,
    rank: Math.min(63, cfg.rank),
    storm: cfg.storm,
    ...(cfg.bell ? { bell: cfg.bell } : {}),
    ...(cfg.lunch ? { lunch: true } : {}),
    line: { at: [...line.at], time: Math.floor(line.time), score: Math.floor(line.score) },
  };
}

export const dareConfig = (d: Dare): RunConfig => makeRunConfig(d);

/** Stands on the ladder where the Fleet Board's rivals would. */
export const dareRival = (d: Dare): Rival => ({ id: 'dare', short: 'THE DARE', score: d.line.score, boast: '', passed: '' });

/** Puts a dare at the top of the list, new or not. */
export function keepDare(save: SaveData, d: Dare): DareRecord {
  const code = encodeDare(d);
  const rec = save.dares.find((r) => r.code === code) ?? { code, tries: 0, best: 0 };
  save.dares = [rec, ...save.dares.filter((r) => r !== rec)].slice(0, KEPT_DARES);
  return rec;
}

export const dareBeaten = (d: Dare, best: number): boolean => best > d.line.score;

/** Who was in front at the end of a minute. */
export type Lead = 'you' | 'them';

export function leads(line: PaceLine, mine: PaceLine): Lead[] {
  const at = (l: PaceLine, minute: number): number => l.at[(minute * 60) / PACE_STEP - 1] ?? l.score;
  const n = Math.max(1, Math.ceil(Math.max(line.time, mine.time) / 60));
  return Array.from({ length: n }, (_, i) => (at(mine, i + 1) > at(line, i + 1) ? 'you' : 'them'));
}

export interface DareSummary {
  dare: Dare;
  score: number;
  time: number;
  beaten: boolean;
  /** It had not been beaten before this attempt. */
  first: boolean;
  tries: number;
  best: number;
  newBest: boolean;
  /** When their final score was passed, to the nearest pace sample. */
  passedAt: number | null;
  cores: number;
  leads: Lead[];
}

/**
 * Books an attempt. The ship was somebody else's, so it pays the cores a run is worth and leaves records,
 * missions, rank and unlocks alone.
 */
export function applyDare(save: SaveData, d: Dare, mine: PaceLine): DareSummary {
  const rec = keepDare(save, d);
  const was = rec.best;
  rec.tries++;
  rec.best = Math.max(was, Math.floor(mine.score));
  const past = mine.at.findIndex((s) => dareBeaten(d, s));
  const cores = baseCores(mine.score, mine.time, 1);
  save.cores += cores;
  save.stats.coresEarned += cores;
  return {
    dare: d, score: mine.score, time: mine.time, cores,
    beaten: dareBeaten(d, mine.score), first: !dareBeaten(d, was),
    tries: rec.tries, best: rec.best, newBest: was > 0 && mine.score > was,
    passedAt: past < 0 ? null : (past + 1) * PACE_STEP,
    leads: leads(d.line, mine),
  };
}

// ───────────────────────────── sending one ─────────────────────────────

/** Only for a page with an address of its own: a link opened elsewhere has to lead back to the game. */
export function dareLink(page: { protocol: string; origin: string; pathname: string }, code: string): string | null {
  return /^https?:$/.test(page.protocol) ? `${page.origin}${page.pathname}?dare=${code}` : null;
}

/** The message, for the player to send however they like. `strip`: the run card's squares. */
export function dareText(d: Dare, strip: string, link: string | null, answer = false): string {
  const code = encodeDare(d);
  return [
    `SHARDSTORM · ${answer ? 'Dare beaten! Now beat' : 'I dare you to beat'} ${formatNumber(d.line.score)}`,
    ...(strip ? [strip] : []),
    `${formatTime(d.line.time)} in the ${SHIPS[d.ship].name}${d.storm > 0 ? `, Storm Level ${d.storm}` : ''}. Same ship, same parts, same storm for you.`,
    link ?? `In the game: paste this whole message on the title screen, or under Trials.\n${code}`,
  ].join('\n');
}
