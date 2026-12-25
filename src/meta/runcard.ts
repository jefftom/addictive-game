import { RULES } from '../game/content/rules';
import { shipName } from '../game/content/names';
import { SHIPS } from '../game/content/ships';
import { VICTORY_TIME } from '../game/content/enemies';
import type { World } from '../game/world';
import { formatNumber, formatTime } from '../core/math';
import { dailyInfo } from './daily';
import type { RunResult } from './result';
import { rowClock } from './row';
import { pilotName } from './names';

/** What a minute of the run is remembered for. 'none' = never flown. */
export type MinuteMark = 'clean' | 'hit' | 'captain' | 'lost' | 'none';

const GLYPHS: Record<MinuteMark, string> = { clean: '🟦', hit: '🟧', captain: '⭐', lost: '💥', none: '⬛' };

/** Watches a run from outside the simulation and keeps one mark per minute. */
export class RunTape {
  private seen: MinuteMark[] = [];
  /** Minutes in a whole run: ten, or four on a Coffee Break. */
  private minutes = VICTORY_TIME / 60;

  frame(world: World): void {
    this.minutes = VICTORY_TIME / 60 / world.pace;
    const i = Math.floor(world.time / 60);
    if (i >= this.minutes) return;
    let mark = this.seen[i] ?? 'clean';
    for (const ev of world.events) {
      if (ev.t === 'bossdead') mark = 'captain';
      else if (ev.t === 'hurt' && mark === 'clean') mark = 'hit';
    }
    this.seen[i] = mark;
  }

  /** Every minute of the run; `time` and `lost` say where it ended, if it was before the storm did. */
  marks(time: number, lost: boolean): MinuteMark[] {
    const end = Math.floor(time / 60);
    return Array.from({ length: this.minutes }, (_, i) => (i > end ? 'none' : i === end && lost ? 'lost' : this.seen[i] ?? 'clean'));
  }
}

export const markStrip = (marks: readonly MinuteMark[]): string => marks.map((m) => GLYPHS[m]).join('');

/** The card as plain text, for the player to paste wherever they like. The game sends it nowhere. */
export function runCard(r: RunResult, marks: readonly MinuteMark[]): string {
  const pilots = r.players ?? 1;
  const mode = r.daily && r.dailyDate ? `Daily ${r.dailyDate} · ${dailyInfo(r.dailyDate).modifier.name}` : pilots > 1 ? `Co-op · ${pilots} pilots` : r.victory ? 'Victory' : 'Solo run';
  const beaten = r.bossesKilled.length;
  const flown = [
    pilots > 1 ? '' : SHIPS[r.ship].name,
    pilots === 1 && r.names?.[0] ? shipName(r.names[0]) : '',
    r.storm ? `Storm Level ${r.storm}` : '',
    r.assisted ? 'with a helping hand' : '',
    beaten && !r.row ? `${beaten} ${beaten === 1 ? 'captain' : 'captains'} beaten` : '',
  ].filter(Boolean);
  return [
    `SHARDSTORM · ${mode}`,
    ...(r.house ? [`House rules: ${r.house.map((id) => RULES[id].name).join(' + ')}`] : []),
    r.row ? r.row.cast.map((_, i) => (i < r.row!.falls.length ? '👑' : i === r.row!.falls.length ? '💥' : '⬛')).join('') : markStrip(marks),
    `${r.victory ? '🏆 ' : ''}${r.row && r.victory ? rowClock(r.row.falls.at(-1)!) : formatTime(r.time)} · ${formatNumber(r.score)} pts · ${formatNumber(r.maxCombo)} combo`,
    ...(flown.length ? [flown.join(' · ')] : []),
    ...(r.awards ? [r.awards.map((a, i) => `${pilotName(i)} ${a.name}`).join(' · ')] : []),
  ].join('\n');
}

/** Read out in place of the strip. */
export function marksLabel(marks: readonly MinuteMark[]): string {
  const n = (m: MinuteMark): number => marks.filter((x) => x === m).length;
  const say = (k: number, one: string, many: string): string => (k === 0 ? '' : `${k} ${k === 1 ? one : many}`);
  return `Minute by minute: ${[say(n('clean'), 'minute without a hit', 'minutes without a hit'), say(n('hit'), 'minute with hits', 'minutes with hits'), say(n('captain'), 'captain beaten', 'captains beaten'), n('lost') ? `lost in minute ${marks.indexOf('lost') + 1}` : ''].filter(Boolean).join(', ')}`;
}
