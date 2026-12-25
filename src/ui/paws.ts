/** Markup for the Ship's Log "Paw prints" tab, and the paw itself. */
import { PAWS, hasPaw, pawsFound } from '../meta/paws';
import { isShipUnlocked } from '../meta/progression';
import type { SaveData } from '../meta/save';
import { esc } from './dom';

export const pawSvg = `<svg class="paw" viewBox="-1 -1 2 2" aria-hidden="true"><path d="M0-.1C.3-.1.58.28.62.48.66.76.36.84.18.72.08.66-.08.66-.18.72-.36.84-.66.76-.62.48-.58.28-.3-.1 0-.1Z"/><ellipse cx="-.7" cy="-.08" rx=".17" ry=".25" transform="rotate(-24 -.7 -.08)"/><ellipse cx="-.27" cy="-.5" rx=".19" ry=".28" transform="rotate(-7 -.27 -.5)"/><ellipse cx=".27" cy="-.5" rx=".19" ry=".28" transform="rotate(7 .27 -.5)"/><ellipse cx=".7" cy="-.08" rx=".17" ry=".25" transform="rotate(24 .7 -.08)"/></svg>`;

export function pawsHtml(save: SaveData): string {
  const n = pawsFound(save);
  const cards = PAWS.map((p) => {
    const found = hasPaw(save, p.id);
    return `<li class="panel paw-card${found ? ' found' : ''}" tabindex="0">${pawSvg}<div>${
      found ? `<h3>${esc(p.title)}</h3><p>${esc(p.did)}</p>` : `<p class="riddle">${esc(p.riddle)}</p>`
    }</div></li>`;
  }).join('');
  const intro = isShipUnlocked(save, 'carton')
    ? 'Nine prints, nine lives. The box in the Hangar has a pilot.'
    : n === 0
      ? 'Somebody has been walking on the paperwork. The prints say where to look. Nobody has said what for.'
      : `${n} of ${PAWS.length} found. Something is scratching at the Hangar door.`;
  return `<p class="dim">${intro}</p><ol class="paws">${cards}</ol>`;
}
