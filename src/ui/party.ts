/** Markup for the party games: choosing them, the board between two rounds, and the podium. */
import { PLAYER_COLORS, PLAYER_MARKS } from '../game/content/coop';
import { CREW_LEVELS, PARTY, PARTY_GAMES, PARTY_IDS } from '../game/content/party';
import type { PartyId } from '../game/types';
import type { AchievementDef } from '../meta/achievements';
import { gamesOn } from '../meta/party';
import type { PartyNight } from '../meta/partynight';
import type { SaveData } from '../meta/save';
import { STORY } from '../story/script';
import { esc } from './dom';

/** What the app knows once a round is over. */
export interface PartyBoard {
  night: PartyNight;
  /** The game just played. */
  played: PartyId;
  line: { crew: string; text: string } | null;
  achievements: AchievementDef[];
}

/** The title-screen button's right-hand side. */
export function partyMeta(save: SaveData): string {
  const { nights, wins } = save.party;
  if (nights === 0) return '<span class="badge badge-ice">NEW</span>';
  return wins > 0 ? `${wins} ${wins === 1 ? 'cup' : 'cups'}` : 'No cup yet';
}

export function partyHtml(save: SaveData, coop: boolean, touch: boolean): string {
  const { party } = save;
  const cards = PARTY_IDS.map((id) => {
    const g = PARTY_GAMES[id], on = !party.off.includes(id), won = party.rounds[id] ?? 0;
    return `<button class="rule-card${on ? ' on' : ''}" data-game="${id}" aria-pressed="${on}" style="--oc:${g.color}">
      <span class="trial-icon">${esc(g.icon)}</span>
      <span class="trial-main"><b>${esc(g.name)}${won > 0 ? `<i class="party-won" title="Rounds won against the crew">★ ${won}</i>` : ''}</b><span>${esc(g.rule)}.</span></span>
    </button>`;
  });
  const n = gamesOn(party).length;
  const levels = CREW_LEVELS.map(
    (l, i) => `<button class="seg${party.level === i ? ' on' : ''}" data-level="${i}" aria-pressed="${party.level === i}"><b>${l.name}</b><span>${l.text}</span></button>`,
  );
  return `<p class="dim">Quick rounds on one ring for up to four captains. Steer and dash, that is all: every ship flies the same. The first to win ${PARTY.stars} rounds takes the cup.</p>
    <button class="rule-card on pass-card" data-act="pass" style="--oc:#ff8fb8"><span class="trial-icon">⇄</span><span class="trial-main"><b>Pass It On</b><span>Only one device? Two to eight people, one after the other.</span></span></button>
    <div class="storm-split"><div class="rule-grid">${cards.join('')}</div><div class="panel storm-now party-now">
      <div class="rank-row"><b>${n === PARTY_IDS.length ? 'All six games' : `${n} ${n === 1 ? 'game' : 'games'} in the hat`}</b></div>
      <div class="party-crew"><span class="eyebrow">How awake is the crew?</span><div class="segs" role="group" aria-label="How awake is the crew">${levels.join('')}</div></div>
      <button class="btn btn-primary" data-act="fly"><span>Against the crew</span></button>
      ${coop ? '<button class="btn btn-coop" data-act="gather"><span class="label">Gather captains<span class="marks" aria-hidden="true">▲●■◆</span></span></button>' : ''}
      ${touch ? `<div class="party-two" role="group" aria-label="Two captains, one screen"><span class="eyebrow">Two of you? Lay it between you</span><div>
        <button class="btn btn-coop" data-act="across" data-crew="1">With two crew</button><button class="btn btn-coop" data-act="across" data-crew="">Just us two</button></div></div>` : ''}
    </div></div>`;
}

const names = (night: PartyNight, pids: readonly number[]): string => pids.map((pid) => night.match.seats[pid]!.name).join(' and ');
const isYou = (night: PartyNight, pids: readonly number[]): boolean => pids.length === 1 && night.match.seats[pids[0]!]!.name === 'You';

function speech(b: PartyBoard): string {
  if (!b.line) return '';
  const who = STORY.characters.find((c) => c.id === b.line!.crew)!;
  return `<p class="party-line" style="--cc:${who.color}"><b>${esc(who.name)}</b> ${esc(b.line.text)}</p>`;
}

/** One row a captain. `gained`: whose newest star just landed. */
function table(night: PartyNight, gained: readonly number[]): string {
  const { seats, stars } = night.match;
  return `<ol class="party-table">${seats
    .map((s, pid) => {
      const pips = Array.from({ length: PARTY.stars }, (_, i) => `<i class="${i < stars[pid]! ? 'on' : ''}${gained.includes(pid) && i === stars[pid]! - 1 ? ' new' : ''}">★</i>`).join('');
      return `<li class="${gained.includes(pid) ? 'won' : ''}" style="--pc:${PLAYER_COLORS[pid % 4]}"><span class="party-art" data-art="${pid}"></span><span class="party-name"><i>${PLAYER_MARKS[pid % 4]}</i> ${esc(s.name)}</span><span class="party-stars" role="img" aria-label="${stars[pid]} of ${PARTY.stars} stars">${pips}</span></li>`;
    })
    .join('')}</ol>`;
}

/** Face to face, the board turns to whoever won: the captain at the top of the screen reads it the right way up. */
const turned = (night: PartyNight, won: readonly number[]): string => (night.across && won.includes(1) && !won.includes(0) ? ' turned' : '');

export function roundHtml(b: PartyBoard, touch: boolean): string {
  const { night } = b, { match } = night, next = PARTY_GAMES[match.game];
  const won = match.last.length > 1 ? `${names(night, match.last)} share it` : isYou(night, match.last) ? 'You win the round' : `${names(night, match.last)} wins the round`;
  const close = match.close.length > 0 ? `<p class="party-close">${esc(names(night, match.close))} ${match.close.length > 1 || isYou(night, match.close) ? 'need' : 'needs'} one more star.</p>` : '';
  return `<div class="panel modal-box party-board${turned(night, match.last)}">
    <div><div class="eyebrow">Round ${match.round} · ${esc(PARTY_GAMES[b.played].name)}</div><h2>${esc(won)}</h2></div>
    ${table(night, match.last)}
    ${speech(b)}${close}
    <div class="party-next" style="--oc:${next.color}"><span class="trial-icon">${esc(next.icon)}</span><span class="trial-main"><b>Next: ${esc(next.name)}</b><span>${esc(next.rule)}.</span></span></div>
    <div class="modal-actions">
      <button class="btn btn-primary party-go" data-act="next"><span>Go</span></button>
      <button class="btn btn-sm" data-act="leave">Leave the party${touch ? '' : ' <span class="key">ESC</span>'}</button>
    </div>
  </div>`;
}

export function podiumHtml(b: PartyBoard, touch: boolean): string {
  const { night } = b, { match } = night;
  const you = isYou(night, match.champions);
  const kos = Math.max(...night.kos), brawlers = night.kos.flatMap((n, pid) => (n === kos ? [pid] : []));
  const brawl = kos > 1 && brawlers.length === 1 ? `<p class="dim">Most rivals sent out: ${esc(names(night, brawlers))}, ${kos}.</p>` : '';
  return `<div class="panel modal-box party-board podium${turned(night, match.champions)}">
    <div><div class="eyebrow">After ${match.round} rounds</div><h2>${you ? 'The cup is yours' : match.champions.length > 1 ? `${esc(names(night, match.champions))} share the cup` : `The cup goes to ${esc(names(night, match.champions))}`}</h2></div>
    ${table(night, match.champions)}
    ${speech(b)}${brawl}
    <div class="modal-actions">
      <button class="btn btn-primary" data-act="rematch"><span>Rematch</span></button>
      <button class="btn" data-act="leave">Other games${touch ? '' : ' <span class="key">ESC</span>'}</button>
      <button class="btn" data-act="title">Title screen</button>
    </div>
  </div>`;
}
