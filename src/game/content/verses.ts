/**
 * The collected works of Overlord Facetius. Every line breaks in two, and the break is where a ship fits
 * through. `rhyme` is both the rhyme scheme and the flight plan: lines with the same letter break in the same place.
 */
export interface Verse {
  title: string;
  rhyme: string;
  lines: readonly (readonly [string, string])[];
}

export const VERSES: readonly Verse[] = [
  {
    title: 'ODE TO MY OWN CROWN', rhyme: 'ABAB',
    lines: [['BEHOLD', 'MY SHINY HEAD'], ['IT LIGHTS', 'THE ROOM'], ['A BRIGHTER STAR', 'WENT RED'], ['AND LEFT', 'IN GLOOM']],
  },
  {
    title: 'LINES ON BEING IGNORED', rhyme: 'AABB',
    lines: [['I CALLED YOU', 'TWICE TODAY'], ['YOU FLEW', 'THE OTHER WAY'], ['I LEFT', 'A MESSAGE TOO'], ['IT WAS', 'A VERSE OR TWO']],
  },
  {
    title: 'A SONNET, ABRIDGED', rhyme: 'ABBA',
    lines: [['MY MOTHER', 'SAYS I SHINE'], ['MY GUARDS', 'ALL CLAP ON CUE'], ['NOT ONE', 'OF THEM IS YOU'], ['BUT THAT', "IS FINE. IT'S FINE"]],
  },
  {
    title: 'TO A SMALL RUDE SHIP', rhyme: 'ABAB',
    lines: [['YOU DENTED', 'MY FACADE'], ['YOU SCRATCHED', 'MY KNEE'], ['I AM', 'A DEMIGOD'], ['SEND FLOWERS', 'TO ME']],
  },
];

/** Below half hull he gives up on dignity. */
export const LIMERICKS: readonly Verse[] = [
  {
    title: 'LIMERICK, FURIOUS', rhyme: 'AABBA',
    lines: [['A CAPTAIN', 'WHO WOULD NOT SIT STILL'], ['FLEW RINGS', 'ROUND MY PALACE UNTIL'], ['I STOOD UP', 'TO SHOUT'], ['AND THE LIGHTS', 'WENT OUT'], ['SO NOW', 'I WILL SEND YOU THE BILL']],
  },
  {
    title: 'LIMERICK, WORSE', rhyme: 'AABBA',
    lines: [['I KNOW', 'A GOOD RHYME FOR SHARD'], ['I HID IT', 'OUT BACK IN THE YARD'], ['IT WAS HERE', 'LAST WEEK'], ['DO NOT TAKE', 'A PEEK'], ['THIS POETRY', 'IS TERRIBLY HARD']],
  },
  {
    title: 'FINAL DRAFT', rhyme: 'ABABA',
    lines: [['THIS IS', 'MY FINAL DRAFT'], ['I WROTE IT', 'IN THE TUB'], ['MY MOTHER READ IT', 'AND LAUGHED'], ['MY CRITICS', 'FORMED A CLUB'], ['AND NOW', 'YOU RAM MY CRAFT']],
  },
];
