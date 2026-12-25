/** Markup for the Ship's Log "Fridge" tab, and for one card taken off it to look at. */
import { FRIDGE_ROOM, type Pinned } from '../meta/fridge';
import { esc } from './dom';

export function fridgeHtml(cards: readonly Pinned[]): string {
  const left = FRIDGE_ROOM - cards.length;
  return `<p class="dim">Captain Rampart's orders: proud moments go on the BIG fridge. ${left > 0 ? `${left} ${left === 1 ? 'magnet' : 'magnets'} left.` : 'No magnets left: take a card down to make room.'}</p>
    <ul class="fridge">${cards.map((c, i) => `<li style="--n:${i % 5}"><button data-pinned="${i}"><img src="${esc(c.img)}" alt="${esc(c.text)}" /></button></li>`).join('')}</ul>`;
}

export function pinnedHtml(card: Pinned, touch: boolean, own: boolean): string {
  return `<div class="wrap narrow card-wrap">
      <figure class="card-view"><img src="${esc(card.img)}" alt="${esc(card.text)}" /></figure>
      <div class="card-actions">
        ${own ? '<button class="btn btn-primary" data-act="save">Save postcard</button>' : `<p class="card-hint">${touch ? 'Hold the picture' : 'Right-click the picture'} to keep it.</p>`}
        <button class="btn" data-act="unpin">Take it down</button>
        <button class="btn" data-act="back">Back to the fridge</button>
      </div>
    </div>`;
}
