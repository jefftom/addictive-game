/** Markup for the ship's bell: who has it, and what became of it in a run. */
import { BOSS_SCHEDULE } from '../game/content/enemies';
import type { EnemyKind } from '../game/types';
import { bellHolder, midName, type BellNews } from '../meta/bell';
import type { SaveData } from '../meta/save';
import { esc } from './dom';

/** The bell of render/bell.ts, for a line of text. */
export const BELL_ICON = '<svg class="bell-icon" viewBox="-10 -1 20 21" aria-hidden="true"><circle cx="0" cy="2" r="1.7"/><circle class="clapper" cx="0" cy="16.4" r="2"/><path d="M-2 4.2Q-5.6 5-5.6 9.8-5.6 12.8-8.2 15H8.2Q5.6 12.8 5.6 9.8 5.6 5 2 4.2Z"/></svg>';

const GATES = ['first', 'second', 'third'];
/** Which gate a captain minds, or stands in at. */
export const gateOf = (by: EnemyKind): string => GATES[BOSS_SCHEDULE.findIndex((b) => b.kind === by || b.understudy.kind === by)]!;

/** The line on the button that starts a run; empty while the bell hangs where it belongs. */
export const bellCall = (save: SaveData): string => {
  const by = bellHolder(save);
  return by ? `${by} has your bell` : '';
};

export function bellResultHtml(news: BellNews | null, save: SaveData): string {
  if (!news) return '';
  const { by } = save.bell;
  const parts = [
    news.back ? `<b>The bell is home</b><span>You won it back from ${esc(midName(news.back))}. It is back on its hook on the bridge.</span>` : '',
    news.taken && by
      ? `<b>${esc(news.taken)} ${news.back ? 'took it straight back' : news.from ? 'has your bell now' : "has your ship's bell"}</b><span>${
          news.from && !news.back ? `Won from ${esc(midName(news.from))} at cards. ` : ''
        }They will be at the ${gateOf(by)} gate on your next run, wearing it. Beat them and it comes home.</span>`
      : '',
  ].filter(Boolean);
  return `<div class="panel bell-line${news.taken ? '' : ' home'}">${BELL_ICON}<div>${parts.map((p) => `<p>${p}</p>`).join('')}</div>${news.taken ? '' : '<button class="btn btn-sm btn-gold" data-act="bridge">Ring it</button>'}</div>`;
}
