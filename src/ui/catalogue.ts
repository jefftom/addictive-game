/** Markup for the Everything Catalogue: its pages in the Workshop, and what came out of it on the bridge. */
import { formatNumber } from '../core/math';
import { THINGS, nextPage, owns, thingsForSale, type ThingDef, type ThingId } from '../meta/catalogue';
import type { SaveData } from '../meta/save';
import { WISHES } from '../story/catalogue';
import { lineHtml } from './bridge';
import { prefersReducedMotion } from './comms';
import { esc } from './dom';

const svg = (body: string): string => `<svg viewBox="0 0 64 64" aria-hidden="true">${body}</svg>`;

/** Line art in the thing's own colour, like the trophies'. */
const ART: Record<ThingId, string> = {
  plant: svg('<path d="M31 42c-3-14-11-20-21-21 1 12 9 20 21 21zM33 42c1-17 9-26 21-28 1 14-7 25-21 28z"/><path d="M32 42c-6-12-5-24 1-34 5 11 5 22-1 34z"/><path class="pot" d="M19 42h26l-4 19H23z"/>'),
  mug: svg('<path class="line" d="M46 26h5a7 7 0 0 1 7 7v7a7 7 0 0 1-7 7h-5"/><path d="M10 18h36v38a5 5 0 0 1-5 5H15a5 5 0 0 1-5-5z"/><path class="thin" d="M17 31h22M17 39h22M17 47h14"/><path class="thin steam" d="M20 13c-4-4 4-5 0-9M32 13c-4-4 4-5 0-9"/>'),
  rug: svg('<ellipse cx="32" cy="49" rx="30" ry="12"/><ellipse class="thin" cx="32" cy="49" rx="21" ry="8"/><ellipse class="hi" cx="32" cy="49" rx="11" ry="4"/><path class="thin" d="M4 54l-3 4M60 54l3 4M12 59l-2 4M52 59l2 4"/>'),
  eyes: svg('<path d="M4 40h56l-7 21H11z"/><path class="thin" d="M16 47h8M28 47h8M40 47h8M18 54h28"/><circle class="white" cx="20" cy="24" r="14"/><circle class="white" cx="45" cy="24" r="14"/><g class="pupils"><circle cx="20" cy="30" r="6"/><circle cx="45" cy="30" r="6"/></g>'),
  box: svg('<g class="ears"><path class="fur" d="M20 32l1-15 9 7h6l9-7 1 15z"/><circle class="eye" cx="28" cy="29" r="1.700"/><circle class="eye" cx="38" cy="29" r="1.700"/></g><path d="M8 32h48v29H8z"/><path d="M8 32L1 43h13l9-11zM56 32l7 11H50l-9-11z"/><path class="thin" d="M24 51h16"/>'),
  lava: svg('<path d="M23 5h18l7 42H16z"/><g class="blobs"><circle cx="31" cy="40" r="5.500"/><circle cx="35" cy="26" r="4"/><circle cx="29" cy="15" r="2.500"/></g><path class="pot" d="M16 47h32l5 14H11z"/>'),
  jukebox: svg('<path d="M10 61V26a22 22 0 0 1 44 0v35z"/><path class="hi" d="M17 57V28a15 15 0 0 1 30 0v29"/><g class="record"><circle class="line" cx="32" cy="28" r="9"/><path class="thin" d="M32 28l6-4"/><circle class="hi fill" cx="32" cy="28" r="2"/></g><path class="thin" d="M24 44h16M24 50h16M24 56h16"/>'),
  hammock: svg('<path class="line" d="M5 8v53M59 8v53"/><g class="sway"><path d="M5 20c7 30 47 30 54 0-5 20-49 20-54 0z"/><path class="thin" d="M13 33l3 5M23 39l2 5M32 41v5M41 39l-2 5M51 33l-3 5"/></g>'),
  popcorn: svg('<path class="white" d="M11 26a7 7 0 0 1 7-9 8 8 0 0 1 13-6 8 8 0 0 1 14 4 7 7 0 0 1 8 11z"/><path d="M12 26h40l-5 35H17z"/><path class="hi" d="M22 26l3 35M32 26v35M42 26l-3 35"/>'),
  disco: svg('<path class="thin" d="M32 0v10"/><circle cx="32" cy="33" r="23"/><g class="thin"><path d="M9 33h46M12 22h40M12 44h40"/><path d="M32 10c-14 12-14 34 0 46M32 10c14 12 14 34 0 46M32 10v46"/></g><path class="hi" d="M19 21l5-4"/>'),
  gong: svg('<path class="line" d="M7 62V7h50v55M2 62h11M51 62h11"/><path class="thin" d="M22 7v9M42 7v9"/><g class="plate"><circle cx="32" cy="32" r="19"/><circle class="hi" cx="32" cy="32" r="7"/></g>'),
  telescope: svg('<path class="line" d="M31 36L16 62M33 36l15 26M32 38v24"/><g transform="rotate(-24 32 28)"><path d="M3 24h22v9H3zM25 21h19v15H25z"/><path class="hi" d="M44 17h15v23H44z"/></g>'),
  cannon: svg('<g transform="rotate(-34 24 42)"><path d="M14 31h32l6-4v30l-6-4H14a11 11 0 0 1 0-22z"/></g><circle class="wheel" cx="23" cy="50" r="11"/><path class="thin" d="M23 39v22M12 50h22"/><path class="hi" d="M55 6l1 5M46 5l-2 3M61 17l-4 1"/>'),
  bath: svg('<path class="line" d="M9 34V15a6 6 0 0 1 12 0"/><g class="suds"><circle class="white" cx="27" cy="29" r="6"/><circle class="white" cx="38" cy="25" r="8"/><circle class="white" cx="50" cy="29" r="5"/></g><path d="M3 34h58c0 13-7 21-17 21H20C10 55 3 47 3 34z"/><path class="line" d="M17 55l-4 7M47 55l4 7"/>'),
  statue: svg('<path class="line" d="M44 47c9 1 12-9 6-14"/><path d="M21 48c-2-11 1-17 4-21-4-5-4-12-3-20l7 5h6l7-5c1 8 1 15-3 20 3 4 7 11 5 21z"/><path class="thin" d="M27 19l2 1M37 19l-2 1M30 24l2 1 2-1"/><path class="pot" d="M11 48h42v14H11z"/><path class="thin" d="M22 55h20"/>'),
  chair: svg('<path class="line" d="M31 48v8M16 62l15-6 15 6"/><path d="M19 5h26a4 4 0 0 1 4 4l-3 28H21L15 9a4 4 0 0 1 4-4z"/><path d="M13 36h38a4 4 0 0 1 4 4v8H9v-8a4 4 0 0 1 4-4z"/><path class="thin" d="M23 14h18M24 22h16"/><path class="hi" d="M8 28v11M56 28v11"/>'),
  organ: svg('<path d="M6 20h7v28H6zM16 12h7v36h-7zM26 4h12v44H26zM41 12h7v36h-7zM51 20h7v28h-7z"/><path class="thin" d="M8 41h3M18 41h3M29 41h6M43 41h3M53 41h3"/><path class="pot" d="M2 48h60v13H2z"/><path class="hi" d="M9 54h46"/>'),
  moon: svg('<circle cx="32" cy="32" r="24"/><circle class="thin" cx="23" cy="25" r="6"/><circle class="thin" cx="41" cy="39" r="8"/><circle class="thin" cx="40" cy="18" r="3"/><circle class="thin" cx="23" cy="44" r="3"/>'),
};

/** These hang in the window; everything else stands on the deck. */
const HANGS: readonly ThingId[] = ['disco', 'moon'];

const thingButton = (t: ThingDef): string =>
  `<button class="thing t-${t.id}" data-thing="${t.id}" style="--oc:${t.color}" aria-label="${esc(t.name)}">${ART[t.id]}</button>`;

export const windowThings = (save: SaveData): string => THINGS.filter((t) => HANGS.includes(t.id) && owns(save, t.id)).map(thingButton).join('');

/** What stands on the deck, with the catalogue itself at the end of the row. */
export function deckHtml(save: SaveData): string {
  const can = thingsForSale(save).filter((t) => t.cost <= save.cores).length;
  return `<div class="bridge-deck" role="group" aria-label="On the deck">
    ${THINGS.filter((t) => !HANGS.includes(t.id) && owns(save, t.id)).map(thingButton).join('')}
    <button class="thing magazine" data-act="catalogue" aria-label="The Everything Catalogue">${svg('<path d="M12 6h34a5 5 0 0 1 5 5v47H17a5 5 0 0 1-5-5z"/><path class="hi" d="M19 16h25M19 23h17"/><path class="thin" d="M20 32h11v11H20zM36 33h8M36 38h8M36 43h8M20 50h24"/>')}<span>${can > 0 ? 'Order something' : 'Catalogue'}</span></button>
  </div>`;
}

/** Paper, or popcorn: bits that fly up out of `b` and come down again. */
export function burst(b: HTMLElement, colors: readonly string[], n: number): void {
  if (prefersReducedMotion()) return;
  for (let i = 0; i < n; i++) {
    const bit = document.createElement('i');
    bit.className = 'bit';
    bit.style.cssText = `--x:${(Math.random() * 2 - 0.7) * 150}px;--y:${-60 - Math.random() * 150}px;--r:${Math.random() * 900 - 450}deg;--t:${0.9 + Math.random() * 0.9}s;background:${colors[i % colors.length]}`;
    bit.addEventListener('animationend', () => bit.remove());
    b.append(bit);
  }
}

/** The pages, in the Workshop. `bought`: what has just been ordered. */
export function catalogueHtml(save: SaveData, bought: ThingId | null = null): string {
  const page = nextPage(save);
  const cards = thingsForSale(save).map((t) => {
    const can = save.cores >= t.cost;
    return `<div class="panel card page-card" style="--oc:${t.color}">
      <div class="page-top"><span class="thing-art">${ART[t.id]}</span><div><span class="eyebrow">Page ${t.rank}</span><h3>${esc(t.name)}</h3></div></div>
      <div class="page-wish">${lineHtml(WISHES[t.id].wish, save)}</div>
      <button class="btn btn-sm ${can ? 'btn-gold' : ''}" data-order="${t.id}"><span>Order</span><span class="cores">${formatNumber(t.cost)}</span></button>
    </div>`;
  });
  const news = bought ? THINGS.find((t) => t.id === bought)! : null;
  return `<section class="pages"><div class="mod-head"><h3>The Everything Catalogue</h3><span class="dim">${save.things.length} of ${THINGS.length} on the bridge</span></div>
    <p class="dim">Things for the bridge. Nothing in here makes you any stronger. The crew has been asking anyway.</p>
    ${news ? `<div class="page-news" aria-live="polite">${lineHtml(WISHES[news.id].lines[0]!, save, `${news.name}, delivered.`)}<button class="btn btn-sm" data-act="bridge">Go and look</button></div>` : ''}
    ${cards.length > 0 ? `<div class="grid-cards">${cards.join('')}</div>` : ''}
    ${page ? `<p class="dim">🔒 Page ${page.rank} opens at rank ${page.rank}.</p>` : cards.length === 0 ? '<p class="dim">That was the last page. Gasket is keeping the catalogue for the pictures.</p>' : ''}
  </section>`;
}
