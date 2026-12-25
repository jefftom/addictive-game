import type { Rng } from '../core/rng';
import type { LunchId } from '../game/types';
import type { Line } from './script';

/** What whoever packed it says when the lid comes off. */
export const LUNCH_LINES: Record<LunchId, readonly Line[]> = {
  stew: [
    { speaker: 'gasket', text: "That stew's been going since Tuesday! Not THIS Tuesday!" },
    { speaker: 'gasket', text: 'Secret ingredient: engine! Eat up!' },
    { speaker: 'gauge', text: 'The spoon is standing up by itself. Proceed.' },
  ],
  sandwich: [
    { speaker: 'gauge', text: 'Bread, filling, bread. In that order. Enjoy.' },
    { speaker: 'gauge', text: 'I cut it diagonally. There is a form about it.' },
    { speaker: '@ai', text: 'Regulation Sandwich. I was hoping for a byte. 7/10.' },
  ],
  tin: [
    { speaker: '@ai', text: "I scanned the tin. It says 'tin'. 5/10, tin." },
    { speaker: '@ai', text: "Could be a relic! Could be peaches! It's a relic. 8/10." },
    { speaker: 'gauge', text: 'The label fell off in the last century. Good luck.' },
  ],
  cake: [
    { speaker: 'static', text: 'Somebody out there BAKED for us! With icing and everything!' },
    { speaker: 'static', text: 'It says "Go little ship" on it! I only licked the G!' },
    { speaker: 'gasket', text: "Leave me a corner piece! That's all I ask! TWO corners!" },
  ],
  fish: [
    { speaker: 'biscuit', text: 'Mrrp. (Biscuit has already seen to the other half.)' },
    { speaker: 'biscuit', text: 'Mrrp! (This is the greatest gift Biscuit has to give.)' },
    { speaker: 'gauge', text: 'Half a fish. Everything within a mile is now following us.' },
  ],
  peppers: [
    { speaker: 'starling', text: 'They are hot, crew... as hot... as my entrances...' },
    { speaker: 'starling', text: 'I am not crying... It is... the drama...' },
    { speaker: 'gasket', text: "They're eating through the hull! They're DELICIOUS!" },
  ],
  cocoa: [
    { speaker: 'rampart', text: 'Drink up, my lamb! There is a hug at the bottom!' },
    { speaker: 'rampart', text: 'Five marshmallows! One for every time I worry about you!' },
    { speaker: '@ai', text: 'Hull temperature: toasty. Morale: also toasty. 9/10.' },
  ],
  battery: [
    { speaker: 'gasket', text: "Mabel's old battery! She won't miss it! She MIGHT miss it!" },
    { speaker: 'gauge', text: 'That is not food. It has been licked anyway.' },
    { speaker: '@ai', text: "I'd tell you a battery joke, but there's no charge. 9/10." },
  ],
  espresso: [
    { speaker: 'hotwire', text: "Drink it cold, it's fast— it's faster— it's gone—" },
    { speaker: 'hotwire', text: 'I had nine of those today and I feel completely n—' },
    { speaker: 'gauge', text: 'Your hands are vibrating. That is now a feature.' },
  ],
  basket: [
    { speaker: '@villain', text: 'A GIFT! FROM NOBODY! WITH LOVE! IGNORE THE NOISE INSIDE!' },
    { speaker: '@villain', text: 'YOU TOOK THE FRUIT! MY FRUIT HAS FRIENDS! SO MANY FRIENDS!' },
    { speaker: 'gauge', text: 'The pears are moving. I advise a brisk pace.' },
  ],
};

export function lunchLine(id: LunchId, rng: Rng): Line {
  return rng.pick(LUNCH_LINES[id]);
}
