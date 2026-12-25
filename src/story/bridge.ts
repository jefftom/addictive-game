import type { BossId } from './script';

export interface BridgeLine {
  speaker: string;
  text: string;
}

const AI = '@ai';
const V = '@villain';
const SCI = 'gauge';
const ENG = 'gasket';
const COM = 'static';
const CAT = 'biscuit';

/** What each captain left behind, and what there is to say about it. */
export const TROPHIES: Record<BossId, { name: string; lines: readonly BridgeLine[] }> = {
  warden: {
    name: 'The List',
    lines: [
      { speaker: SCI, text: 'We are on it now. Page one. Somebody has spelled us wrong.' },
      { speaker: COM, text: "I've added everybody! Even Biscuit! ESPECIALLY Biscuit!" },
      { speaker: 'warden', text: 'That is a copy. I have a copy of the copy. Please sign here.' },
    ],
  },
  loom: {
    name: 'The Second-Best Scissors',
    lines: [
      { speaker: 'loom', text: 'Keep them, darling. I have better. Do NOT run with them.' },
      { speaker: ENG, text: "They go through HULL, Captain! I've been making snowflakes!" },
      { speaker: SCI, text: 'There is a snowflake-shaped hole in the airlock. I have questions.' },
    ],
  },
  hydra: {
    name: 'A Molar',
    lines: [
      { speaker: 'hydra', text: 'It was loose— —it was NOT loose— —it was mine, actually.' },
      { speaker: AI, text: 'Brushed twice a day. By whom? They have no arms. 8/10.' },
      { speaker: COM, text: 'I put it under my pillow! I got a very big coin!' },
    ],
  },
  magpie: {
    name: 'The Gavel',
    lines: [
      { speaker: COM, text: 'Sold! To us! ...I just like saying it! SOLD!' },
      { speaker: 'magpie', text: 'You cannot OWN it! You are only the highest bidder! So far!' },
      { speaker: SCI, text: 'We have bought the ceiling twice. Please take it off Ensign Static.' },
    ],
  },
  voidheart: {
    name: 'The Scarf',
    lines: [
      { speaker: 'voidheart', text: 'It goes round twice, sweetie. You have a neck somewhere.' },
      { speaker: SCI, text: 'It is warm. I have put that in the report. I am also wearing it.' },
      { speaker: V, text: 'SHE NEVER MADE ME ONE THAT LONG. I MEAN: HOW TERRIBLE FOR YOU.' },
    ],
  },
  metronome: {
    name: 'The Small One',
    lines: [
      { speaker: SCI, text: 'It has not stopped since it came aboard. Neither has my left eye.' },
      { speaker: 'metronome', text: 'You may keep the small one. It is wiser than you.' },
      { speaker: ENG, text: "Mabel's started ticking along! She's got RHYTHM, Captain!" },
    ],
  },
  facetius: {
    name: 'Collected Poems, Volume One',
    lines: [
      { speaker: V, text: 'SIGNED BY THE AUTHOR! TWICE! THE SECOND TIME IS BETTER!' },
      { speaker: AI, text: 'Two hundred pages, and still nothing rhymes with shard. 6/10.' },
      { speaker: 'voidheart', text: "I have the first edition. It is in crayon. It is his best work." },
    ],
  },
};

/** Somebody rang the bell. */
export const BELL_RUNG: readonly BridgeLine[] = [
  { speaker: COM, text: 'DING! I love it! Can we do it again? Can we do it FOREVER?' },
  { speaker: SCI, text: 'That is the signal for lunch. Now everybody thinks it is lunch.' },
  { speaker: AI, text: 'It used to be an A. We flew into something. Now it is an A flat. 8/10.' },
  { speaker: ENG, text: 'Mabel answers when you ring it! Listen! ...She said DING, Captain!' },
  { speaker: CAT, text: 'Mrrp. (Biscuit was asleep. Biscuit will remember this.)' },
  { speaker: V, text: 'CAN YOU KEEP IT DOWN? SOME OF US ARE COMPOSING.' },
];

/** Somebody stroked the cat. */
export const CAT_PETTED: readonly BridgeLine[] = [
  { speaker: CAT, text: 'Mrrp. (Acceptable. Continue.)' },
  { speaker: CAT, text: 'Mrrp. (Lower. Left. There.)' },
  { speaker: CAT, text: 'Mrrp. (That is enough. No, it is not.)' },
  { speaker: CAT, text: 'Mrrp. (You may be captain until Biscuit wakes up.)' },
  { speaker: CAT, text: 'Mrrp... (Biscuit has no further comments.)' },
];

export const FRIDGE_EMPTY: BridgeLine = { speaker: 'rampart', text: 'The BIG fridge is EMPTY, my lambs! Send me a postcard from out there!' };

/** Nobody has touched anything yet. */
export const BRIDGE_QUIET: readonly BridgeLine[] = [
  { speaker: COM, text: "Captain on the bridge! Mind the cat! That's the CAT'S window!" },
  { speaker: SCI, text: 'Please do not touch anything. You are going to touch everything.' },
  { speaker: AI, text: 'Welcome home! The view is new. The smell is Biscuit. 9/10.' },
];
