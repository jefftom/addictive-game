/** Markup for the Ship's Log "Overheard" tab: everything the bridge has said about you. */
import { resolveSpeaker, type Scene } from '../story/director';
import { partsTold, sceneLines } from '../story/memory';
import { SERIALS } from '../story/scenes';
import type { SaveData } from '../meta/save';
import { esc } from './dom';

const linesHtml = (lines: Scene['lines'], save: SaveData): string =>
  lines
    .map((l) => {
      const c = resolveSpeaker(l.speaker, save.ship);
      return `<p style="--cc:${c.color}"><b>${esc(c.name)}</b> ${esc(l.text)}</p>`;
    })
    .join('');

const isPart = (id: string): boolean => SERIALS.some((s) => id.startsWith(`${s.id}.`));

/** Scenes heard; ids from another version are left out. */
export const heardCount = (save: SaveData): number => (save.story?.told ?? []).filter((id) => sceneLines(id)).length;

export function heardHtml(save: SaveData): string {
  const serials = SERIALS.map((s) => {
    const n = partsTold(save, s.id);
    const parts = s.parts.slice(0, n).map((lines, i) => `<li><span class="eyebrow">Part ${i + 1}</span>${linesHtml(lines, save)}</li>`);
    const rest = n === 0 ? 'It starts on one of your next runs.' : n < s.parts.length ? 'To be continued on one of your next runs.' : 'The end.';
    return `<section class="panel heard" tabindex="0"><div class="rank-row"><h3>${n > 0 ? esc(s.title) : '???'}</h3><span class="eyebrow">${n} of ${s.parts.length}</span></div>
      ${n > 0 ? `<ol>${parts.join('')}</ol>` : ''}<p class="dim">${rest}</p></section>`;
  }).join('');
  const moments = (save.story?.told ?? [])
    .filter((id) => !isPart(id))
    .map((id) => sceneLines(id))
    .filter((l): l is Scene['lines'] => !!l)
    .reverse()
    .map((lines) => `<li tabindex="0">${linesHtml(lines, save)}</li>`);
  return `<p class="dim">The bridge recorder is always on. The crew has asked who switched it on. Nobody has a paw up.</p>
    <div class="heard-serials">${serials}</div>
    ${moments.length > 0 ? `<section class="panel heard"><div class="rank-row"><h3>About you</h3><span class="eyebrow">Latest first</span></div><ol class="heard-moments">${moments.join('')}</ol></section>` : ''}`;
}
