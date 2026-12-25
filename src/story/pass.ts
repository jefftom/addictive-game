/** What the crew has to say when a device goes round the table. `{n}`: whoever has just flown, or won. */
export const PASS_TALK: Record<'first' | 'lead' | 'behind' | 'cup', { crew: string; text: string }[]> = {
  first: [
    { crew: 'static', text: 'And {n} sets the mark! Somebody write that down!' },
    { crew: 'gauge', text: '{n} has given us a number. I do like numbers.' },
    { crew: 'ironwake', text: '{n} went first. Somebody has to be the wall.' },
    { crew: 'gasket', text: '{n} brought it back in one piece. More or less one.' },
  ],
  lead: [
    { crew: 'static', text: "{n} takes the lead! I'm not crying, it's the antenna!" },
    { crew: 'wink', text: '{n} in front. Nine out of ten. I keep the tenth for myself.' },
    { crew: 'gauge', text: '{n} leads. I measured it twice, for pleasure.' },
    { crew: 'rampart', text: '{n}, my lamb! MAGNIFICENT! Hugs after the game!' },
    { crew: 'gasket', text: '{n} flies like it was paid for. It is not paid for.' },
    { crew: 'nocturne', text: 'nobody saw that coming, {n}. i did. i see everything.' },
  ],
  behind: [
    { crew: 'wallop', text: 'Beautifully flown, {n}. I am so sorry about the aliens.' },
    { crew: 'hotwire', text: '{n} was SO close, I nearly finished a sent—' },
    { crew: 'biscuit', text: 'Mrrp. (Biscuit would watch {n} fly all day.)' },
    { crew: 'wink', text: '{n} gets seven out of ten, plus one for the noises.' },
    { crew: 'starling', text: '{n}... had them exactly... where they wanted them.' },
    { crew: 'ironwake', text: '{n} did not reverse. Good.' },
  ],
  cup: [
    { crew: 'starling', text: 'The cup... goes to {n}. I had a speech ready... for me.' },
    { crew: 'rampart', text: '{n} takes the cup! Everybody else gets cocoa! And a hug!' },
    { crew: 'facetius', text: '{n} HAS WON! I SHALL FIND A RHYME FOR IT! PLEASE WAIT!' },
    { crew: 'wink', text: '{n} wins. Ten out of ten. There, now I have none left.' },
  ],
};

export const passLine = (text: string, name: string, crew: string): string => text.replace('{n}', crew === 'facetius' ? name.toUpperCase() : crew === 'nocturne' ? name.toLowerCase() : name);
