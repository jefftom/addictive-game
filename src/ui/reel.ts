import { formatTime } from '../core/math';
import type { Moment } from '../meta/moments';
import type { Reel } from '../meta/reel';
import { clipType } from './clip';
import { $, esc } from './dom';

/** The results screen's box. It is there from the start, so nothing moves when the highlights are ready. `slim`: just the buttons, for a Trial or a dare. */
export function reelBoxHtml(moments: readonly Moment[], slim = false): string {
  if (moments.length === 0) return '';
  // Inside somebody else's page a file may have nowhere to go.
  const own = window.top === window;
  // A short run may have nothing to show but its end. That is worth a look, not a film.
  const last = moments.length === 1 && moments[0]!.kind === 'end';
  return `<div class="${slim ? 'slim' : 'panel'} res-reel" style="--k:0">
    <button class="btn btn-violet" data-act="reel" disabled><i class="play" aria-hidden="true"></i><span>${last ? 'How it ended' : 'Highlights'}</span></button>
    ${last || clipType() === null || !own ? '' : '<button class="btn" data-act="clip" disabled>Make a video</button>'}
    <button class="btn" data-act="postcard" disabled>Postcard</button>
    ${slim || last ? '' : `<p>${moments.map((m) => `<span>${esc(m.title)}</span>`).join(' · ')}</p>`}
  </div>`;
}

export function paintReelBox(box: HTMLElement, reel: Reel): void {
  box.style.setProperty('--k', reel.progress.toFixed(2));
  box.hidden = reel.state === 'failed';
  if (reel.state === 'ready') box.querySelectorAll('button').forEach((b) => { b.disabled = false; });
}

export function reelHtml(moments: readonly Moment[], recording: boolean): string {
  return `<div class="reel-top">
      <span class="eyebrow">${recording ? '<i class="rec"></i>Recording' : 'Highlights'}</span>
      <div class="reel-pips" aria-hidden="true">${moments.map(() => '<i></i>').join('')}</div>
      <button class="btn btn-sm" data-act="reel-close">${recording ? 'Cancel' : 'Back to results'}</button>
    </div>
    <div class="reel-caption" role="status"><span class="reel-time num"></span><b></b><span class="reel-sub"></span></div>
    <i class="reel-cut" aria-hidden="true"></i>`;
}

export function paintReel(s: HTMLElement, moments: readonly Moment[], i: number, time: number): void {
  const m = moments[i]!;
  s.style.setProperty('--k', '0');
  s.dataset.kind = m.kind;
  s.querySelectorAll('.reel-pips i').forEach((pip, n) => {
    pip.className = n < i ? 'seen' : n === i ? 'now' : '';
  });
  $(s, '.reel-time').textContent = formatTime(time);
  $(s, '.reel-caption b').textContent = m.title;
  $(s, '.reel-sub').textContent = m.sub;
  // The caption and the cut start over with every moment.
  for (const sel of ['.reel-caption', '.reel-cut']) {
    const e = $(s, sel);
    e.classList.remove('in');
    void e.offsetWidth;
    e.classList.add('in');
  }
}
