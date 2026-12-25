/** Markup for the Ship's Log "Bridge" tab: the window, the cat, the bell, the fridge and the shelf. */
import { BOSS_SCHEDULE, ENEMIES } from '../game/content/enemies';
import type { EnemyKind } from '../game/types';
import { bellHolder, midName } from '../meta/bell';
import { STANDS, TROPHY_KINDS, standFor, timesBeaten, trophiesWon, windowSector, type TrophyNews } from '../meta/bridge';
import { FRIDGE_ROOM, type Pinned } from '../meta/fridge';
import { isFound } from '../meta/mates';
import type { SaveData } from '../meta/save';
import { MATE_IDS } from '../game/content/mates';
import { BRIDGE_QUIET, TROPHIES, type BridgeLine } from '../story/bridge';
import { resolveSpeaker } from '../story/director';
import type { BossId } from '../story/script';
import { BELL_ICON, gateOf } from './bell';
import { deckHtml, windowThings } from './catalogue';
import { esc, portrait } from './dom';

const svg = (body: string, box = '0 0 64 64'): string => `<svg viewBox="${box}" aria-hidden="true">${body}</svg>`;

/** Line art in the colour of whoever it came from. */
const ART: Record<BossId, string> = {
  warden: svg('<rect x="13" y="10" width="38" height="50" rx="4"/><rect class="hi" x="23" y="5" width="18" height="9" rx="3"/><path class="thin" d="M20 24h24M20 32h24M20 40h16"/><path class="you" d="M20 50l4 4 8-9"/>'),
  loom: svg('<path d="M23 42L45 6M41 42L19 6"/><circle cx="18" cy="50" r="8"/><circle cx="46" cy="50" r="8"/><circle class="hi" cx="32" cy="27" r="2.5"/>'),
  hydra: svg('<path d="M14 22c0-12 10-13 18-9 8-4 18-3 18 9 0 9-4 13-5 22-1 8-2 14-6 14-5 0-3-16-7-16s-2 16-7 16c-4 0-5-6-6-14-1-9-5-13-5-22z"/><path class="thin" d="M34 14l-3 7 5 4-3 6"/>'),
  magpie: svg('<g transform="rotate(-38 32 32)"><rect x="17" y="8" width="30" height="18" rx="3"/><path class="hi" d="M22 8v18M42 8v18"/><path d="M29 26h6v32h-6z"/></g><path class="thin" d="M8 58h24"/>'),
  voidheart: svg('<path d="M10 20c8-9 36-9 44 0 3 9-6 13-22 13S7 29 10 20z"/><path d="M36 32l4 24h13l-6-29"/><path class="thin" d="M18 16l4 15M29 13l1 19M41 14l-2 18M38 41h12M40 49h13M42 56v5M47 56v5M52 56v5"/>'),
  metronome: svg('<path d="M24 6h16l12 52H12z"/><path class="hi" d="M15 46h34"/><g class="pendulum"><path class="thin" d="M32 50V14"/><rect class="hi fill" x="27" y="20" width="10" height="7" rx="1.5"/></g>'),
  facetius: svg('<path d="M12 12c0-4 3-6 6-6h34v46H18c-3 0-6 2-6 5z"/><path d="M12 57c0 3 3 4 6 4h34v-9"/><path class="hi" d="M23 34l-2-13 7 6 5-9 5 9 7-6-2 13z"/><path class="thin" d="M24 41h18"/>'),
};

const CAT = svg(
  '<path class="tail" d="M88 60c16 2 22-10 14-18"/><path class="fur" d="M20 64c-4-22 10-34 30-34s44 8 42 34z"/><path class="fur" d="M14 40c-3-8-2-18 0-24l9 7c5-2 11-2 16 0l9-7c2 6 3 16 0 24-3 9-10 13-17 13s-14-4-17-13z"/><path class="stripe" d="M58 31l-2 9M68 32l-1 10M78 37l-2 9M31 22v6M26 23l1 5M36 23l-1 5"/><path class="face" d="M20 37q3.500-3 7 0M35 37q3.500-3 7 0M29 43l2 2 2-2M31 45v2"/><path class="whisker" d="M8 41l9 1M8 47l9-2M54 41l-9 1M54 47l-9-2"/>',
  '0 0 112 68',
);

function spot(save: SaveData, kind: EnemyKind): string {
  const n = timesBeaten(save, kind);
  const stand = standFor(n);
  if (stand === 0) return `<button class="trophy empty" data-trophy="${kind}" aria-label="An empty spot"><span class="trophy-art">?</span><span class="stand"></span></button>`;
  const label = `${TROPHIES[kind as BossId].name}, from ${midName(ENEMIES[kind].name)}. Beaten ${n} ${n === 1 ? 'time' : 'times'}`;
  return `<button class="trophy s${stand}" data-trophy="${kind}" style="--oc:${ENEMIES[kind].color}" aria-label="${esc(label)}"><span class="trophy-art">${ART[kind as BossId]}</span><span class="stand">×${n}</span></button>`;
}

export const lineHtml = ({ speaker, text }: BridgeLine, save: SaveData, title = '', note = ''): string => {
  const c = resolveSpeaker(speaker, save.ship);
  return `${portrait(c, 'sm')}<div>${title ? `<b>${esc(title)}</b>` : ''}${note ? `<span class="dim">${esc(note)}</span>` : ''}<p style="--cc:${c.color}"><span class="who">${esc(c.name)}</span> ${esc(text)}</p></div>`;
};

/** An empty spot says where to look, and never whose it is. */
export function emptySpotHtml(kind: EnemyKind): string {
  const slot = BOSS_SCHEDULE.findIndex((s) => s.kind === kind || s.understudy.kind === kind);
  const where = slot < 0 ? 'Someone who only comes out in Overtime would have something for it.' : `Whoever keeps the ${gateOf(kind)} gate might have something for it.`;
  return `<div><b>An empty spot</b><p>There is a clean ring in the dust. ${where}</p></div>`;
}

/** What the plate says about a trophy, and what the next stand takes. */
export function trophyNote(save: SaveData, kind: EnemyKind): string {
  const n = timesBeaten(save, kind);
  const next = STANDS[standFor(n)];
  return `${ENEMIES[kind].name}, beaten ${n} ${n === 1 ? 'time' : 'times'}.${next ? ` ${next.at - n} more for a ${next.name} stand.` : ''}`;
}

export function awayHtml(save: SaveData): string {
  const { by } = save.bell;
  return `<div><b>The hook is empty</b><p>There is a note: “Back soon.” It is signed by ${esc(midName(bellHolder(save)!))}, who will be at the ${gateOf(by!)} gate on your next run.</p></div>`;
}

/** How far down the window each wingmate hangs about, in percent. */
const VISIT = [12, 38, 18, 44, 10, 34, 14, 40];

export function bridgeHtml(save: SaveData, cards: readonly Pinned[], visit: number): string {
  const away = !!save.bell.by;
  const mates = MATE_IDS.filter((id) => isFound(save, id));
  return `<div class="bridge">
    <div class="bridge-window sector${windowSector(save)}">
      <i class="far"></i><i class="world"></i>
      ${mates.map((id, i) => `<span class="visitor" data-mate-art="${id}" style="left:${4 + i * 11.5}%;top:${VISIT[i % VISIT.length]}%;--n:${i}"></span>`).join('')}
      ${windowThings(save)}
      <button class="bridge-cat" data-act="stroke" aria-label="Biscuit, asleep on the window sill">${CAT}</button>
    </div>
    <button class="bridge-bell${away ? ' away' : ''}" data-act="ring" aria-label="${away ? 'An empty hook with a note on it' : "The ship's bell"}"><i class="hook"></i>${away ? '<span class="note">BACK SOON</span>' : BELL_ICON}</button>
    <button class="bridge-fridge" data-act="fridge" aria-label="${cards.length > 0 ? `The BIG fridge, ${cards.length} of ${FRIDGE_ROOM} postcards` : 'The BIG fridge, nothing on it'}">${cards.slice(0, 3).map((c, i) => `<img src="${esc(c.img)}" alt="" style="--n:${i}" />`).join('')}</button>
    ${deckHtml(save)}
    <div class="bridge-shelf" role="group" aria-label="${trophiesWon(save)} of ${TROPHY_KINDS.length} trophies">${TROPHY_KINDS.map((k) => spot(save, k)).join('')}</div>
    <div class="bridge-says" aria-live="polite">${lineHtml(BRIDGE_QUIET[visit % BRIDGE_QUIET.length]!, save)}</div>
  </div>`;
}

/** For the results: what is new on the shelf, or stands on something better. */
export const trophyUnlocks = (news: readonly TrophyNews[]): string[] =>
  news.map(({ kind, stand }) => {
    const { name } = TROPHIES[kind as BossId];
    return `<div class="unlock trophy-unlock"><b>${stand === 1 ? 'NEW ON THE BRIDGE' : `${STANDS[stand - 1]!.name.toUpperCase()} STAND`}</b><span>${esc(stand === 1 ? `${name}, from ${midName(ENEMIES[kind].name)}.` : `${name}: beaten ${STANDS[stand - 1]!.at} times.`)}</span><button class="btn btn-sm" data-act="bridge">See it</button></div>`;
  });

