import type { Rng } from '../core/rng';
import type { Speaker } from './script';

/**
 * What the crew says when a pilot passes the best score of another captain on this device. `{who}` is the other
 * one's name, up to twelve letters. It is always good news for whoever is flying, and never a jab at the other.
 */
export const PASSED_MATE: readonly { speaker: Speaker; text: string }[] = [
  { speaker: 'wink', text: 'You have passed {who}! I rate the drama ten out of ten!' },
  { speaker: 'hotwire', text: "That was {who}'s best! WAS! Go, go, go!" },
  { speaker: 'gauge', text: 'You have overtaken {who}. The gap is growing. I am measuring it.' },
  { speaker: 'rampart', text: 'Past {who}! Share a snack afterwards, the pair of you!' },
  { speaker: 'static', text: 'Message for {who}: they did it! Shall I send it? I am sending it!' },
  { speaker: 'gasket', text: "Past {who}! Leave the seat how you found it, mind!" },
  { speaker: 'biscuit', text: "Mrrp. (Has moved from {who}'s lap to yours.)" },
  { speaker: 'nocturne', text: 'you slipped past {who}. quietly. well. not that quietly.' },
  { speaker: 'facetius', text: 'I PREFERRED {who}. {who} LET ME FINISH MY SENTENCES.' },
];

export function passedMate(rng: Rng, name: string): { speaker: Speaker; text: string } {
  const { speaker, text } = rng.pick(PASSED_MATE);
  return { speaker, text: text.replaceAll('{who}', speaker === 'facetius' ? name.toUpperCase() : speaker === 'nocturne' ? name.toLowerCase() : name) };
}
