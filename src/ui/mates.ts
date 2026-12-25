/** Markup for the wingmates: the bench in the Hangar, and the results panel. */
import { formatNumber } from '../core/math';
import { MATES, MATE_IDS, MAX_STARS } from '../game/content/mates';
import type { MateId } from '../game/types';
import type { World } from '../game/world';
import { isFound, mateStars, matesFound, nextStar, type MateGain } from '../meta/mates';
import type { SaveData } from '../meta/save';
import { mateIcon } from '../render/matefx';
import { MATE_STORY } from '../story/mates';
import { esc } from './dom';

const stars = (n: number): string => `<span class="mate-stars" role="img" aria-label="${n} of ${MAX_STARS} stars">${'★'.repeat(n)}<i>${'★'.repeat(MAX_STARS - n)}</i></span>`;

function bondHtml(save: SaveData, id: MateId): string {
  const next = nextStar(save, id);
  if (!next) return '<span class="dim">Best friends</span>';
  return `<div class="meter" style="--c:${MATES[id].color}"><i style="width:${(next.share * 100).toFixed(1)}%"></i></div><span class="dim">${formatNumber(Math.max(1, Math.ceil(next.left / 60)))} min together to the next star</span>`;
}

export function matesHtml(save: SaveData): string {
  const aboard = save.mates.aboard;
  const found = matesFound(save);
  const seats = MATE_IDS.map((id) => {
    const def = MATES[id];
    if (!isFound(save, id)) return `<span class="mate-seat empty" data-mate-art="${id}" role="img" aria-label="Someone still out there"><b>?</b></span>`;
    return `<button class="mate-seat${aboard === id ? ' on' : ''}" data-mate="${id}" data-mate-art="${id}" aria-pressed="${aboard === id}" aria-label="${esc(`${def.name}: ${def.text}`)}" style="--oc:${def.color}"><b>${esc(def.name)}</b>${stars(mateStars(save, id))}</button>`;
  }).join('');
  let about = '<p class="dim">Somebody is stranded out there. Watch for a pod frozen in crystal, and dash through it until it breaks.</p>';
  if (aboard) {
    const def = MATES[aboard];
    const n = mateStars(save, aboard);
    about = `<div class="mate-about" style="--oc:${def.color}">
      <p><b class="mate-name">${esc(def.name)}</b> <span class="dim">${esc(def.role)}</span></p>
      <p>${esc(def.text)}.</p>
      <div class="mate-bond">${bondHtml(save, aboard)}</div>
      <div class="mate-file">${MATE_STORY[aboard].file.map((t, i) => (i < n ? `<p>${esc(t)}</p>` : '')).join('')}${n < MAX_STARS ? `<p class="dim">🔒 More at ${n + 1} stars</p>` : ''}</div>
    </div>`;
  } else if (found > 0) about = '<p class="dim">You are flying alone. Pick someone to come along.</p>';
  return `<section class="panel mates">
    <div class="rank-row"><h3>Wingmate</h3><span class="eyebrow">${found} of ${MATE_IDS.length} rescued</span></div>
    <div class="mate-seats${found === 0 ? ' bare' : ''}">${seats}</div>
    ${about}
    ${found > 0 ? '<p class="dim mate-rule">Comes along on normal and co-op runs, but not on the Daily Run or in Trials.</p>' : ''}
  </section>`;
}

/** Results: who flew along, and what it did for the friendship. */
export function mateResultHtml(gains: readonly MateGain[], save: SaveData): string {
  if (gains.length === 0) return '';
  return `<div class="panel res-mates"><h3>${gains.some((g) => g.first) ? 'A new wingmate' : 'Wingmates'}</h3>${gains
    .map((g) => {
      const def = MATES[g.id];
      const note = g.first
        ? save.mates.aboard === g.id ? `${def.text}. Flies with you from now on.` : `${def.text}. Waiting for you in the Hangar.`
        : g.up > 0 ? `${g.stars} stars! ${MATE_STORY[g.id].file[g.stars - 1]}` : def.text;
      return `<div class="res-mate" style="--oc:${def.color}"><span class="mate-pic" data-mate-art="${g.id}"></span>
        <div><p><b class="mate-name">${esc(def.name)}</b> ${stars(g.stars)}${g.first ? ' <span class="badge badge-ice">NEW</span>' : ''}</p><p class="dim">${esc(note)}</p><div class="mate-bond">${bondHtml(save, g.id)}</div></div></div>`;
    })
    .join('')}${matesFound(save) > 1 ? '<button class="btn btn-sm" data-act="mates">Choose a wingmate</button>' : ''}</div>`;
}

export const mateNames = (world: World): string => world.mates.map((m) => MATES[m.id].name).join(' + ');

/** Paints the portraits into markup from this file. */
export function paintMates(root: HTMLElement, save: SaveData): void {
  root.querySelectorAll<HTMLElement>('[data-mate-art]').forEach((n) => {
    const id = n.dataset.mateArt as MateId;
    n.prepend(mateIcon(id, 112, isFound(save, id)));
  });
}
