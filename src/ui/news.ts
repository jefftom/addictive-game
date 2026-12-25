/** Markup for the results: the ships a run has won, and the short lists at the end of the screen. */
import { SHIPS } from '../game/content/ships';
import type { ShipId } from '../game/types';
import type { AchievementDef } from '../meta/achievements';
import { steamDescription } from '../platform/achievements';
import { STORY } from '../story/script';
import { esc } from './dom';

/** The best news a run can bring, so it comes first, with a picture and a button that takes it out at once. */
export function newShipsHtml(ids: readonly ShipId[], canFly: boolean): string {
  if (ids.length === 0) return '';
  return `<div class="res-ships" role="group" aria-label="${ids.length === 1 ? 'A new ship' : `${ids.length} new ships`}">${ids
    .map((id) => {
      const def = SHIPS[id];
      return `<div class="panel res-newship" style="--sc:${def.color}">
        <div class="ship-art" data-new-ship="${id}"></div>
        <div><span class="badge badge-ice">NEW SHIP</span><h3>${esc(def.name)}</h3><p class="dim">${esc(STORY.vessels[id].className)}</p><p>${esc(def.trait)}</p></div>
        ${canFly ? `<button class="btn btn-sm" data-fly="${id}" aria-label="Fly the ${esc(def.name)} now">Fly it now</button>` : ''}
      </div>`;
    })
    .join('')}</div>`;
}

/** Everything earned on the way. A ship that came with one has had its own card above. */
export function featsHtml(done: readonly AchievementDef[]): string {
  if (done.length === 0) return '';
  return `<div class="panel res-feats"><div class="rank-row"><h3>${done.length === 1 ? 'Achievement' : 'Achievements'}</h3><span class="eyebrow">+${done.length}</span></div>
    <ul>${done.map((a) => `<li><b>${esc(a.name)}</b> <span class="dim">${esc(steamDescription(a.text))}</span></li>`).join('')}</ul></div>`;
}

export const missionDoneHtml = (done: readonly { text: string; reward: number }[]): string =>
  done.map((m) => `<div class="mission done"><span class="m-text">${esc(m.text)}</span><span class="m-reward">+${m.reward} ◈</span></div>`).join('');
