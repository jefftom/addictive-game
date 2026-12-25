/** What the captains have to say between two rounds of a party game: after winning one, after not, and with the cup. */
export const PARTY_TALK: Record<string, { won: string[]; lost: string[]; cup: string }> = {
  starling: {
    won: ['Behold... the pose. Hold it, crew... hold it...', 'I would like to thank... me.', 'They will sing of that round. I have... started a verse.'],
    lost: ['A hero... falls. Beautifully, I thought.', 'That was a dramatic pause. I was about... to win.', 'I let them have that one... for the story.'],
    cup: 'The cup... is mine. My speech is only forty minutes.',
  },
  ironwake: {
    won: ['I did not move. They did.', 'Patience. Then mass.', 'The round was long. I am longer.'],
    lost: ['I have been pushed. Noted.', 'Hm. I shall stand somewhere else.', 'It is good to feel the wind. Once.'],
    cup: 'A trophy. It will hold the door.',
  },
  hotwire: {
    won: ['Did I win? I was already on the next r—', 'Blink and you missed m—', 'Fastest. Obviously. Next game, go, g—'],
    lost: ['Too fast. Way too fast. Went straight p—', 'Rematch, rematch, rem—', 'Who put a wall th—'],
    cup: "Cup's mine! Already filled it, already drank it, already l—",
  },
  rampart: {
    won: ['Come here, my lambs! The winner hugs EVERYBODY!', 'A win for one is cocoa for all!', 'Did you see that? I barely squashed anyone!'],
    lost: ['Magnificent, my lamb! Right in the bulkhead!', 'I am SO proud of whoever did that to me!', 'Out again! More time for cocoa!'],
    cup: "This cup holds four litres of cocoa! Who's thirsty?",
  },
  nocturne: {
    won: ['nobody saw that. it was great, though.', 'i was behind you. the whole time.', 'victory. quietly.'],
    lost: ['how did you see me. nobody sees me.', 'i meant to leave. i leave all the time.', 'that was somebody else. i was never here.'],
    cup: 'there is no cup. there was a cup. please stop asking.',
  },
  wallop: {
    won: ['Oh dear, have I won? I am so sorry, everyone.', 'I do beg your pardon. You were all doing so well.', 'Goodness. I only wanted to get past.'],
    lost: ['No, no, entirely my fault for being there.', 'What a lovely shove. Thank you for having me.', 'Please do not get up. I shall see myself out.'],
    cup: 'A cup? For me? I could not possibly. Well, if you insist.',
  },
};
