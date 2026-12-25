/** Markup for the squad's award ceremony on the co-op results screen. */
import type { Award } from '../meta/awards';
import { characterById } from '../story/director';
import { esc } from './dom';

/** `who` is ready-made markup for the pilot's tag, `color` the pilot's colour. */
export function awardHtml(a: Award, i: number, who: string, color: string): string {
  const c = characterById(a.speaker)!;
  return `<li class="award-card" style="--pc:${color};--cc:${c.color};--i:${i}">
    ${who}
    <b class="award-name">${esc(a.name)}</b>
    <span class="award-why">${esc(a.why)}</span>
    <span class="award-quip"><b>${esc(c.name)}</b> ${esc(a.quip)}</span>
  </li>`;
}
