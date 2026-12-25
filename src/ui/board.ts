/** Markup for the Fleet Board: the full table in the Ship's Log, and the places around a run on the results screen. */
import { formatNumber } from '../core/math';
import { RIVALS, boardPlace, passedBy, rivalCores, type BoardResult, type Rival } from '../meta/board';
import { freshlyPassed, isMate, ladder, mates, nameOf, type Among, type Mate } from '../meta/captains';
import { PLAYER_MARKS } from '../game/content/coop';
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

/** Another captain on this device. They stand between the crew without taking a place from anybody. */
const mateRow = (m: Mate, beaten: boolean, side = '', day: string | null = null): string =>
  `<li class="board-row mate${beaten ? ' beaten' : ''}" style="--cc:${m.color}"><span class="board-place"></span><span class="portrait sm" aria-hidden="true">${PLAYER_MARKS[m.captain.captain.seat]}</span><span class="board-main"><b>${esc(m.name)}</b><span>Rank ${m.captain.rank}, best ${day ? 'in this Daily' : 'solo run'}</span></span><span class="board-score"><b>${formatNumber(m.score)}</b>${side}</span></li>`;

const youRow = (score: number, place: number, label: string, seat = 0): string =>
  `<li class="board-row you"><span class="board-place">${place}</span><span class="portrait sm" aria-hidden="true">${PLAYER_MARKS[seat]}</span><span class="board-main"><b>${label}</b></span><span class="board-score"><b>${formatNumber(score)}</b></span></li>`;

/** The place a rival holds once a score has been slotted in. */
const placeOf = (i: number, passed: number): number => RIVALS.length - i + (i < passed ? 1 : 0);

export function boardHtml(save: SaveData): string {
  const { best, paid } = save.board;
  const passed = passedBy(best);
  const all = ladder(save);
  const rows = all.map((r) => {
    if (isMate(r)) return mateRow(r, r.score < save.stats.bestScore);
    const i = RIVALS.indexOf(r);
    return rivalRow(r, placeOf(i, passed), i < passed, i < paid ? '' : `<span class="cores">+${rivalCores(i)}</span>`);
  });
  if (best > 0) rows.splice(passedBy(best, all), 0, youRow(best, boardPlace(best), save.crew.length > 0 ? esc(nameOf(save)) : 'You', save.captain.seat));
  return `<p class="dim">The high scores on the arcade cabinet in the galley, as set by the crew and by a few people who should not have been let in. Your best score from any run counts, a squad's too. Each place pays out once.${save.crew.length > 0 ? ' The other captains on this device are here with the best they have flown alone.' : ''}</p>
    <ol class="board">${rows.reverse().join('')}</ol>`;
}

/** The next score up, where this one landed, and whoever it beat. `among`: how the other captains come into it, if they do. */
export function boardResultHtml(b: BoardResult, save: SaveData, among?: Among): string {
  const coop = !among;
  const passed = passedBy(b.score);
  const rows = [youRow(b.score, b.place, coop ? 'Your squad, this run' : 'You, this run', coop ? 0 : save.captain.seat)];
  const toGo = (r: Rival): string => `<span>${formatNumber(r.score - b.score + 1)} to go</span>`;
  if (b.next) rows.unshift(rivalRow(b.next, placeOf(passed, passed), false, toGo(b.next)));
  const ahead = among && mates(save, among.day).find((m) => m.score >= b.score);
  if (ahead) rows.splice(b.next && b.next.score <= ahead.score ? 0 : rows.length - 1, 0, mateRow(ahead, false, toGo(ahead), among!.day));
  // Whoever sits in the same chair is listed for as long as it is news.
  const beaten: Rival[] = among ? freshlyPassed(save, b.score, among) : [];
  if (passed > 0) beaten.push(RIVALS[passed - 1]!);
  for (const r of beaten.sort((x, y) => y.score - x.score)) {
    if (isMate(r)) rows.push(mateRow(r, true, '<span class="board-new">Beaten!</span>', among!.day));
    else rows.push(rivalRow(r, placeOf(passed - 1, passed), true, b.fresh.includes(r) ? '<span class="board-new">Beaten!</span>' : ''));
  }
  return `<div class="panel board-panel"><div class="rank-row"><h3>Fleet Board</h3><button class="btn btn-sm" data-act="board">All places</button></div><ol class="board">${rows.join('')}</ol></div>`;
}

/** One line for the title screen: who is next, and how far off. */
export function boardGoal(save: SaveData): string {
  const { best } = save.board;
  if (best <= 0) return '';
  // A squad's score counts against the crew, but another captain has to be beaten alone.
  const solo = save.stats.bestScore, crew = RIVALS.find((r) => r.score >= best), mate = mates(save).find((m) => m.score >= solo);
  const nearest = mate && (!crew || mate.score - solo <= crew.score - best) ? mate : crew;
  const goal = !nearest ? ', and nobody left to beat'
    : nearest === mate && solo < best ? `. ${formatNumber(mate.score + 1)} on your own beats ${esc(mate.name)}`
    : `. ${formatNumber(nearest.score - best + 1)} more beats ${esc(nearest === mate ? mate.name : characterById(nearest.id)!.name)}`;
  return `<p class="board-goal"><b>${ordinal(boardPlace(best))}</b> on the Fleet Board${goal}.</p>`;
}
