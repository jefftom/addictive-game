/** Markup for "Who's flying?": everybody who shares this device, a chair for somebody new, and the way in and out in a file. */
import { formatNumber, formatTime } from '../core/math';
import { PLAYER_COLORS, PLAYER_MARKS } from '../game/content/coop';
import { NAME_MAX, everyone, freeSeat, nameOf } from '../meta/captains';
import type { Captain } from '../meta/copy';
import type { SaveData } from '../meta/save';
import { esc } from './dom';

export interface CaptainsView {
  save: SaveData;
  /** Today's date, for the Daily Run. */
  today: string;
  /** Kept by a browser, which can lose it. */
  browser: boolean;
  /** Not kept at all, but for as long as the game is open. */
  kept?: boolean;
  /** The chair somebody was asked to leave. */
  bye?: number | null;
  /** How far the run is that they left open. */
  open?: number | null;
  /** A copy of somebody who is here already. */
  guest?: Captain | null;
}

export const flown = ({ rank, stats }: SaveData): string => `Rank ${rank} · ${stats.runs} ${stats.runs === 1 ? 'run' : 'runs'}`;

const nameBox = (label: string, value: string): string =>
  `<div class="name-box"><input type="text" maxlength="${NAME_MAX}" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done" aria-label="${label}" value="${esc(value)}" /><button class="btn btn-sm" data-act="dice" type="button" aria-label="Another name">🎲</button></div>`;

function captainCard(c: SaveData, { save, today, bye, open }: CaptainsView): string {
  const me = c === save, seat = c.captain.seat, daily = c.daily.best[today] ?? 0;
  const facts = `<p class="captain-facts">${flown(c)}<br />${c.stats.bestScore > 0 ? `Best <b class="num">${formatNumber(c.stats.bestScore)}</b>` : 'No score yet'}${daily > 0 ? `<br />Today's Daily <b class="num">${formatNumber(daily)}</b>` : ''}</p>`;
  const foot = bye === seat
    ? `<p class="captain-bye">Everything ${esc(nameOf(c))} has earned leaves with them, for good.${open ? ` So does the run they left open at ${formatTime(open)}, and it is not in a copy.` : ''}</p>
      <div class="row"><button class="btn btn-sm" data-act="copy" data-seat="${seat}">Save a copy</button><button class="btn btn-sm btn-rose" data-act="farewell" data-seat="${seat}">Goodbye</button><button class="btn btn-sm" data-act="stay">Stay</button></div>`
    : me
      ? nameBox('Your name', c.captain.name)
      : `<div class="row"><button class="btn btn-gold" data-act="sit" data-seat="${seat}">Fly as ${esc(nameOf(c))}</button><button class="btn btn-sm" data-act="bye" data-seat="${seat}" aria-label="Say goodbye to ${esc(nameOf(c))}">✕</button></div>`;
  return `<div class="panel card captain-card${me ? ' selected' : ''}" style="--cc:${PLAYER_COLORS[seat]}">
    <div class="row"><h3><span aria-hidden="true">${PLAYER_MARKS[seat]}</span> <span data-name>${esc(nameOf(c))}</span></h3>${me ? '<span class="badge badge-ice">FLYING</span>' : ''}</div>
    <div class="row"><div class="ship-art" data-art="${seat}"></div>${facts}</div>
    ${foot}
  </div>`;
}

export function captainsHtml(v: CaptainsView, callSign: string): string {
  const { save, browser, guest, kept = true } = v;
  const seat = freeSeat(save), all = everyone(save), me = esc(nameOf(save));
  const here = guest && all.find((c) => c.captain.id === guest.save.captain.id);
  return `<div class="sub">
    <div class="sub-head"><div><div class="eyebrow">${all.length} of 4 chairs taken</div><h2>Who's flying?</h2></div><button class="btn btn-sm" data-act="back">Back <span class="key">ESC</span></button></div>
    <p class="dim">Up to four captains can share this device. Each has their own ranks, ships, cores and postcards, and everybody's best score hangs on the Fleet Board for the others to beat.</p>
    <div class="grid-cards">
      ${all.map((c) => captainCard(c, v)).join('')}
      ${seat === null ? '' : `<form class="panel card captain-card newcomer" style="--cc:${PLAYER_COLORS[seat]}">
        <h3><span aria-hidden="true">${PLAYER_MARKS[seat]}</span> Somebody new</h3>
        <p class="dim">Starts from the beginning, with a clean uniform and a kind word from W.I.N.K.</p>
        ${nameBox('Name of the new captain', callSign)}
        <button class="btn" type="submit">Come aboard</button>
      </form>`}
    </div>
    <div class="panel captain-file">${
      here
        ? `<p><b>${esc(nameOf(here))}</b> is here already. In the file: ${flown(guest.save)}, best ${formatNumber(guest.save.stats.bestScore)}. In the chair: ${flown(here)}, best ${formatNumber(here.stats.bestScore)}.</p>
          <div class="row"><button class="btn btn-sm btn-gold" data-act="take">Take the one in the file</button><button class="btn btn-sm" data-act="keep">Keep the one in the chair</button></div>`
        : `<p>${!kept ? `This browser is not keeping what ${me} earns: it is a private window, or it is full. Save a copy before you close the game.` : browser ? `Everything ${me} has earned is kept in this browser and nowhere else. Save a copy to be safe, or to take to another device.` : `Save a copy of everything ${me} has earned, to be safe or to take to another device.`}</p>
          <div class="row"><button class="btn btn-sm" data-act="copy" data-seat="${save.captain.seat}">Save a copy</button><button class="btn btn-sm" data-act="bring">Bring one in</button></div>`
    }<input type="file" accept=".txt,.json,text/plain" hidden /></div>
  </div>`;
}
