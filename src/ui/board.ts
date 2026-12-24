/** Markup for the Fleet Board: the full table in the Ship's Log, and the places around a run on the results screen. */
import { formatNumber } from '../core/math';
import { RIVALS, boardPlace, nextRival, passedBy, rivalCores, type BoardResult, type Rival } from '../meta/board';
import type { SaveData } from '../meta/save';
import { characterById } from '../story/director';
import { esc, portrait } from './dom';

export const ordinal = (n: number): string => {
  const teen = n % 100 > 10 && n % 100 < 14;
  return `${n}${teen ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
};

/** `beaten` picks what they have to say. */
function rivalRow(r: Rival, place: number, beaten: boolean, side = ''): string {
  const c = characterById(r.id)!;
  return `<li class="board-row${beaten ? ' beaten' : ''}" style="--cc:${c.color}"><span class="board-place">${place}</span>${portrait(c, 'sm')}<span class="board-main"><b>${esc(c.name)}</b><span>${esc(beaten ? r.passed : r.boast)}</span></span><span class="board-score"><b>${formatNumber(r.score)}</b>${side}</span></li>`;
}

const youRow = (score: number, place: number, label: string): string =>
  `<li class="board-row you"><span class="board-place">${place}</span><span class="portrait sm" aria-hidden="true">▲</span><span class="board-main"><b>${label}</b></span><span class="board-score"><b>${formatNumber(score)}</b></span></li>`;

/** The place a rival holds once a score has been slotted in. */
const placeOf = (i: number, passed: number): number => RIVALS.length - i + (i < passed ? 1 : 0);

export function boardHtml(save: SaveData): string {
  const { best, paid } = save.board;
  const passed = passedBy(best);
  const rows = RIVALS.map((r, i) => rivalRow(r, placeOf(i, passed), i < passed, i < paid ? '' : `<span class="cores">+${rivalCores(i)}</span>`));
  if (best > 0) rows.splice(passed, 0, youRow(best, boardPlace(best), 'You'));
  return `<p class="dim">The high scores on the arcade cabinet in the galley, as set by the crew and by a few people who should not have been let in. Your best score from any run counts, a squad's too. Each place pays out once.</p>
    <ol class="board">${rows.reverse().join('')}</ol>`;
}

/** The next score up, where this one landed, and whoever it beat. */
export function boardResultHtml(b: BoardResult, coop: boolean): string {
  const passed = passedBy(b.score);
  const rows = [youRow(b.score, b.place, coop ? 'Your squad, this run' : 'You, this run')];
  if (b.next) rows.unshift(rivalRow(b.next, placeOf(passed, passed), false, `<span>${formatNumber(b.next.score - b.score + 1)} to go</span>`));
  const beaten = RIVALS[passed - 1];
  if (beaten) rows.push(rivalRow(beaten, placeOf(passed - 1, passed), true, b.fresh.includes(beaten) ? '<span class="board-new">Beaten!</span>' : ''));
  return `<div class="panel board-panel"><div class="rank-row"><h3>Fleet Board</h3><button class="btn btn-sm" data-act="board">All places</button></div><ol class="board">${rows.join('')}</ol></div>`;
}

/** One line for the title screen: who is next, and how far off. */
export function boardGoal(save: SaveData): string {
  const { best } = save.board;
  if (best <= 0) return '';
  const next = nextRival(best);
  const name = next && characterById(next.id)!.name;
  return `<p class="board-goal"><b>${ordinal(boardPlace(best))}</b> on the Fleet Board${next ? `. ${formatNumber(next.score - best + 1)} more beats ${esc(name!)}` : ', and nobody left to beat'}.</p>`;
}
