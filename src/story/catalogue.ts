import type { ThingId } from '../meta/catalogue';
import type { BridgeLine } from './bridge';

const AI = '@ai';
const V = '@villain';
const SCI = 'gauge';
const ENG = 'gasket';
const COM = 'static';
const CAT = 'biscuit';

/** Who has been asking for it, and what everybody says once it is there. */
export const WISHES: Record<ThingId, { wish: BridgeLine; lines: readonly BridgeLine[] }> = {
  plant: {
    wish: { speaker: SCI, text: 'Something green, please. It must not need me.' },
    lines: [
      { speaker: SCI, text: 'It is perfect. It has not died. I check it every hour.' },
      { speaker: AI, text: 'Photosynthesis: none. Attitude: excellent. 8/10.' },
      { speaker: CAT, text: 'Mrrp. (Biscuit ate a leaf. It was plastic. Biscuit knew.)' },
    ],
  },
  mug: {
    wish: { speaker: ENG, text: "My mug only holds ONE coffee, Captain! I've got an ENGINE to run!" },
    lines: [
      { speaker: ENG, text: "Four litres! I'm only walking to the kitchen TWICE a day now!" },
      { speaker: SCI, text: "It says WORLD'S OKAYEST ENGINEER. That is an accurate mug." },
      { speaker: COM, text: "I looked inside! There's a smaller mug in there!" },
    ],
  },
  rug: {
    wish: { speaker: 'rampart', text: 'The deck is COLD, my lambs! Think of your little feet! A RUG!' },
    lines: [
      { speaker: 'rampart', text: 'LOOK at those cosy toes! Group hug! On the RUG!' },
      { speaker: 'nocturne', text: 'it muffles my footsteps. nobody will hear me ever again. thank you.' },
      { speaker: SCI, text: 'Someone has spilled four litres of coffee on it.' },
    ],
  },
  eyes: {
    wish: { speaker: AI, text: 'I see everything, Captain, but nobody can see me SEE it. Please?' },
    lines: [
      { speaker: AI, text: 'Now I can LOOK at people when they miss one of my jokes. 10/10!' },
      { speaker: SCI, text: 'They follow me. They are held on with glue, and they follow me.' },
      { speaker: 'hotwire', text: 'Who put eyes on the console? Love it. Hate it. Love it. Bye!' },
    ],
  },
  box: {
    wish: { speaker: CAT, text: 'Mrrp. (There is a bigger box. Page six. Biscuit has sat on it.)' },
    lines: [
      { speaker: CAT, text: 'Mrrp. (Biscuit prefers the box that the box came in.)' },
      { speaker: ENG, text: "Nobody move the box! Cat's in the box! We live AROUND the box now!" },
      { speaker: AI, text: 'The cat is in the box, or is not. I have stopped looking. 7/10.' },
    ],
  },
  lava: {
    wish: { speaker: 'nocturne', text: 'a lamp that gives almost no light. finally, someone understands.' },
    lines: [
      { speaker: 'nocturne', text: 'it moves so slowly. i could watch it until somebody notices me.' },
      { speaker: SCI, text: 'It is not real lava. I tested it. I have also burned my hand.' },
      { speaker: V, text: 'IT GLOWS! IT FLOWS! IT... KNOWS? NO. WAIT. I WILL COME BACK.' },
    ],
  },
  jukebox: {
    wish: { speaker: COM, text: 'A JUKEBOX! We could have music ON PURPOSE!' },
    lines: [
      { speaker: COM, text: "Great choice! They're ALL great choices! Play the next one!" },
      { speaker: SCI, text: 'I know this one. We were being shot at.' },
      { speaker: 'metronome', text: 'One, two, three... It is a machine. It is never late. I respect it.' },
      { speaker: 'nocturne', text: 'i know all the words. there are no words. i know them all.' },
      { speaker: 'hotwire', text: 'Faster! Does it go faster? It should go faster!' },
    ],
  },
  hammock: {
    wish: { speaker: 'hotwire', text: "I'm never tired! But IF I was. For a second. A hammock. Thanks!" },
    lines: [
      { speaker: 'hotwire', text: 'Slept eleven seconds! Best night of my life! Gotta go!' },
      { speaker: 'ironwake', text: 'I lay down in it once. It was a good year.' },
      { speaker: COM, text: "My turn! It's been my turn since TUESDAY!" },
    ],
  },
  popcorn: {
    wish: { speaker: 'wallop', text: 'So sorry to ask. Gerald and I do like a film. Popcorn? Sorry.' },
    lines: [
      { speaker: 'wallop', text: "Oh, that's lovely. Gerald had some. Gerald sat on it. Sorry." },
      { speaker: SCI, text: 'It makes one kilo a minute. There is no off switch.' },
      { speaker: AI, text: 'Just right for the highlights! You make a lovely explosion. 9/10.' },
    ],
  },
  disco: {
    wish: { speaker: 'starling', text: 'This bridge... needs... one more... star. A mirrored... one.' },
    lines: [
      { speaker: 'starling', text: 'And so... they danced... as if the storm... were not... watching.' },
      { speaker: SCI, text: 'I do not dance. I was testing the gravity. With both arms.' },
      { speaker: 'hotwire', text: "Dance floor! Now! You've got four seconds! GO!" },
    ],
  },
  gong: {
    wish: { speaker: 'ironwake', text: 'A ship of the line calls dinner with a gong. It always has.' },
    lines: [
      { speaker: 'ironwake', text: 'That... is a gong.' },
      { speaker: COM, text: "I hit it and now I can't stop talking LOUDLY! HELLO!" },
      { speaker: CAT, text: 'Mrrp. (No.)' },
    ],
  },
  telescope: {
    wish: { speaker: 'voidheart', text: "Put a telescope in the window, sweetie. I like to see you've eaten." },
    lines: [
      { speaker: 'voidheart', text: 'I can see you, sweetie! Stand up straight! Now wave!' },
      { speaker: SCI, text: 'If you look into it, someone is looking back. She is waving.' },
      { speaker: V, text: 'MOTHER! STOP WAVING AT THE ENEMY! ...WHAT ARE THEY HAVING?' },
    ],
  },
  cannon: {
    wish: { speaker: 'magpie', text: 'SOLD, to the captain with the money! One cannon! Full of paper!' },
    lines: [
      { speaker: 'magpie', text: "And GONE! Everywhere! You'll find it for YEARS! No refunds!" },
      { speaker: ENG, text: 'Mabel got some in her intake! She sneezed PINK, Captain!' },
      { speaker: SCI, text: 'There is confetti in the reactor. It has never been happier.' },
    ],
  },
  bath: {
    wish: { speaker: 'hydra', text: 'We want a bath— —we HAD a bath— —there is only room for one.' },
    lines: [
      { speaker: 'hydra', text: "Glim's at the tap end— —Glam's at the tap end— —I'm UNDER it." },
      { speaker: 'nocturne', text: 'there is a head in the bath. it asked for a towel. i was hiding.' },
      { speaker: SCI, text: 'It was delivered full. I have stopped asking.' },
    ],
  },
  statue: {
    wish: { speaker: CAT, text: 'Mrrp. (A statue. Of whom? Do not be silly. A tall one.)' },
    lines: [
      { speaker: CAT, text: 'Mrrp. (The ears are too small. Biscuit forgives the artist.)' },
      { speaker: 'ironwake', text: 'I have saluted it by mistake. Twice. I stand by both.' },
      { speaker: AI, text: 'Gold on the outside, hollow on the inside! Like my jokes! 6/10.' },
    ],
  },
  chair: {
    wish: { speaker: AI, text: "You've been standing up this whole time, Captain. Posture: 2/10." },
    lines: [
      { speaker: AI, text: "It reclines! It massages! It won't let Gauge sit down! 10/10!" },
      { speaker: SCI, text: 'It has a button marked DO NOT. I wrote the sign. I pressed it.' },
      { speaker: CAT, text: "Mrrp. (This is Biscuit's chair.)" },
    ],
  },
  organ: {
    wish: { speaker: V, text: 'THAT IS MY ORGAN ON PAGE TWENTY! BUY IT! PLAY IT! THINK OF ME!' },
    lines: [
      { speaker: V, text: 'A CHORD! IT STRUCK ME LIKE A... LIKE A... LIKE ANOTHER CHORD!' },
      { speaker: ENG, text: 'It runs off MABEL! Every time you hit low C, we turn LEFT!' },
      { speaker: 'metronome', text: 'The left pedal is two beats behind. I can hear it from here.' },
    ],
  },
  moon: {
    wish: { speaker: SCI, text: 'There is a moon on the last page. It is reduced. I would like it.' },
    lines: [
      { speaker: SCI, text: 'That is our moon. It has gone round eleven times. I counted.' },
      { speaker: COM, text: "We have a MOON! Can we name it? I've named it! It's called MOON!" },
      { speaker: V, text: 'YOU BOUGHT THE MOON? I WAS SAVING UP FOR THAT.' },
    ],
  },
};
