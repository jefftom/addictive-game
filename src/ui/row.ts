/** Captains' Row outside the run: its card on the Trials screen, and the splits afterwards. */
import { ENEMIES } from '../game/content/enemies';
import { MEDAL_NAMES } from '../game/content/trials';
import { formatTime } from '../core/math';
import { doorOpen } from '../meta/doors';
import type { RunSummary } from '../meta/progression';
import { TRAILS } from '../meta/rank';
import { ROW_LENGTH, rowBest, rowClock, rowGoal, rowMedal } from '../meta/row';
import type { SaveData } from '../meta/save';
import { SHIPS } from '../game/content/ships';
import { esc } from './dom';
import { MEDAL_COLORS, pips } from './trials';

/** "4:21.3", or how far down the line the attempt got. */
export const rowText = (falls: readonly number[], of = ROW_LENGTH): string => (falls.length >= of ? rowClock(falls[falls.length - 1]!) : `${falls.length} of ${of}`);

export function rowCard(save: SaveData): string {
  if (!doorOpen(save, 'row')) return '';
  const best = rowBest(save), have = rowMedal(best), goal = rowGoal(have);
  const next = !goal
    ? `<span class="trial-goal" style="--mc:${MEDAL_COLORS[3]}">All medals won</span>`
    : `<span class="trial-goal" style="--mc:${MEDAL_COLORS[goal.medal]}">${goal.name} ${goal.at ? `at ${formatTime(goal.at)}` : 'for all seven'}</span>`;
  return `<button class="trial-card row-card" data-act="row" style="--oc:#ffb0a0">
      <span class="trial-icon">♛</span>
      <span class="trial-main"><b>Captains' Row</b><span>All seven captains, one after another, against the clock. You fly the ${esc(SHIPS[save.ship].name)} with everything from your Workshop, and every card counts twice.${have > 0 ? '' : ` Beat them all and the ${TRAILS.carpet.name} trail is yours.`}</span></span>
      <span class="trial-foot">${pips(have)}${next}<span class="trial-best">${best ? `Best ${rowText(best)}` : 'About five minutes'}</span></span>
    </button>`;
}

const short = (name: string): string => name.split(' + ').map((n) => n.replace(/^(The|Madame|Overlord) /, '')).join(' + ');
const colorOf = (name: string): string => Object.values(ENEMIES).find((e) => name.startsWith(e.name))?.color ?? '#ffffff';

/** Everyone in line, when each of them fell, and how that compares with the best attempt so far. */
export function rowResult(sum: RunSummary): string {
  const { row } = sum.result, meta = sum.row;
  if (!row || !meta) return '';
  const cells = row.cast.map((name, i) => {
    const t = row.falls[i];
    const was = meta.before?.[i];
    const gap = t !== undefined && was !== undefined ? t - was : null;
    const by = gap === null ? '' : `<i class="${gap <= 0 ? 'up' : 'down'}">${gap <= 0 ? '▲' : '▼'}${Math.abs(gap).toFixed(1)}s</i>`;
    return `<li class="${t === undefined ? 'left' : 'beaten'}" style="--cc:${colorOf(name)}"><b><span aria-hidden="true">♛</span> ${esc(short(name))}</b><span class="num">${t === undefined ? '–' : rowClock(t)}</span>${by}</li>`;
  });
  const { medal, gained } = meta;
  const won = gained ? `<span class="row-medal" style="--mc:${MEDAL_COLORS[medal]}">${MEDAL_NAMES[medal]}</span>` : '';
  return `<div class="panel row-splits"><div class="rank-row"><h3>Captain by captain</h3>${won}</div><ol>${cells.join('')}</ol></div>`;
}
