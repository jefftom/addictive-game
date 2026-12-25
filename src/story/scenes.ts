// What the bridge says once it knows you: content only, like ./script.ts (same voices, same limits).
// ./memory.ts decides which scene plays.
import type { EnemyKind, Hazard, MateId, ShipId } from '../game/types';
import type { BossId, Line } from './script';

const AI = '@ai';
const V = '@villain';
const SCI = 'gauge';
const ENG = 'gasket';
const COM = 'static';
const CAT = 'biscuit';

/** What finished a run: something that rammed or cut you, a stray bolt, or a blast. */
export type Culprit = EnemyKind | Hazard['kind'] | 'bolt';

/** Things a launch can be about, most personal first. Each scene is told once. */
export const MOMENTS = {
  // A ship on its first flight: the captain comes aboard.
  ship_vanguard: [
    { speaker: ENG, text: "This one's got no reverse gear, Captain! I've looked everywhere!" },
    { speaker: 'ironwake', text: 'Good.' },
  ],
  ship_tempest: [
    { speaker: COM, text: 'Captain Hotwire! Welcome aboard! I wrote a little welcome spee—' },
    { speaker: 'hotwire', text: "Loved it, cried twice, we're already mov—" },
  ],
  ship_bastion: [
    { speaker: 'rampart', text: 'MORNING, my lambs! There is cocoa on every console! Drink up!' },
    { speaker: SCI, text: 'There is cocoa in the sensors. Readings: delicious.' },
  ],
  ship_phantom: [
    { speaker: COM, text: "Has anybody seen the captain? We've launched! Who's flying?" },
    { speaker: 'nocturne', text: 'nobody ever sees me come in. good evening, ensign.' },
  ],

  ship_carton: [
    { speaker: SCI, text: 'Captain. The box is moving. The box has engines.' },
    { speaker: ENG, text: "I gave that cat a BLANKET! Where did the ENGINES come from?" },
    { speaker: 'captain_biscuit', text: 'Mrrp. (Captain Biscuit. Do keep up.)' },
  ],

  ship_tug: [
    { speaker: ENG, text: "Captain, she's TOWING something! There's a great big BALL on the back!" },
    { speaker: 'wallop', text: "That's Gerald. So sorry about your hangar door. I've left a note." },
  ],

  // How the last run went.
  won_first: [
    { speaker: AI, text: 'Captain, we WON last time. I checked the maths. Then I danced.' },
    { speaker: COM, text: 'Fleet Command wants to see it again! They had the wrong channel on!' },
  ],
  won_5: [
    { speaker: V, text: 'FIVE TIMES! I HAVE HAD TO BUY A SECOND NOTEBOOK, JUST FOR THE SULKING!' },
    { speaker: AI, text: 'Five wins! High five! I have no hands. Imagine it. 8/10.' },
  ],
  won_20: [
    { speaker: SCI, text: 'Twenty victories. Statistically, the storm should be nervous.' },
    { speaker: V, text: 'THE STORM IS NOT NERVOUS! WHO TOLD YOU THE STORM WAS NERVOUS?' },
  ],
  won_again: [
    { speaker: SCI, text: 'We won again. I have run out of certificates. I used a napkin.' },
    { speaker: ENG, text: "I'm writing the NEW LIMITS on the floor now! Mind your feet, Captain!" },
  ],
  close: [
    { speaker: SCI, text: 'We were under a minute from the end. I have not blinked since.' },
    { speaker: ENG, text: "Mabel wants another go! She's FURIOUS! Listen to that! That's fury!" },
  ],
  brief: [
    { speaker: AI, text: 'Last run was very short. I am calling it a trailer. 7/10.' },
    { speaker: COM, text: 'Fleet Command says it counts! They did not say as WHAT!' },
  ],
  left: [
    { speaker: COM, text: "Captain! You're back! We kept the engine running for you!" },
    { speaker: ENG, text: "KEPT it running? I've been stood on this pedal the whole time!" },
  ],
  away: [
    { speaker: COM, text: "Captain! You're back! We've missed you! Somebody's in your chair!" },
    { speaker: CAT, text: 'Mrrp. (Biscuit was keeping it warm. Biscuit would like that noted.)' },
  ],
  night: [
    { speaker: 'voidheart', text: 'Is that the little ship? Still UP? At this hour? Does your mother know?' },
    { speaker: V, text: 'MOTHER, WE ARE IN THE MIDDLE OF A WAR!' },
    { speaker: 'voidheart', text: 'Then you can both have one more go, and THEN bed.' },
  ],

  // The weather, turned up on purpose.
  storm_10: [
    { speaker: SCI, text: 'This is the highest Storm Level. Behind it is a cupboard. That is all.' },
    { speaker: COM, text: 'Fleet Command would like your autograph! And your reasons!' },
  ],
  storm_5: [
    { speaker: V, text: 'YOU ASKED FOR MORE STORM? NOBODY EVER ASKS FOR MORE. I MAY NEED A MOMENT.' },
    { speaker: AI, text: 'Storm Level five! The outlook: triangles, turning to more triangles. 9/10.' },
  ],
  storm_1: [
    { speaker: SCI, text: 'The Storm Level has been raised. I asked who did it. Everyone looked at you.' },
    { speaker: ENG, text: "Mabel LOVES bad weather, Captain! She's never been in any!" },
  ],

  // Round numbers.
  runs_100: [
    { speaker: SCI, text: 'This is launch one hundred. Shields at 20%. It has been an honour. That is all.' },
    { speaker: COM, text: 'Lt. Gauge! Are you CRYING?' },
    { speaker: SCI, text: 'My face is at 20%. Regulation 20 covers faces.' },
  ],
  runs_50: [
    { speaker: AI, text: 'Fifty launches! I am out of puns. Only joking. I would never desert you. 9/10.' },
    { speaker: SCI, text: 'I had already written the thank-you note.' },
  ],
  runs_25: [
    { speaker: COM, text: 'Twenty-five launches! I made a cake! It was round when I made it!' },
    { speaker: CAT, text: 'Mrrp. (It is a very comfortable cake.)' },
  ],
  runs_10: [
    { speaker: ENG, text: 'Ten ships, Captain! I keep one bolt from each! They have NAMES!' },
    { speaker: SCI, text: 'I asked where all the spares come from. I was told not to ask why.' },
  ],
  overlord: [
    { speaker: V, text: 'HELLO. IT IS I. THE NEW RHYME WAS VERY WELL RECEIVED. BY MY MOTHER.' },
    { speaker: COM, text: "He's asking if we're free later! There's an open mic! He IS the open mic!" },
  ],
  combo_1000: [
    { speaker: V, text: 'A THOUSAND IN A ROW! I STOPPED COUNTING AT NINE HUNDRED TO HAVE A LIE-DOWN!' },
    { speaker: SCI, text: 'I did not stop. It was one thousand. I have framed the abacus.' },
  ],
  combo_500: [
    { speaker: V, text: 'FIVE HUNDRED IN A ROW?! I COUNTED! I HAD TO BORROW FINGERS!' },
    { speaker: AI, text: 'He is one big crystal, Captain. Whose fingers? 10/10.' },
  ],
} satisfies Record<string, readonly Line[]>;

export type MomentId = keyof typeof MOMENTS;

/** Someone new on the wing at launch. */
export const WING: Record<MateId, readonly Line[]> = {
  crumb: [
    { speaker: COM, text: "Crumb's on our wing! In formation! There's a tiny little scarf!" },
    { speaker: CAT, text: 'Mrrp. (Biscuit is not looking. Biscuit is absolutely looking.)' },
  ],
  pip: [
    { speaker: SCI, text: 'Cadet Pip is on our wing. Cadet. That is the wrong wing.' },
    { speaker: COM, text: "Pip says it's the right wing! Pip has checked! It's the left!" },
  ],
  dot: [
    { speaker: ENG, text: "Dot's out there with a welder! In a BATTLE! I've never been prouder!" },
    { speaker: SCI, text: 'She has asked me to hold the torch. I am indoors. I am holding the torch.' },
  ],
  marge: [
    { speaker: AI, text: 'Big Marge has the wing! Nothing gets past Marge! I asked Marge!' },
    { speaker: V, text: 'WHO PARKED A TUG IN MY ARMADA? ...NEVER MIND. SHE LOOKED AT ME.' },
  ],
  nana: [
    { speaker: COM, text: "Nana Purl says wear a hat, Captain! She's knitted one for the SHIP!" },
    { speaker: 'voidheart', text: 'Ooh, is that cable stitch? Lovely work. Where do you get your wool?' },
  ],
  moss: [
    { speaker: SCI, text: 'Moss says there is gold ahead. Moss says that everywhere.' },
    { speaker: ENG, text: "He said it about my TOOLBOX, Captain! There's a flag in it now!" },
  ],
  deejay: [
    { speaker: AI, text: 'DJ Halflight is on our wing AND on the air! This one is for Mabel!' },
    { speaker: ENG, text: "She's BLUSHING! Look at that dial! That's what a blush looks like!" },
  ],
  kevin: [
    { speaker: V, text: 'KEVIN! I CAN SEE YOU! YOU ARE ON THE WRONG SIDE OF MY OWN WAR!' },
    { speaker: COM, text: "Kevin says hi! He says he's never been happier! He's waving!" },
  ],
};

/** The crew on what got us last time. There is a hint in every one of them. */
export const LOST_TO: Partial<Record<Culprit, readonly Line[]>> = {
  drifter: [
    { speaker: SCI, text: 'Cause of last defeat: one triangle. It was very committed.' },
    { speaker: AI, text: 'Honestly, we should have seen its point coming. 9/10.' },
  ],
  swarmling: [
    { speaker: COM, text: 'The darts that got us have started a newsletter! It is SO smug!' },
    { speaker: SCI, text: 'I have subscribed. They travel in packs. Keep the way out clear.' },
  ],
  dasher: [
    { speaker: ENG, text: "I've patched the Lancer-shaped hole, Captain! It was a very NEAT hole!" },
    { speaker: SCI, text: 'It stops before it charges. Regulation 3: move the ship. Sideways.' },
  ],
  splitter: [
    { speaker: AI, text: 'Last time we broke up with a Cell. Then it broke up too. 8/10.' },
    { speaker: SCI, text: 'Break it, then leave. The halves are in more of a hurry.' },
  ],
  shooter: [
    { speaker: COM, text: 'The Gunship says we flew into IT! It wants our insurance details!' },
    { speaker: SCI, text: 'It keeps its distance. I suggest we let it.' },
  ],
  brute: [
    { speaker: ENG, text: "That Hauler PARKED on us, Captain! There's a tyre mark on Mabel!" },
    { speaker: SCI, text: 'It has no tyres. I have chosen not to think about it.' },
  ],
  bolt: [
    { speaker: SCI, text: 'It was a slow bolt. It had all day. So, it turns out, did we.' },
    { speaker: COM, text: "I've hailed the next one! It says sorry in advance! Dash anyway!" },
  ],
  popper: [
    { speaker: AI, text: 'The Fuse Pod sends its regards. And most of its casing. 7/10.' },
    { speaker: ENG, text: 'They take their mates with them, Captain! Leave it next to a FRIEND!' },
  ],
  volatile: [
    { speaker: SCI, text: 'It was destroyed. Then it was a circle. We were in the circle.' },
    { speaker: ENG, text: 'Lovely bang, that! Admire the next one from over THERE, Captain!' },
  ],
  meteor: [
    { speaker: COM, text: "They've named the rock that hit us after you, Captain! It's an honour!" },
    { speaker: SCI, text: 'It landed on time, in its own marked circle. I respect it.' },
  ],
  needler: [
    { speaker: SCI, text: 'It draws a line first. The line is where not to be. We were there.' },
    { speaker: AI, text: 'On the bright side, we got the point. All of it. 9/10.' },
  ],
  tether: [
    { speaker: AI, text: 'Last time we came between two very close friends. Zap. 6/10.' },
    { speaker: ENG, text: 'DASH through the wire, Captain! Mabel loves it! It tickles her!' },
  ],
  parasol: [
    { speaker: AI, text: 'We were beaten by an umbrella. We shall tell nobody. 5/10.' },
    { speaker: ENG, text: "Guns won't dent it! RAM the brolly, Captain! With FEELING!" },
  ],
};

/** After a capital ship got us. */
export const LOST_TO_CAPTAIN: readonly (readonly Line[])[] = [
  [
    { speaker: ENG, text: 'New plating where the big one hit us, Captain! Same place, but ANGRIER!' },
    { speaker: SCI, text: 'Captains repeat themselves. I took notes last time. So did you.' },
  ],
  [
    { speaker: COM, text: "The big one put our picture up! Under 'employee achievements'!" },
    { speaker: AI, text: "Then let's go and ruin a perfectly good frame. 8/10." },
  ],
];

export interface Serial {
  id: 'mug' | 'list' | 'party';
  title: string;
  parts: readonly (readonly Line[])[];
}

/** Three running stories, one part per launch. */
export const SERIALS: readonly Serial[] = [
  {
    id: 'mug',
    title: 'The Case of the Missing Mug',
    parts: [
      [
        { speaker: SCI, text: "Attention. My mug is missing. It is grey. It says 'MUG'. That is all." },
        { speaker: CAT, text: 'Mrrp. (Biscuit knows nothing. Biscuit was never here.)' },
      ],
      [
        { speaker: SCI, text: 'Day two without the mug. I had tea from a beaker. It was accurate.' },
        { speaker: AI, text: 'Stay strong, Lieutenant. We will get a handle on this. 8/10.' },
      ],
      [
        { speaker: COM, text: "I've put up posters, Lieutenant! 'Have you seen this mug'!" },
        { speaker: SCI, text: 'This is a drawing of Biscuit.' },
        { speaker: COM, text: 'Yes! The witness!' },
      ],
      [
        { speaker: ENG, text: "Don't look at ME! I only borrow mugs for bolts! ...That's a lot of mugs." },
        { speaker: SCI, text: "There are eleven mugs here. None say 'MUG'. One says 'GUM'." },
      ],
      [
        { speaker: V, text: 'I HEAR YOU HAVE LOST A CUP. HOW TRAGIC. HOW... WAIT. WHERE IS MINE?' },
        { speaker: SCI, text: 'There is a pattern. The pattern has whiskers.' },
      ],
      [
        { speaker: SCI, text: 'I followed the trail. There are forty-one mugs behind the console.' },
        { speaker: CAT, text: 'Mrrp. (It is a museum. Entry is one fish.)' },
      ],
      [
        { speaker: SCI, text: 'I have my mug back. I have put it on the edge of the console.' },
        { speaker: AI, text: 'On the EDGE, Lieutenant? But then Biscuit will—' },
        { speaker: SCI, text: 'Yes. A museum needs visitors.' },
      ],
    ],
  },
  {
    id: 'list',
    title: 'Getting on the List',
    parts: [
      [
        { speaker: COM, text: "Captain! I've written to the Warden! To get you on the LIST! Properly!" },
        { speaker: SCI, text: 'There is a form. The form has an appendix. The appendix has a form.' },
      ],
      [
        { speaker: COM, text: "The Warden wrote back! 'Dear applicant: no.' It's a START!" },
        { speaker: AI, text: 'A bit short, but I liked the ending. 7/10.' },
      ],
      [
        { speaker: COM, text: 'It wants two references! I put down Biscuit! And also Biscuit!' },
        { speaker: CAT, text: 'Mrrp. (Glowing. Biscuit knocked the ink over, for emphasis.)' },
      ],
      [
        { speaker: 'warden', text: 'First Gate, forms desk. You used blue ink. We accept black.' },
        { speaker: COM, text: "I'll do it again! All ninety pages! Nobody jog the ship!" },
      ],
      [
        { speaker: COM, text: "The list is FULL! There's a waiting list! And a list for THAT!" },
        { speaker: SCI, text: 'We are ninth on the list for the list. I am told this is good.' },
      ],
      [
        { speaker: 'warden', text: "Question forty. 'Reason for visit.' You have put 'lasers'. Explain." },
        { speaker: COM, text: 'I thought it was best to be honest!' },
        { speaker: 'warden', text: '...Refreshing.' },
      ],
      [
        { speaker: COM, text: "CAPTAIN! It CAME! You're on the list! Page nine! In INK!" },
        { speaker: SCI, text: "It says 'Captian'. I would not mention it at the gate." },
      ],
    ],
  },
  {
    id: 'party',
    title: "Mabel's Big Day",
    parts: [
      [
        { speaker: ENG, text: "Everyone, WHISPER! It's Mabel's birthday soon! It's a SURPRISE!" },
        { speaker: AI, text: 'Chief, you are shouting it into her intake.' },
      ],
      [
        { speaker: ENG, text: "She suspects something! She's been humming all day! She KNOWS!" },
        { speaker: SCI, text: 'She is an engine. Humming is most of it.' },
      ],
      [
        { speaker: COM, text: "I've invited everyone! The fleet! The moon! Some triangles!" },
        { speaker: SCI, text: 'You invited the enemy.' },
        { speaker: COM, text: 'It felt rude NOT to!' },
      ],
      [
        { speaker: AI, text: 'What do you give an engine that has everything? I am exhausted. 6/10.' },
        { speaker: ENG, text: 'A new LIMIT, W.I.N.K.! You give her a NEW LIMIT!' },
      ],
      [
        { speaker: V, text: 'I RECEIVED AN INVITATION. I SHALL NOT ATTEND. WHAT IS THE DRESS CODE.' },
        { speaker: COM, text: 'Festive!' },
        { speaker: V, text: 'NOTED. FOR NO REASON.' },
      ],
      [
        { speaker: ENG, text: "Nine hundred candles, Captain! It's fine! It's only a SMALL fire!" },
        { speaker: SCI, text: 'Shields at 20%. Cake at 140 degrees.' },
      ],
      [
        { speaker: ENG, text: 'HAPPY BIRTHDAY, MABEL! ...She purred. Did you hear? She PURRED!' },
        { speaker: AI, text: 'I have no joke. That was just nice. 10/10.' },
        { speaker: V, text: 'THERE IS A GIFT AT YOUR AIRLOCK. IT IS ANONYMOUS. IT IS FROM ME.' },
      ],
    ],
  },
];

/** Said with your bell on their hull. */
export const HAS_BELL: Partial<Record<BossId, readonly Line[]>> = {
  warden: [
    { speaker: 'warden', text: 'You left a bell here. It is on reception. Visitors ding it.' },
    { speaker: COM, text: "That's OUR bell! We want it back! Do we ding it for service?" },
    { speaker: 'warden', text: '...Yes.' },
  ],
  hydra: [
    { speaker: 'hydra', text: 'We have your bell— —I ring it— —it is MY turn, Glom!' },
    { speaker: ENG, text: "That's OUR bell! Mabel can't sleep without it! None of us can!" },
  ],
  voidheart: [
    { speaker: 'voidheart', text: 'Your bell is over the crib, little ship. It settles the babies beautifully.' },
    { speaker: V, text: 'MOTHER! ...IT IS RATHER SOOTHING.' },
  ],
  loom: [
    { speaker: 'loom', text: 'The bell? It is a brooch now, darling. It was wasted on a ship.' },
    { speaker: SCI, text: 'It is regulation brass. It is not a brooch. I have the form here.' },
  ],
  magpie: [
    { speaker: 'magpie', text: "Lot one! A ship's bell! One careful owner! One LESS careful owner!" },
    { speaker: COM, text: 'I bid forty! ...Forty-one! ...Am I bidding against myself?' },
  ],
  metronome: [
    { speaker: 'metronome', text: 'Your bell is an A flat. I have waited all my life for an A flat.' },
    { speaker: AI, text: 'It was an A before we fell on it. 7/10.' },
  ],
};

/** Capital ships who have met you before: after they won, and after you did. */
export const REMATCH: Record<BossId, { lost: readonly (readonly Line[])[]; won: readonly (readonly Line[])[] }> = {
  warden: {
    lost: [
      [
        { speaker: 'warden', text: 'You again. Still not on the list. The dent you left is on it.' },
        { speaker: COM, text: "We'd like to speak to the manager!" },
        { speaker: 'warden', text: '...I am the manager.' },
      ],
      [
        { speaker: 'warden', text: 'Welcome back. We have framed your hull. It is in the lobby.' },
        { speaker: ENG, text: 'Give that BACK! That was a GOOD hull! That was her favourite!' },
      ],
    ],
    won: [
      [
        { speaker: 'warden', text: 'You. Last time you left through the gate. THROUGH it.' },
        { speaker: AI, text: "We did say 'excuse me'. With lasers. 8/10." },
      ],
      [
        { speaker: 'warden', text: 'New gate. New hinges. Please. The paint is still wet.' },
        { speaker: V, text: 'WARDEN, DO NOT PLEAD WITH THEM! READ THE CARD!' },
        { speaker: 'warden', text: "The card says 'tremble'. Tremble, please." },
      ],
    ],
  },
  hydra: {
    lost: [
      [
        { speaker: 'hydra', text: 'It is the small one— —the crunchy one— —I still have some in my teeth.' },
        { speaker: SCI, text: 'It points before it charges. I have written that on the window.' },
      ],
      [
        { speaker: 'hydra', text: 'We won last time— —I won— —you were ASLEEP, Glom.' },
        { speaker: AI, text: 'Three heads, and not one good winner. 8/10.' },
      ],
    ],
    won: [
      [
        { speaker: 'hydra', text: 'You hurt Glam!— —I am fine— —she is NOT fine, she is being brave.' },
        { speaker: ENG, text: "One head each, Captain! One for you, one for me, one for Mabel!" },
      ],
      [
        { speaker: 'hydra', text: 'We practised flying straight— —for a week— —it made it worse.' },
        { speaker: SCI, text: 'Confirmed. It has arrived in a spiral.' },
      ],
    ],
  },
  voidheart: {
    lost: [
      [
        { speaker: 'voidheart', text: 'Back already, sweetie? You never finished your time-out.' },
        { speaker: COM, text: "She kept a picture of us! It's on her fridge! We're on the FRIDGE!" },
      ],
      [
        { speaker: 'voidheart', text: 'I told my babies all about you. They each want a go.' },
        { speaker: V, text: 'MOTHER, SAY SOMETHING FRIGHTENING!' },
        { speaker: 'voidheart', text: 'That WAS frightening, Sweet Prism.' },
      ],
    ],
    won: [
      [
        { speaker: 'voidheart', text: 'You broke my heart last time, little ship. I have knitted it back.' },
        { speaker: V, text: 'SHE HAS! IT TOOK ALL WEEK! SHE MADE ME HOLD THE WOOL!' },
      ],
      [
        { speaker: 'voidheart', text: 'There you are. You look thin. Are they feeding you on that ship?' },
        { speaker: ENG, text: "...She's not wrong, Captain. We mostly have toast." },
      ],
    ],
  },
  loom: {
    lost: [
      [
        { speaker: 'loom', text: 'You again, darling! I kept your measurements. And your left wing.' },
        { speaker: COM, text: "She's wearing it as a BROOCH, Captain!" },
      ],
      [
        { speaker: 'loom', text: "Last season's hull? Near MY wheel? I shall have to take you in again." },
        { speaker: SCI, text: 'Walk with the turn. Never against it. I have it on a cushion.' },
      ],
    ],
    won: [
      [
        { speaker: 'loom', text: 'You unpicked me, darling. In PUBLIC. I have since added pins.' },
        { speaker: AI, text: 'She is on pins and needles. She IS pins and needles. 9/10.' },
      ],
      [
        { speaker: 'loom', text: 'I have redone the hem, the lining and my opinion of you.' },
        { speaker: ENG, text: 'Is it a BETTER opinion?' },
        { speaker: 'loom', text: 'It is a longer one.' },
      ],
    ],
  },
  magpie: {
    lost: [
      [
        { speaker: 'magpie', text: "Returning customer! Today's lot: your old ship! Some assembly required!" },
        { speaker: ENG, text: "That's MY spanner on the tray! Captain! Get my SPANNER!" },
      ],
      [
        { speaker: 'magpie', text: 'Sold you once! Sold you twice! Do I hear a third? I do! It was me!' },
        { speaker: SCI, text: 'It takes loose shards. Take them first. It is only shopping.' },
      ],
    ],
    won: [
      [
        { speaker: 'magpie', text: 'No returns! No refunds! You are a RETURN! Security! ...I am security!' },
        { speaker: AI, text: 'We are taking our business elsewhere. Through you. 8/10.' },
      ],
      [
        { speaker: 'magpie', text: 'Under new management! Same bird! New hat! The hat is for sale!' },
        { speaker: COM, text: 'How much is the hat?!' },
        { speaker: 'magpie', text: 'Everything you have!' },
      ],
    ],
  },
  metronome: {
    lost: [
      [
        { speaker: 'metronome', text: 'You return. Last time you fell on the three. We fall on the FOUR.' },
        { speaker: SCI, text: 'Stand in the lit lane. On the fourth beat, stand nowhere.' },
      ],
      [
        { speaker: 'metronome', text: 'Again. From the top. And this time, with FEELING.' },
        { speaker: ENG, text: "I'll give you feeling! Mabel! On the ONE!" },
      ],
    ],
    won: [
      [
        { speaker: 'metronome', text: 'You finished before the orchestra. Do you know how RUDE that is?' },
        { speaker: AI, text: 'We took it at our own pace. The pace was "ow". 8/10.' },
      ],
      [
        { speaker: 'metronome', text: 'I have practised. Eight hours a day. Against a metronome. Against ME.' },
        { speaker: V, text: 'MAESTRO, THAT IS THE SADDEST THING I HAVE EVER HEARD. CONTINUE.' },
      ],
    ],
  },
  facetius: {
    lost: [
      [
        { speaker: 'facetius', text: 'YOU CAME BACK FOR THE SECOND READING! I HAVE ADDED FOOTNOTES!' },
        { speaker: AI, text: 'Footnotes! He is going to read us the small print! 9/10.' },
      ],
      [
        { speaker: 'facetius', text: 'LAST TIME YOU LEFT DURING VERSE TWELVE. IN PIECES. SIT. IT GETS BETTER.' },
        { speaker: SCI, text: 'It does not. Lines that rhyme still break in the same place.' },
      ],
    ],
    won: [
      [
        { speaker: 'facetius', text: 'AH! MY EDITOR! I KEPT THE STICKY NOTE! I CHANGED NOTHING ELSE!' },
        { speaker: SCI, text: 'Then I shall bring the red pen.' },
      ],
      [
        { speaker: 'facetius', text: 'THIS IS THE SEQUEL! IT IS LONGER! IT IS ABOUT THE FIRST ONE!' },
        { speaker: COM, text: "He's dedicated it to you, Captain! There's a little drawing!" },
      ],
    ],
  },
};

/** The First Gate, once the paperwork has come through. */
export const ON_THE_LIST: readonly Line[] = [
  { speaker: 'warden', text: "Name? ...'Captian'. Hm. Yes. You are on the list." },
  { speaker: COM, text: "We're ON the LIST! Captain! We don't have to fight!" },
  { speaker: 'warden', text: 'It is the list for the cloakroom. The gate is a different list.' },
];

/** Sectors you have seen before get one line, not the grand tour. Index = sector. */
export const RETURN_TO: readonly (readonly Line[])[] = [
  [],
  [
    { speaker: SCI, text: 'The gas giant again. Still judging us. Slightly less, I think.' },
    { speaker: V, text: 'THE NEBULA IS JUST AS YOU LEFT IT. IN A STATE. WIPE YOUR FEET.' },
    { speaker: AI, text: 'The Garnet Nebula! What a gem of a place. I was saving that. 8/10.' },
  ],
  [
    { speaker: SCI, text: 'The black hole. Regulation 9 remains in force.' },
    { speaker: COM, text: 'The black hole sent back our last hail! It is a LOT longer now!' },
    { speaker: ENG, text: "Mabel always pulls to the left here! It's only the black hole! It's FINE!" },
  ],
  [
    { speaker: V, text: 'AGAIN? THE THRONE ROOM IS NOT A CORRIDOR!' },
    { speaker: SCI, text: 'One throne, gold. One overlord, pacing. He has bought a cushion.' },
    { speaker: COM, text: "He's put a doormat out! It says 'GO AWAY'! In really nice cursive!" },
  ],
];

/** Which captain comes aboard with which ship; the first ship's captain was always here. */
export const BOARDING: Partial<Record<ShipId, MomentId>> = {
  vanguard: 'ship_vanguard',
  tempest: 'ship_tempest',
  bastion: 'ship_bastion',
  phantom: 'ship_phantom',
  carton: 'ship_carton',
  tug: 'ship_tug',
};
