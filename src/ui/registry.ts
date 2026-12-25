/** The name on the hull: on cards, in the pause menu and on the results screen, and the registry of them all in the Ship's Log. */
import { NOUNS, WORDS, shipName } from '../game/content/names';
import { PASSIVES, PASSIVE_IDS } from '../game/content/passives';
import { WEAPONS, WEAPON_IDS } from '../game/content/weapons';
import type { PassiveId, PlayerRunStats, ShipName } from '../game/types';
import { REGISTRY_SIZE, freeName, nameRecipe, nameState, registered, type NameResult } from '../meta/registry';
import type { SaveData } from '../meta/save';
import { esc } from './dom';

/** On an evolution's card, while the ship has no name: what it would be called. */
export interface HullOffer {
  name: ShipName;
  fresh: boolean;
}

export const hullOfferHtml = (o: HullOffer | null): string =>
  o ? `<div class="hull-hint"><strong>${esc(shipName(o.name))}</strong><span>${o.fresh ? 'A new name for your hull' : 'That is what the crew will call you'}</span></div>` : '';

/** `strongest`: the passive that would count if a weapon evolved now. */
export function hullPauseHtml(run: Pick<PlayerRunStats, 'name'>, strongest: PassiveId | null): string {
  if (run.name) return `<p class="hull-name">${esc(shipName(run.name))}</p>`;
  return strongest ? `<p class="dim">No name on the hull yet. The first weapon to evolve gives it one: as things stand, The ${esc(WORDS[strongest])} …</p>` : '';
}

export function nameUnlocks(names: readonly NameResult[], save: SaveData): string {
  const news = names.filter((n) => n.first || n.gold);
  return news
    .map((n, i) => `<div class="unlock name-unlock"><b>${n.first ? 'NEW NAME' : 'FIRST WIN'}</b><span>${esc(shipName(n.name))}${n.first ? ` · ${registered(save)} of ${REGISTRY_SIZE}` : ''}</span>${i === 0 ? '<button class="btn btn-sm" data-act="registry">Registry</button>' : ''}</div>`)
    .join('');
}

export function registryHtml(save: SaveData): string {
  const have = registered(save), next = freeName(save);
  const plates = WEAPON_IDS.map((weapon) => {
    const w = WEAPONS[weapon];
    const states = PASSIVE_IDS.map((passive) => nameState(save, { weapon, passive }));
    const n = states.filter(Boolean).length;
    const words = PASSIVE_IDS.map((passive, i) => {
      const p = PASSIVES[passive], how = nameRecipe({ weapon, passive });
      return states[i]
        ? `<li class="${states[i] === 2 ? 'won' : 'flown'}" title="${esc(how)}">${esc(WORDS[passive])}${states[i] === 2 ? ' <i aria-label="won with it">★</i>' : ''}</li>`
        : `<li class="free" title="${esc(how)}" aria-label="Free: ${esc(how)}"><span aria-hidden="true">${esc(p.icon)}</span></li>`;
    }).join('');
    return `<section class="panel plate" tabindex="0" style="--gc:${w.color}"><div class="rank-row"><h3><span aria-hidden="true">${esc(w.icon)}</span> ${n > 0 ? esc(NOUNS[weapon]) : '???'}</h3><span class="eyebrow">${n}/${PASSIVE_IDS.length}</span></div><p class="dim">${esc(w.name)}</p><ul>${words}</ul></section>`;
  }).join('');
  return `<div class="panel guide-head">
      <div class="rank-row"><b>${have} of ${REGISTRY_SIZE} names</b><span class="dim">★ won with it</span></div>
      <div class="meter"><i style="width:${((have / REGISTRY_SIZE) * 100).toFixed(1)}%"></i></div>
      <p class="dim">The first weapon to evolve gives your ship its name. Your strongest passive at that moment does the rest.${next ? ` Still free: <b>${esc(shipName(next))}</b>. ${esc(nameRecipe(next))}.` : ' Every single one has flown. Gasket is out of paint.'}</p>
    </div><div class="plates">${plates}</div>`;
}
