/** Markup for the long-term goals: the Storm Level ladder, the Field Guide and ship mastery. */
import { formatNumber } from '../core/math';
import { SHIPS } from '../game/content/ships';
import { MAX_STORM, STORM_RULES, stormCores, stormPrize, stormScore, stormToughness } from '../game/content/storm';
import { ULTS } from '../game/content/ults';
import type { ShipId } from '../game/types';
import { GUIDE, GUIDE_GROUPS, guideFound, nextGuidePrize } from '../meta/guide';
import {
  LEND_MASTERY,
  MASTERY_XP,
  MAX_MASTERY,
  PAINT_MASTERY,
  fittedUlt,
  masteryFraction,
  masteryLevel,
  masteryReward,
  paintOf,
  shipMastery,
  ultChoices,
  wornPaint,
} from '../meta/mastery';
import { PAINT_IDS } from '../meta/paint';
import type { MasteryGain, RunSummary } from '../meta/progression';
import { STORM_RANK } from '../meta/rank';
import { knownShips } from '../meta/progression';
import type { SaveData } from '../meta/save';
import { esc } from './dom';

export const stormName = (level: number): string => STORM_RULES[level]?.name ?? '';

const percent = (k: number): string => `+${Math.round(k * 100)}%`;

export function stormHtml(save: SaveData): string {
  const { unlocked, level, won } = save.storm;
  const known = knownShips(save);
  const rows = STORM_RULES.map((rule, i) => {
    const open = i <= unlocked;
    const ships = known.filter((id) => (won[id] ?? -1) >= i);
    const marks = known.map((id) => `<i class="${ships.includes(id) ? 'on' : ''}" style="--sc:${SHIPS[id].color}"></i>`).join('');
    const prize = i > 0 && ships.length === 0 ? `<span class="storm-prize">First win +${stormPrize(i)} ◈</span>` : '';
    return `<button class="storm-row${i === level ? ' sel' : ''}${open ? '' : ' locked'}" data-storm="${i}" aria-pressed="${i === level}" ${open ? '' : 'disabled'}>
      <span class="storm-num">${i}</span>
      <span class="storm-main"><b>${esc(rule.name)}</b><span>${esc(rule.text)}</span></span>
      <span class="storm-side">${open ? prize || '<span class="storm-prize won">Won</span>' : '🔒'}<span class="storm-ships" title="${ships.length ? `Won with: ${esc(ships.map((id) => SHIPS[id].name).join(', '))}` : 'Not won yet'}">${marks}</span></span>
    </button>`;
  });
  const intro =
    unlocked === 0
      ? `Hold the line for 10:00 once, or reach rank ${STORM_RANK}, to open the ladder.`
      : 'Each level keeps every rule below it and toughens enemies a little more. Win on the highest one you have open to unlock the next. The Daily Run always flies at Fair Weather.';
  const rules = [...STORM_RULES.slice(1, level + 1).map((r) => r.text), `Enemy hulls and damage ${percent(stormToughness(level) - 1)}`].map((t) => `<li>${esc(t)}</li>`).join('');
  const now = `<div class="panel storm-now">
      <div class="rank-row"><b>Level ${level}</b><span class="eyebrow">${esc(stormName(level))}</span></div>
      <div class="storm-pay"><span>${percent(stormScore(level) - 1)} score</span><span>${percent(stormCores(level))} cores</span></div>
      <ul>${level > 0 ? rules : `<li>${esc(STORM_RULES[0]!.text)}</li>`}</ul>
      <button class="btn btn-primary" data-act="launch"><span>Launch solo</span></button>
    </div>`;
  return `<p class="dim">${intro}</p>
    <div class="storm-split"><div class="storm-ladder">${rows.join('')}</div>${now}</div>`;
}

/** The title-screen button's right-hand side. */
export function stormMeta(save: SaveData): string {
  const { unlocked, level, won } = save.storm;
  if (unlocked === 0) return '🔒 Win once';
  const best = Math.max(-1, ...Object.values(won));
  const fresh = unlocked > best && unlocked > level;
  return fresh ? `<span class="badge badge-ice">LEVEL ${unlocked} OPEN</span>` : `${level} · ${esc(stormName(level))}`;
}

export function guideHtml(save: SaveData): string {
  const found = guideFound(save);
  const prize = nextGuidePrize(save);
  const groups = GUIDE_GROUPS.map(({ id, title }) => {
    const entries = GUIDE.filter((g) => g.group === id);
    const have = entries.filter((g) => save.guide.seen[g.key]).length;
    const counted = id === 'enemy' || id === 'captain';
    const cards = entries
      .map((g) => {
        const n = save.guide.seen[g.key] ?? 0;
        return n > 0
          ? `<div class="guide-card" tabindex="0" style="--gc:${g.color}"><span class="guide-icon">${esc(g.icon)}</span><div><b>${esc(g.name)}</b>${counted ? `<span class="guide-n">×${formatNumber(n)}</span>` : ''}<p>${esc(g.text)}</p></div></div>`
          : `<div class="guide-card unknown" tabindex="0"><span class="guide-icon">?</span><div><b>Not met yet</b><p>${esc(g.hint)}</p></div></div>`;
      })
      .join('');
    return `<section class="guide-group"><div class="rank-row"><h3>${esc(title)}</h3><span class="eyebrow">${have}/${entries.length}</span></div><div class="guide-grid">${cards}</div></section>`;
  }).join('');
  return `<div class="panel guide-head">
      <div class="rank-row"><b>${found} of ${GUIDE.length} entries</b><span class="dim">${prize ? `${prize.need - found} more for <span class="cores">${formatNumber(prize.cores)}</span>` : 'Complete. Lt. Gauge has laminated it.'}</span></div>
      <div class="meter"><i style="width:${((found / GUIDE.length) * 100).toFixed(1)}%"></i></div>
    </div>${groups}`;
}

/** Hangar card: mastery meter, and what it has opened up so far. */
export function masteryHtml(save: SaveData, ship: ShipId): string {
  const xp = save.mastery[ship] ?? 0;
  const level = masteryLevel(xp);
  const next = level < MAX_MASTERY ? `Next: ${masteryReward(ship, level + 1)}` : 'Mastered';
  const ults = ultChoices(save, ship);
  const fitted = fittedUlt(save, ship);
  const worn = wornPaint(save, ship);
  const ultRow =
    ults.length > 1
      ? `<div class="swap-row" role="group" aria-label="Ultimate">${ults
          .map((id) => `<button class="swap${id === fitted ? ' on' : ''}" data-ult="${id}" data-ship="${ship}" aria-pressed="${id === fitted}" title="${esc(ULTS[id].name)}">${ULTS[id].icon}</button>`)
          .join('')}</div>`
      : '';
  const paints = PAINT_IDS.filter((p) => shipMastery(save, ship) >= PAINT_MASTERY[p]);
  const paintRow =
    paints.length > 1
      ? `<div class="swap-row" role="group" aria-label="Paint">${paints
          .map((p) => {
            const { name, color } = paintOf(ship, p);
            return `<button class="swap paint${p === worn ? ' on' : ''}" style="--pc:${color}" data-paint="${p}" data-ship="${ship}" aria-pressed="${p === worn}" aria-label="${esc(name)}" title="${esc(name)}"></button>`;
          })
          .join('')}</div>`
      : '';
  return `<div class="mastery">
    <div class="rank-row"><span class="eyebrow">Mastery ${level}</span><span class="dim num">${level < MAX_MASTERY ? `${formatNumber(xp)} / ${formatNumber(MASTERY_XP[level]!)}` : '★'}</span></div>
    <div class="meter"><i style="width:${(masteryFraction(xp) * 100).toFixed(1)}%"></i></div>
    <div class="dim mastery-next">${esc(next)}</div>
    ${ultRow}${paintRow}
  </div>`;
}

/** Results screen: a mastery meter for the ship just flown. */
export function masteryGainHtml(m: MasteryGain): string {
  const level = masteryLevel(m.after);
  return `<div style="margin-top:12px">
    <div class="rank-row"><span class="eyebrow">${esc(SHIPS[m.ship].name)} · mastery ${level}</span><span class="dim num">+${formatNumber(m.after - m.before)} XP</span></div>
    <div class="meter" style="--c:${SHIPS[m.ship].color};margin-top:6px"><i style="width:${(masteryFraction(m.after) * 100).toFixed(1)}%"></i></div>
  </div>`;
}

/** Results screen: unlock lines for the ladder, mastery and the guide. */
export function goalUnlocks(sum: RunSummary): string[] {
  const out: string[] = [];
  const { opened } = sum.storm;
  if (opened !== null && opened <= MAX_STORM) {
    out.push(`<div class="unlock storm-unlock"><b>STORM LEVEL ${opened}</b><span>${esc(stormName(opened))}: ${esc(STORM_RULES[opened]!.text)}</span><button class="btn btn-sm" data-act="storm">Take it on</button></div>`);
  }
  for (const m of sum.mastery) {
    for (const u of m.levelUps) out.push(`<div class="unlock"><b>MASTERY ${u.level}</b><span>${esc(SHIPS[m.ship].name)}: ${esc(u.reward)}</span></div>`);
  }
  const names = sum.discoveries.map((d) => d.name);
  if (names.length > 0) {
    const shown = names.slice(0, 5).map(esc).join(', ');
    out.push(`<div class="unlock guide-unlock"><b>FIELD GUIDE +${names.length}</b><span>${shown}${names.length > 5 ? ` and ${names.length - 5} more` : ''}</span><button class="btn btn-sm" data-act="guide">Open</button></div>`);
  }
  return out;
}

export const lendHint = `At mastery ${LEND_MASTERY} a ship lends its ultimate to every other ship.`;
