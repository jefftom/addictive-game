/** Markup for the House Rules screen, and how a mix is named elsewhere. */
import { formatNumber, formatTime } from '../core/math';
import { RULES, RULE_IDS } from '../game/content/rules';
import type { RuleId } from '../game/types';
import { HOUSE_CORES, houseBest, isBreak, mixesFlown } from '../meta/house';
import { isRow } from '../meta/row';
import { rowText } from './row';
import type { SaveData } from '../meta/save';
import { esc } from './dom';

export const ruleNames = (ids: readonly RuleId[]): string => ids.map((id) => RULES[id].name).join(' + ');

/** The title-screen button's right-hand side. */
export function houseMeta(save: SaveData): string {
  if (mixesFlown(save) === 0) return '<span class="badge badge-ice">NEW</span>';
  const n = save.house.on.length;
  return n > 0 ? `${n} ${n === 1 ? 'rule' : 'rules'} on` : 'Pick a mix';
}

/** The same for the short storm, which has a button of its own. */
export function breakMeta(save: SaveData): string {
  const best = houseBest(save, ['coffee'], 1);
  return best ? `4:00 · best ${formatNumber(best.score)}` : 'The whole storm in 4:00';
}

/** `dealt`: the mix was just drawn, so its cards arrive one after another. */
export function houseHtml(save: SaveData, coop: boolean, dealt: boolean): string {
  const { on } = save.house;
  const cards = RULE_IDS.map((id) => {
    const r = RULES[id];
    const i = on.indexOf(id);
    return `<button class="rule-card${i >= 0 ? ' on' : ''}${dealt && i >= 0 ? ' dealt' : ''}" data-rule="${id}" aria-pressed="${i >= 0}" style="--oc:${r.color};--i:${i}">
      <span class="trial-icon">${esc(r.icon)}</span>
      <span class="trial-main"><b>${esc(r.name)}</b><span>${esc(r.text)}</span></span>
    </button>`;
  });
  const best = ([1, 2, 3, 4] as const).flatMap((n) => {
    const rec = on.length > 0 ? houseBest(save, on, n) : null;
    return rec ? [`<li>${n === 1 ? 'Solo' : `${n} captains`}: ${rec.falls ? `<b>${rowText(rec.falls, on.includes('double') ? 4 : 7)}</b>` : `<b>${formatNumber(rec.score)}</b> · ${formatTime(rec.time)}`}</li>`] : [];
  });
  const now = `<div class="panel storm-now house-now">
      <div class="rank-row"><b>${on.length > 0 ? `${on.length} ${on.length === 1 ? 'rule' : 'rules'} on` : 'Nothing on yet'}</b></div>
      <p class="house-mix">${on.length > 0 ? esc(ruleNames(on)) : 'Switch on anything you like, or let the dice decide.'}</p>
      ${best.length > 0 ? `<div class="house-best"><span class="eyebrow">Best with this mix</span><ol>${best.join('')}</ol></div>` : ''}
      <button class="btn btn-gold" data-act="surprise"><span>Surprise me</span><span aria-hidden="true">⚄</span></button>
      <button class="btn btn-primary" data-act="fly" ${on.length > 0 ? '' : 'disabled'}><span>Fly solo</span></button>
      ${coop ? `<button class="btn btn-coop" data-act="fly-coop" ${on.length > 0 ? '' : 'disabled'}><span class="label">Co-op<span class="marks" aria-hidden="true">▲●■◆</span></span></button>` : ''}
      ${on.length > 0 ? '<button class="btn btn-sm" data-act="clear">Everything off</button>' : ''}
    </div>`;
  return `<p class="dim">Any mix, any number, and nothing at stake: a run pays ${HOUSE_CORES} cores a minute for ten minutes and keeps a best score of its own. ${isBreak(on) ? 'A Coffee Break on its own is a real run, only shorter: it earns rank and mastery too.' : isRow(on) ? "Captains' Row on its own has medals to win, and pays for every captain." : 'Records, missions, rank and unlocks stay exactly where they are.'}</p>
    <div class="storm-split"><div class="rule-grid">${cards.join('')}</div>${now}</div>`;
}
