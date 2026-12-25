/** Markup for dares: the box on the Trials screen, the invitation and the screen after each attempt. */
import { formatNumber, formatTime } from '../core/math';
import { ENEMIES } from '../game/content/enemies';
import { MATES } from '../game/content/mates';
import { MODULES } from '../game/content/modules';
import { SHIPS } from '../game/content/ships';
import { dareBeaten, type DareSummary } from '../meta/dare';
import { decodeDare, type Dare, type DareRecord } from '../meta/darecode';
import type { SaveData } from '../meta/save';
import { characterById } from '../story/director';
import { esc } from './dom';

/** Captain Hotwire has never turned a dare down, so she reads them out. */
const HOST = characterById('hotwire')!;
const SENT = [
  'A dare?! Say yes! I already said yes for you!',
  'Same ship, same storm, new— why are you still reading? GO!',
  'Somebody thinks they are faster than us! Adorable! FLOOR IT!',
];
const WON = [
  'YES! Send it back! Send it back before they finish— SEND IT!',
  'Dare? What dare? Oh, the one we FLATTENED?',
  'Speech! No, no speech! Dare them back! Speech LATER!',
];
const LOST = [
  'That was the warm-up lap! Now for the real— GO!',
  'They had a head start! By going first! Again!',
  'I saw it! We nearly— no time! Again, again, again!',
];
const host = (lines: readonly string[], n: number): string =>
  `<p class="dare-host" style="--cc:${HOST.color}"><b>${esc(HOST.name)}</b> ${esc(lines[n % lines.length]!)}</p>`;

export const dareWaiting = (save: SaveData): boolean => save.dares.some((r) => r.tries === 0);

function row(rec: DareRecord, i: number): string {
  const d = decodeDare(rec.code)!;
  const beaten = dareBeaten(d, rec.best);
  const state = beaten ? `Beaten with ${formatNumber(rec.best)}` : rec.tries > 0 ? `Your best ${formatNumber(rec.best)}` : 'Not flown yet';
  return `<button class="dare-row${beaten ? ' beaten' : ''}" data-dare="${i}">
    <b class="num">${formatNumber(d.line.score)}</b>
    <span>${esc(SHIPS[d.ship].name)} · ${formatTime(d.line.time)}${d.storm > 0 ? ` · Storm Level ${d.storm}` : ''}</span>
    <em>${state}</em>
  </button>`;
}

export function daresHtml(save: SaveData): string {
  return `<div class="panel dares">
    <div class="rank-row"><h3>Dares</h3><span class="dim">To send one: Dare a friend, after any solo run</span></div>
    <label class="dare-paste"><span>Got one from a friend? Paste the message here</span><input type="text" data-dare-paste autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" /></label>
    <p class="dare-bad" role="status" data-dare-bad></p>
    ${save.dares.length ? `<div class="dare-list">${save.dares.map(row).join('')}</div>` : ''}
  </div>`;
}

export function dareHtml(d: Dare, rec: DareRecord, touch: boolean): string {
  const parts = Object.values(d.workshop).reduce((a, n) => a + n, 0);
  const kit = [
    d.storm > 0 ? `Storm Level ${d.storm}` : '',
    parts > 0 ? `${parts} Workshop ${parts === 1 ? 'upgrade' : 'upgrades'}` : '',
    ...d.modules.map((m) => MODULES[m].name),
    d.mate ? `${MATES[d.mate.id].name} aboard` : '',
    d.bell ? `${ENEMIES[d.bell].name} has the bell` : '',
  ].filter(Boolean);
  return `<div class="panel modal-box dare">
    <div><div class="eyebrow">You have been dared</div><h2>Beat <span class="num">${formatNumber(d.line.score)}</span></h2></div>
    <div class="dare-ship"><span data-dare-ship></span><div><b>${esc(SHIPS[d.ship].name)}</b><span>They lasted ${formatTime(d.line.time)}</span>${kit.length ? `<span>${kit.map(esc).join(' · ')}</span>` : ''}${rec.tries > 0 ? `<span>Your best so far: ${formatNumber(rec.best)}</span>` : ''}</div></div>
    <p>You get the same ship, the same parts and the same storm. It pays cores, and your own records stay as they are.</p>
    ${host(SENT, d.seed)}
    <div class="modal-actions">
      <button class="btn btn-primary" data-act="accept">Accept the dare${touch ? '' : ' <span class="key">ENTER</span>'}</button>
      <button class="btn" data-act="later">Not now${touch ? '' : ' <span class="key">ESC</span>'}</button>
    </div>
  </div>`;
}

/** One line on how the race went. */
export function dareVerdict(r: DareSummary): string {
  const { line } = r.dare;
  if (r.beaten) {
    const early = r.passedAt === null ? 0 : line.time - r.passedAt;
    return early >= 1 ? `You passed their score at ${formatTime(r.passedAt!)}. It took them until ${formatTime(line.time)}.` : 'You passed their score and kept going.';
  }
  const led = r.leads.filter((l) => l === 'you').length;
  const short = `${formatNumber(line.score + 1 - r.score)} points short.`;
  return led > 0 ? `${short} You were in front at the end of ${led} of ${r.leads.length} minutes.` : short;
}

/** `answer`: the player's own run can be sent back. */
/** `reel`: the box with the highlights. */
export function dareEndHtml(r: DareSummary, answer: boolean, touch: boolean, reel = ''): string {
  const again = `<button class="btn${r.beaten && answer ? '' : ' btn-primary'}" data-act="retry">Fly it again${touch ? '' : ' <span class="key">R</span>'}</button>`;
  return `<div class="panel modal-box trial-end dare${r.beaten ? ' won' : ''}">
    <div><div class="eyebrow">Dare · ${esc(SHIPS[r.dare.ship].name)}${r.tries > 1 ? ` · Attempt ${r.tries}` : ''}</div><h2>${r.beaten ? 'Dare beaten!' : 'The dare stands'}</h2></div>
    <div class="dare-scores">
      <div class="you"><b class="num">${formatNumber(r.score)}</b><span>You · ${formatTime(r.time)}</span></div>
      <div class="them"><b class="num">${formatNumber(r.dare.line.score)}</b><span>Them · ${formatTime(r.dare.line.time)}</span></div>
    </div>
    <div class="dare-race" role="img" aria-label="In front at the end of each minute: ${r.leads.map((l) => (l === 'you' ? 'you' : 'them')).join(', ')}">${r.leads.map((l) => `<i class="${l}"></i>`).join('')}</div>
    <p>${esc(dareVerdict(r))}${r.newBest && !r.beaten ? ' Your best try yet.' : ''}</p>
    ${host(r.beaten ? WON : LOST, r.tries - 1)}
    ${r.cores > 0 ? `<p class="dim">+${formatNumber(r.cores)} ◈</p>` : ''}
    <div class="modal-actions">
      ${r.beaten && answer ? '<button class="btn btn-primary" data-act="dare-back">Dare them back</button>' : ''}
      ${again}
      <button class="btn" data-act="list">All dares${touch ? '' : ' <span class="key">ESC</span>'}</button>
    </div>
    ${reel}
  </div>`;
}
