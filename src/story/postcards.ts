import type { Moment } from '../meta/moments';
import type { ShipId } from '../game/types';
import type { BossId } from './script';

/** What somebody aboard, or somebody who is not any more, writes under a picture of the run. */
export interface PostcardLine {
  speaker: string;
  text: string;
}

const AI = 'wink';
const V = 'facetius';
const SCI = 'gauge';
const ENG = 'gasket';
const COM = 'static';
const CAT = 'biscuit';

/** The loser of a captain's fight writes the card. */
export const POSTCARDS_BOSS: Record<BossId, PostcardLine> = {
  warden: { speaker: 'warden', text: 'You were not on the list. You are now. In pen.' },
  hydra: { speaker: 'hydra', text: 'We hunted— —in spirals— —please send ginger tea.' },
  voidheart: { speaker: 'voidheart', text: 'You broke my heart, dear. Wear a scarf anyway. Love, Mom.' },
  loom: { speaker: 'loom', text: 'Darling, the explosion suited me. Your hull does not suit you.' },
  magpie: { speaker: 'magpie', text: 'Going once! Going twice! Gone! It was me. I was the lot.' },
  metronome: { speaker: 'metronome', text: 'A fine finale. You were two beats early. I shall write.' },
  facetius: { speaker: V, text: 'THAT WAS NOT THE ENDING I WROTE. I ENCLOSE MY NOTES. ALL FORTY PAGES.' },
};

export const POSTCARDS: Record<Moment['kind'], readonly PostcardLine[]> = {
  captain: [
    { speaker: AI, text: 'They wanted a big finish. We delivered. No signature needed. 8/10.' },
    { speaker: COM, text: 'They hung up on us! Mid-gloat! I think we won!' },
  ],
  won: [
    { speaker: V, text: 'I AM NOT CRYING. IT IS CONDENSATION. WRITE BACK SOON.' },
    { speaker: COM, text: 'We are coming home! Put the kettle on! I told everybody!' },
  ],
  end: [
    { speaker: V, text: 'WISH YOU WERE HERE. YOU WERE. BRIEFLY.' },
    { speaker: SCI, text: 'The ship is now in several places. All of them have a view.' },
    { speaker: ENG, text: 'New ship is ready, Captain! Mabel says hello!' },
  ],
  burst: [
    { speaker: SCI, text: 'I counted them twice. The second time there was nobody to count.' },
    { speaker: AI, text: 'They went to pieces over you. 8/10.' },
    { speaker: COM, text: 'They all hung up at once! I had not even said hello!' },
  ],
  escape: [
    { speaker: ENG, text: 'The hull was at its limit! ...NEW LIMIT! I am running out of wall!' },
    { speaker: SCI, text: 'Shields at 20%. Hull at less. Morale at Tuesday.' },
  ],
  shaves: [
    { speaker: AI, text: 'That was a close shave. Very smooth. 9/10.' },
    { speaker: SCI, text: 'Distance to the nearest bullet: rude.' },
  ],
  comet: [
    { speaker: AI, text: 'You really bowled them over. 10/10. No notes.' },
    { speaker: COM, text: 'Somebody is asking for their comet back! I said wrong number!' },
  ],
  flash: [
    { speaker: AI, text: 'What a gas. I have waited years to say that. 10/10.' },
    { speaker: SCI, text: 'It was foggy. Then it was not. Then it was very not.' },
  ],
  evolve: [
    { speaker: ENG, text: 'It EVOLVED! I took my hat off! It was on fire anyway!' },
    { speaker: SCI, text: 'It was a perfectly good weapon. Now it has opinions.' },
    { speaker: AI, text: 'They grow up so fast. This one did it all at once. 9/10.' },
  ],
  fusion: [
    { speaker: ENG, text: 'Two guns, one mount, no paperwork! Nobody show this to Gauge!' },
    { speaker: SCI, text: 'I have seen the mount. I am writing the paperwork.' },
  ],
  loop: [
    { speaker: CAT, text: 'Mrrp. (I run in circles every night. Nobody takes MY picture.)' },
    { speaker: AI, text: 'That one really came full circle. 9/10.' },
  ],
  tag: [
    { speaker: COM, text: 'Two ships, one rope, no plan! Greetings from all of us!' },
    { speaker: AI, text: 'They were at the end of their rope. It was our rope. 9/10.' },
  ],
  throw: [
    { speaker: SCI, text: 'Gerald was here. Gerald was also over there.' },
    { speaker: COM, text: 'Gerald says hello! Everybody else says ow!' },
  ],
  back: [
    { speaker: SCI, text: 'Nobody was left behind. That one is on a separate card.' },
    { speaker: COM, text: 'One of us left! One of us came back! I cried on the console!' },
  ],
  catch: [
    { speaker: ENG, text: 'Mabel popped out for some air! She is back! She liked it!' },
    { speaker: SCI, text: 'One engine. Ours. Then not ours. Then ours.' },
  ],
};

/** Anybody, about any picture. */
export const POSTCARDS_ANY: readonly PostcardLine[] = [
  { speaker: COM, text: 'Weather: sparkly. Food: cocoa. Wish you were here!' },
  { speaker: CAT, text: 'Mrrp. (I slept through this. It looks loud.)' },
  { speaker: V, text: 'THE LIGHT IS ADEQUATE. THE SUBJECT IS SMALL. ANY NOTES?' },
  { speaker: SCI, text: 'This picture is accurate to within one triangle.' },
  { speaker: ENG, text: 'I took this one with my good spanner! It is also a camera!' },
  { speaker: CAT, text: 'Mrrp. (I pushed the camera off the console. You are welcome.)' },
];

/** The captain's own words, by ship. */
export const POSTCARDS_CAPTAIN: Record<ShipId, PostcardLine> = {
  spark: { speaker: 'starling', text: 'Behold... our finest... hour. My jawline... is just... off the edge.' },
  vanguard: { speaker: 'ironwake', text: 'I was there. The ship was there. The others were there.' },
  tempest: { speaker: 'hotwire', text: 'Nice place, saw all of it, cannot stop, bye!' },
  bastion: { speaker: 'rampart', text: 'This one goes on the BIG fridge, my lambs!' },
  phantom: { speaker: 'nocturne', text: 'you cannot see me in this picture. i was magnificent.' },
  carton: { speaker: 'captain_biscuit', text: 'Mrrp. (There is a box in it. It is a good picture.)' },
  tug: { speaker: 'wallop', text: 'So sorry about the mess. Gerald sends his regards. Beep!' },
};
