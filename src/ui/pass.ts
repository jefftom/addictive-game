/** Markup for Pass It On: who is at the table, whose turn it is, what comes next, and the cup. */
import { formatNumber } from '../core/math';
import { RING_GATES, TRIALS } from '../game/content/trials';
import type { TrialId } from '../game/types';
import { NAME_MAX } from '../meta/captains';
import { PASS, PASS_COLORS, PASS_MARKS, worth, type PassGame, type Turn } from '../meta/pass';
import { STORY } from '../story/script';
import { esc } from './dom';

export interface PassTalk {
  crew: string;
  text: string;
}

export function passSetupHtml(names: readonly string[], rounds: number): string {
  const rows = names.map((n, i) => `<li style="--pc:${PASS_COLORS[i]}"><i aria-hidden="true">${PASS_MARKS[i]}</i><input type="text" maxlength="${NAME_MAX}" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="next" aria-label="Name ${i + 1}" value="${esc(n)}" />
    ${names.length > PASS.min ? `<button class="btn btn-sm" type="button" data-act="less" data-at="${i}" aria-label="Take ${esc(n)} off the list">✕</button>` : ''}</li>`);
  return `<div class="sub">
    <div class="sub-head"><div><div class="eyebrow">Two to eight people, one device</div><h2>Pass It On</h2></div><button class="btn btn-sm" data-act="back">Back <span class="key">ESC</span></button></div>
    <p class="dim">Everybody flies the same ${PASS.seconds} seconds, one after the other. There is a point for everyone you beat, whoever is last picks what comes next, and the last round counts double.</p>
    <form class="pass-form">
      <ol class="pass-names">${rows.join('')}</ol>
      ${names.length < PASS.max ? '<button class="btn btn-sm" type="button" data-act="more">+ Somebody else</button>' : ''}
      <div class="segs pass-rounds" role="group" aria-label="How many rounds">${PASS.rounds.map((n) => `<button class="seg${n === rounds ? ' on' : ''}" type="button" data-rounds="${n}" aria-pressed="${n === rounds}"><b>${n === 1 ? 'One round' : `${n} rounds`}</b><span>About ${Math.max(1, Math.round((n * names.length * (PASS.seconds + 15)) / 60))} min</span></button>`).join('')}</div>
      <button class="btn btn-primary" type="submit"><span>Start</span></button>
    </form>
  </div>`;
}

/** "52 dash kills", "33.2 s", "21 of 36 gates". */
export function turnText(game: TrialId, t: Pick<Turn, 'value' | 'done'>): string {
  const def = TRIALS[game];
  if (def.goal === 'fastest') return t.done ? `${t.value.toFixed(1)} s` : `${t.value} of ${RING_GATES} ${def.unit}`;
  return `${formatNumber(t.value)} ${def.unit}`;
}

/** How a turn compares with the one to beat (`best`, by somebody else). */
export function turnVerdict(g: PassGame, t: Turn): string {
  const { lead } = g, def = TRIALS[g.game];
  if (g.turns.length === 1) return 'That is the mark to beat.';
  if (!lead || lead === t) {
    const second = g.turns.filter((o) => o !== t).sort((a, b) => worth(b) - worth(a))[0]!;
    return `In the lead, ahead of ${g.names[second.who]}.`;
  }
  const who = g.names[lead.who]!;
  if (worth(lead) === worth(t)) return `Exactly as good as ${who}, who was there first.`;
  if (def.goal === 'fastest') return lead.done && t.done ? `${(t.value - lead.value).toFixed(1)} s behind ${who}.` : lead.done ? `${who} made it all the way round.` : `${lead.value - t.value} gates short of ${who}.`;
  return `${formatNumber(lead.value - t.value)} short of ${who}.`;
}

function speech(talk: PassTalk | null): string {
  if (!talk) return '';
  const who = STORY.characters.find((c) => c.id === talk.crew)!;
  return `<p class="party-line" style="--cc:${who.color}"><b>${esc(who.name)}</b> ${esc(talk.text)}</p>`;
}

const row = (g: PassGame, who: number, right: string, cls = ''): string =>
  `<li class="${cls}" style="--pc:${PASS_COLORS[who]}"><span class="pass-mark" aria-hidden="true">${PASS_MARKS[who]}</span><span class="party-name">${esc(g.names[who]!)}</span><span class="pass-value">${right}</span></li>`;

/** More than four people go into two columns where there is room. */
const tableClass = (g: PassGame): string => `party-table pass-table${g.names.length > 4 ? ' many' : ''}`;

/** This round so far, the best first, and who has yet to fly. */
function roundTable(g: PassGame, fresh: Turn | null): string {
  const flown = [...g.turns].sort((a, b) => worth(b) - worth(a));
  const waiting = g.order.slice(g.turns.length);
  return `<ol class="${tableClass(g)}">${flown.map((t) => row(g, t.who, `<b>${esc(turnText(g.game, t))}</b>`, t === fresh ? 'won' : '')).join('')}${waiting.map((who) => row(g, who, '<span class="dim">to fly</span>', 'waiting')).join('')}</ol>`;
}

/** Everybody's points. `gained`: what the round just added. */
function pointsTable(g: PassGame, gained: boolean): string {
  const best = g.champions;
  return `<ol class="${tableClass(g)}">${g.table
    .map((who) => {
      const t = g.turns.find((o) => o.who === who);
      return row(g, who, `${t ? `<span class="dim">${esc(turnText(g.game, t))}</span>` : ''}${gained ? `<i>+${g.points[who]}</i>` : ''}<b>${g.totals[who]}</b>`, best.includes(who) || (!g.over && t === g.lead) ? 'won' : '');
    })
    .join('')}</ol>`;
}

const which = (g: PassGame): string => (g.rounds === 1 ? 'One round' : `Round ${g.round} of ${g.rounds}${g.double ? ', counts double' : ''}`);
const LEAVE = '<button class="btn btn-sm" data-act="leave">Stop here</button>';

/** Hands the device to whoever is up. `fresh`: the turn that has just ended, in the same round. */
export function passHandHtml(g: PassGame, fresh: Turn | null, talk: PassTalk | null, touch: boolean): string {
  const def = TRIALS[g.game], name = esc(g.names[g.up!]!), { lead } = g;
  const head = fresh
    ? `<div><div class="eyebrow">${which(g)} · ${esc(def.name)}</div><h2>${esc(g.names[fresh.who]!)}: ${esc(turnText(g.game, fresh))}</h2></div><p class="pass-verdict">${esc(turnVerdict(g, fresh))}</p>${speech(talk)}`
    : `<div><div class="eyebrow">${which(g)}</div><h2>${esc(def.name)}</h2></div>`;
  return `<div class="panel modal-box party-board pass-box">
    ${head}
    <div class="party-next pass-up" style="--oc:${PASS_COLORS[g.up!]}"><span class="trial-icon">${PASS_MARKS[g.up!]}</span><span class="trial-main"><b>${fresh ? `Pass it to ${name}` : `${name} goes first`}</b><span>${esc(def.text)}.${lead ? ` To beat: ${esc(turnText(g.game, lead))}.` : ''}</span></span></div>
    <p class="dim">${esc(def.tip)}</p>
    <div class="modal-actions">
      <button class="btn btn-primary" data-act="go"><span>I'm ${name}. Go!</span>${touch ? '' : ' <span class="key">ENTER</span>'}</button>
    </div>
    ${fresh ? roundTable(g, fresh) : ''}
    <div class="modal-actions">${LEAVE}</div>
  </div>`;
}

/** The round is over, and whoever is last has the choice. */
export function passPickHtml(g: PassGame, talk: PassTalk | null): string {
  const won = g.turns.filter((t) => worth(t) === worth(g.lead!)).map((t) => g.names[t.who]!);
  const last = g.round + 1 === g.rounds;
  const cards = g.offers.map((id) => {
    const def = TRIALS[id];
    return `<button class="trial-card" data-game="${id}" style="--oc:${def.color}"><span class="trial-icon">${esc(def.icon)}</span><span class="trial-main"><b>${esc(def.name)}</b><span>${esc(def.text)}</span></span></button>`;
  });
  return `<div class="panel modal-box party-board pass-box">
    <div><div class="eyebrow">${which(g)} · ${esc(TRIALS[g.game].name)}</div><h2>${esc(won.join(' and '))} ${won.length > 1 ? 'share the round' : 'wins the round'}</h2></div>
    ${speech(talk)}
    ${pointsTable(g, true)}
    <p class="pass-choice"><b style="color:${PASS_COLORS[g.picker]}">${PASS_MARKS[g.picker]} ${esc(g.names[g.picker]!)}</b> picks what comes next${last ? ', and it counts double' : ''}:</p>
    <div class="trial-grid pass-offers">${cards.join('')}</div>
    <div class="modal-actions">${LEAVE}</div>
  </div>`;
}

export function passCupHtml(g: PassGame, talk: PassTalk | null): string {
  const cup = g.champions.map((i) => g.names[i]!);
  return `<div class="panel modal-box party-board pass-box podium">
    <div><div class="eyebrow">${g.rounds === 1 ? esc(TRIALS[g.game].name) : `After ${g.rounds} rounds`}</div><h2>${cup.length > 1 ? `${esc(cup.join(' and '))} share the cup` : `The cup goes to ${esc(cup[0]!)}`}</h2></div>
    ${speech(talk)}
    ${pointsTable(g, false)}
    <div class="modal-actions">
      <button class="btn btn-primary" data-act="again"><span>Once more</span></button>
      <button class="btn" data-act="table">Change the table</button>
      <button class="btn" data-act="title">Title screen</button>
    </div>
  </div>`;
}
