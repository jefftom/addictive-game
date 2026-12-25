/** Markup for the Trials list and the screen after each attempt. */
import { formatNumber } from '../core/math';
import { MEDAL_NAMES, TRIALS, TRIAL_IDS, type Medal, type TrialDef } from '../game/content/trials';
import { SHIPS } from '../game/content/ships';
import type { TrialId } from '../game/types';
import { ghostFlies } from '../meta/ghosts';
import { achievementDef } from '../meta/achievements';
import { isShipUnlocked } from '../meta/progression';
import { TRAILS } from '../meta/rank';
import type { SaveData } from '../meta/save';
import { MAX_MEDALS, MEDAL_CORES, medalCount, nextMedal, trialOpen, type TrialSummary } from '../meta/trials';
import { dareWaiting } from './dares';
import { esc } from './dom';

export const MEDAL_COLORS = ['#6b6a86', '#e0935a', '#cfd8ea', '#ffd23f'] as const;

/** "34.2 s" or "120". */
export function trialValue(def: TrialDef, value: number): string {
  return def.goal === 'most' ? formatNumber(value) : `${value.toFixed(1)} s`;
}

const medal = (m: Medal, cls = ''): string => `<span class="medal ${cls}" style="--mc:${MEDAL_COLORS[m]}" role="img" aria-label="${MEDAL_NAMES[m]}"></span>`;

export const pips = (have: number): string => `<span class="medal-pips">${([1, 2, 3] as Medal[]).map((m) => medal(m, m <= have ? 'sm' : 'sm off')).join('')}</span>`;

/** The title-screen button's right-hand side. */
export function trialsMeta(save: SaveData): string {
  const n = medalCount(save);
  if (dareWaiting(save)) return '<span class="badge">DARE</span>';
  return n === 0 ? '<span class="badge badge-ice">NEW</span>' : `${n}/${MAX_MEDALS} medals`;
}

export function trialsHtml(save: SaveData): string {
  const n = medalCount(save);
  const cards = TRIAL_IDS.map((id) => {
    const def = TRIALS[id];
    const have = save.trials[id];
    const open = trialOpen(save, id);
    const next = nextMedal(id, have?.medal ?? 0);
    const goal = !open
      ? `<span class="trial-goal">🔒 ${def.needs - n} more ${def.needs - n === 1 ? 'medal' : 'medals'}</span>`
      : next
        ? `<span class="trial-goal" style="--mc:${MEDAL_COLORS[next.medal]}">${next.name} at ${trialValue(def, next.at)}</span>`
        : `<span class="trial-goal" style="--mc:${MEDAL_COLORS[3]}">All medals won</span>`;
    return `<button class="trial-card${open ? '' : ' locked'}" data-trial="${id}" ${open ? '' : 'disabled'} style="--oc:${def.color}">
      <span class="trial-icon">${esc(def.icon)}</span>
      <span class="trial-main"><b>${esc(def.name)}</b><span>${esc(def.text)}</span></span>
      <span class="trial-foot">${pips(have?.medal ?? 0)}${goal}<span class="trial-best">${have ? `Best ${trialValue(def, have.best)}` : `${def.limit} s`}</span></span>
    </button>`;
  });
  const trail = TRAILS.laurel;
  return `<p class="dim">Short, sharp and the same for everyone: a fixed ship, fixed guns and no upgrades. ${n < (trail.medals ?? 0) ? `Collect ${trail.medals} medals to unlock the ${trail.name} trail.` : `The ${trail.name} trail is yours.`}</p>
    <div class="trial-grid">${cards.join('')}</div>`;
}

/** The trial after this one that can be flown (wraps round). */
export function followingTrial(save: SaveData, id: TrialId): TrialId | null {
  const i = TRIAL_IDS.indexOf(id);
  for (let k = 1; k < TRIAL_IDS.length; k++) {
    const next = TRIAL_IDS[(i + k) % TRIAL_IDS.length]!;
    if (trialOpen(save, next)) return next;
  }
  return null;
}

/** One line on how close it was, and what to do about it. */
export function trialVerdict(r: TrialSummary): string {
  const def = TRIALS[r.id];
  const next = nextMedal(r.id, r.medal);
  if (!next) return 'Nobody asks a gold medallist for more.';
  if (def.goal === 'fastest') return r.done ? `${(r.value - next.at).toFixed(1)} s off ${next.name.toLowerCase()}.` : `Finish it first: ${next.name.toLowerCase()} is ${trialValue(def, next.at)}.`;
  const gap = next.at - r.value;
  return def.goal === 'longest' ? `${gap.toFixed(1)} s short of ${next.name.toLowerCase()}.` : `${formatNumber(gap)} short of ${next.name.toLowerCase()}.`;
}

/** How to keep the ship this was flown in, for a pilot who does not have it yet. */
export function keepShip(save: SaveData, id: TrialId): string {
  const { ship } = TRIALS[id];
  if (isShipUnlocked(save, ship)) return '';
  const def = SHIPS[ship];
  const prog = def.unlockAchievement ? achievementDef(def.unlockAchievement)?.progress?.(save) : null;
  return `Want to keep the ${def.name}? ${def.unlockText}${prog ? ` (${formatNumber(prog[0])}/${formatNumber(prog[1])})` : ''}.`;
}

/** `reel`: the box with the highlights. */
export function trialEndHtml(r: TrialSummary, save: SaveData, touch: boolean, reel = ''): string {
  const def = TRIALS[r.id];
  const following = followingTrial(save, r.id);
  const missed = def.goal === 'fastest' && !r.done;
  const best = save.trials[r.id]?.best;
  const keep = keepShip(save, r.id);
  const news = [
    ...r.gained.map((m) => `<div class="unlock trial-unlock"><b style="color:${MEDAL_COLORS[m]}">${MEDAL_NAMES[m]}</b><span>+${MEDAL_CORES[m]} ◈</span></div>`),
    ...r.opened.map((id) => `<div class="unlock trial-unlock"><b>New trial</b><span>${esc(TRIALS[id].name)}</span></div>`),
    ...r.trails.map((id) => `<div class="unlock trial-unlock"><b>New trail</b><span>${esc(TRAILS[id].name)}, in Settings</span></div>`),
  ].join('');
  return `<div class="panel modal-box trial-end${r.gained.length > 0 ? ' won' : ''}">
    <div><div class="eyebrow">Trial · ${esc(SHIPS[def.ship].name)}</div><h2>${esc(def.name)}</h2></div>
    <div class="trial-score">
      ${medal(r.medal, 'big')}
      <div><b class="num">${missed ? 'DNF' : trialValue(def, r.value)}</b><span>${missed ? 'Did not finish' : def.goal === 'most' ? esc(def.unit) : r.medal > 0 ? `${MEDAL_NAMES[r.medal]} medal` : 'No medal yet'}</span></div>
      <div class="trial-was">${r.newBest && r.prevBest !== null ? '<em>New best</em>' : ''}${best !== undefined ? `Best ${trialValue(def, best)}` : ''}</div>
    </div>
    <p>${esc(trialVerdict(r))} ${r.medal === 0 ? `<span class="dim">${esc(def.tip)}</span>` : ''}</p>
    <ol class="trial-ladder">${([1, 2, 3] as Medal[]).map((m) => `<li class="${m <= r.medal ? 'on' : ''}" style="--mc:${MEDAL_COLORS[m]}">${medal(m, m <= r.medal ? 'sm' : 'sm off')} ${trialValue(def, def.medals[m - 1]!)}</li>`).join('')}</ol>
    ${news}
    ${keep ? `<p class="dim trial-keep">${esc(keep)}</p>` : ''}
    ${r.newBest && save.settings.ghost && ghostFlies(r.id) ? '<p class="dim trial-ghost">This attempt flies along as your ghost from now on.</p>' : ''}
    <div class="modal-actions">
      <button class="btn btn-primary" data-act="retry">Fly it again${touch ? '' : ' <span class="key">R</span>'}</button>
      ${following ? `<button class="btn" data-act="next" data-next="${following}">Next: ${esc(TRIALS[following].name)}</button>` : ''}
      <button class="btn" data-act="list">All trials${touch ? '' : ' <span class="key">ESC</span>'}</button>
    </div>
    ${reel}
  </div>`;
}
