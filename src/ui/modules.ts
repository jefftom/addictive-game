/** Markup for the module bays, below the Workshop's permanent upgrades. */
import { formatNumber } from '../core/math';
import { MODULES, MODULE_BAYS, MODULE_IDS } from '../game/content/modules';
import type { ModuleId } from '../game/types';
import { BAY_RANKS, moduleBays } from '../meta/modules';
import type { SaveData } from '../meta/save';
import { esc } from './dom';

export const moduleNames = (ids: readonly ModuleId[]): string => ids.map((id) => MODULES[id].name).join(' + ');

export function modulesHtml(save: SaveData): string {
  const open = moduleBays(save.rank);
  const { owned, fitted } = save.modules;
  if (open === 0) return `<section class="mod-shop"><h3>Module bays</h3><p class="dim">🔒 Gasket opens the first one at rank ${BAY_RANKS[0]}. He has a back room full of parts nobody signed for.</p></section>`;
  const bays = Array.from({ length: MODULE_BAYS }, (_, i) => {
    const def = fitted[i] ? MODULES[fitted[i]] : null;
    if (i >= open) return `<span class="mod-bay locked">🔒 Rank ${BAY_RANKS[i]}</span>`;
    return def ? `<span class="mod-bay on" style="--oc:${def.color}">${esc(def.icon)} ${esc(def.name)}</span>` : '<span class="mod-bay">Empty bay</span>';
  });
  const cards = MODULE_IDS.map((id) => {
    const def = MODULES[id];
    const have = owned.includes(id);
    const on = fitted.includes(id);
    const can = have || save.cores >= def.cost;
    const foot = on ? '<b>Fitted</b><span>Take off</span>' : have ? `<span>${fitted.length >= open ? 'Swap in' : 'Fit'}</span>` : `<span class="cores">${formatNumber(def.cost)}</span>${can ? '<span>Buy</span>' : ''}`;
    return `<button class="mod-card${on ? ' on' : ''}${have ? ' owned' : ''}${can ? '' : ' poor'}" data-module="${id}" ${have ? `aria-pressed="${on}"` : ''} style="--oc:${def.color}">
      <span class="mod-icon">${esc(def.icon)}</span>
      <span class="mod-main"><b>${esc(def.name)}</b><span class="mod-pay">+ ${esc(def.pay)}</span><span class="mod-price">− ${esc(def.price)}</span></span>
      <span class="mod-foot">${foot}</span>
    </button>`;
  });
  return `<section class="mod-shop"><div class="mod-head"><h3>Module bays</h3><div class="mod-bays">${bays.join('')}</div></div>
    <p class="dim">Each part gives one thing and takes another. They fly in every normal and co-op run, but not in the Daily Run or in Trials.</p>
    <div class="mod-grid">${cards.join('')}</div></section>`;
}
