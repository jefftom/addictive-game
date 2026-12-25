import type { Rng } from '../core/rng';
import type { PassiveId, ShipName, WeaponId } from '../game/types';
import type { Line } from './script';

/** What gets said while the name is being painted on the hull: about one half of it or the other. */
export const HULL_NOUNS: Record<WeaponId, readonly Line[]> = {
  pulse: [
    { speaker: 'gauge', text: 'A doorbell. It is loud, and somebody always comes. Approved.' },
    { speaker: '@villain', text: 'STOP RINGING! I KNOW IT IS YOU! I CAN SEE THE SHIP!' },
  ],
  orbit: [
    { speaker: 'gasket', text: 'A salad spinner! With the lid off! Stand back, lettuce!' },
    { speaker: '@ai', text: 'Salad spinner. Everyone we meet comes out shredded. 8/10.' },
  ],
  nova: [
    { speaker: 'gauge', text: 'Gesundheit. That will be the official battle report.' },
    { speaker: 'biscuit', text: 'Mrrp. (Biscuit has been sneezed on before. Biscuit remembers.)' },
  ],
  arc: [
    { speaker: 'gasket', text: 'A TOASTER! Mabel always wanted a toaster!' },
    { speaker: '@ai', text: 'Toaster! Finally, a ship that browns both sides. 9/10.' },
  ],
  disc: [
    { speaker: '@villain', text: 'THAT IS MY GOOD CHINA! I HAVE GUESTS COMING!' },
    { speaker: 'static', text: 'Fleet Command would like its dinner plate back! Clean, please!' },
  ],
  seeker: [
    { speaker: 'gauge', text: 'A beehive. Do not pat it. I have put up a sign.' },
    { speaker: '@ai', text: "Beehive! I'd make a joke, but I'd only get stung. 7/10." },
  ],
  mines: [
    { speaker: 'static', text: 'Road works ahead! The fleet is ever so sorry for the delay!' },
    { speaker: '@villain', text: 'I HAVE COMPLAINED ABOUT THE ROADS OUT HERE. TWICE!' },
  ],
  lance: [
    { speaker: '@ai', text: 'Toothpick. Small word. Very large hole. 8/10.' },
    { speaker: '@villain', text: 'A TOOTHPICK? PLEASE. I AM NOT EVEN... OW.' },
  ],
  buoys: [
    { speaker: 'gasket', text: 'Every garden needs a gnome! Ours shoots back!' },
    { speaker: 'gauge', text: 'The gnomes are armed. The garden is safe.' },
  ],
  wake: [
    { speaker: 'gasket', text: 'Barbecue! Who brought buns? SOMEBODY must have buns!' },
    { speaker: 'biscuit', text: 'Mrrp? (Biscuit asks who is watching the sausages.)' },
  ],
  starfall: [
    { speaker: '@villain', text: 'A CHANDELIER? AT LAST, SOMEBODY OUT HERE WITH TASTE!' },
    { speaker: 'gauge', text: 'It is a chandelier. It is falling. Both are intended.' },
  ],
};

export const HULL_WORDS: Record<PassiveId, readonly Line[]> = {
  power: [
    { speaker: 'gauge', text: 'Unreasonable is a technical term. I looked it up.' },
    { speaker: '@villain', text: 'UNREASONABLE! THAT IS THE WORD I USED IN MY LETTER!' },
  ],
  overclock: [
    { speaker: 'gasket', text: "I put the coffee IN the engine! It's fine! Everything's fine!" },
    { speaker: '@ai', text: 'Overcaffeinated? Who, us? Us? No. Who said that? 8/10.' },
  ],
  amp: [
    { speaker: 'gasket', text: 'Extra-large! I let the seams out myself!' },
    { speaker: '@villain', text: 'IT DOES NOT FIT IN MY SKY. I MEASURED.' },
  ],
  thrusters: [
    { speaker: 'gauge', text: 'Runaway. The brakes were always decorative.' },
    { speaker: 'static', text: 'Fleet to runaway ship! Do wave as you go past!' },
  ],
  magnet: [
    { speaker: 'biscuit', text: 'Mrrp. (There is a spoon stuck to Biscuit. Several spoons.)' },
    { speaker: '@ai', text: "Clingy! It isn't us. It's the magnets. 8/10." },
  ],
  plating: [
    { speaker: 'gauge', text: 'Well-padded. Somebody has welded on the sofa.' },
    { speaker: 'static', text: 'Everyone at Fleet Command says you look ever so cosy!' },
  ],
  nanites: [
    { speaker: 'gasket', text: "It cleans ITSELF! Thirty years I've been holding a mop!" },
    { speaker: 'biscuit', text: 'Mrrp. (Biscuit does this too. Nobody painted it on a hull.)' },
  ],
  fortune: [
    { speaker: 'gauge', text: 'Nobody is this lucky. I am keeping an eye on the dice.' },
    { speaker: '@villain', text: 'CHEATS! I HAVE LOST FOURTEEN COIN TOSSES IN A ROW!' },
  ],
  velocity: [
    { speaker: '@ai', text: 'Impatient! Are we there yet? Are we there yet? 7/10.' },
    { speaker: 'static', text: 'Fleet to... oh. They hung up before I said hello!' },
  ],
  dashcoil: [
    { speaker: 'gauge', text: 'Please sit still. That was addressed to the ship.' },
    { speaker: 'gasket', text: "Can't sit still, this one! Takes after me!" },
  ],
  crit: [
    { speaker: 'gauge', text: 'Nitpicking. I would have used a smaller font.' },
    { speaker: '@ai', text: "Well, ACTUALLY, it's pronounced 'critical'. 6/10." },
  ],
};

export function hullLine(name: ShipName, rng: Rng): Line {
  return rng.pick([...HULL_NOUNS[name.weapon], ...HULL_WORDS[name.passive]]);
}
