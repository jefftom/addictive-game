import type { MateId } from '../game/types';
import type { Line } from './script';

export interface MateStory {
  /** The crew, when the pod breaks open for the first time, and every time after that. */
  hail: Line;
  again: Line;
  /** Their file: one entry per star. */
  file: readonly [string, string, string];
}

export const MATE_STORY: Record<MateId, MateStory> = {
  crumb: {
    hail: { speaker: 'static', text: "Captain, there's a KITTEN in there! In a fishbowl! It's waving!" },
    again: { speaker: 'static', text: 'It was Crumb! Again! How do you keep getting INTO these?' },
    file: [
      'Found in a pod the size of a teapot. Answers to Crumb, and to nothing else.',
      'Has the same ears as Biscuit. Biscuit has asked the crew to stop bringing this up.',
      'Sleeps on Biscuit. Biscuit has filed no complaint, which Lt. Gauge calls a confession.',
    ],
  },
  pip: {
    hail: { speaker: 'gauge', text: 'Cadet Pip. Eleventh in a class of ten. Do not ask.' },
    again: { speaker: 'gauge', text: 'Cadet Pip, lost again. Impressive. The storm has one exit.' },
    file: [
      'Graduated last week. Got lost on the way to the ceremony, then on the way back.',
      'Counts every shot out loud. The count has never once matched the number of shots.',
      'Was offered a ship of their own. Asked whether it came with you in it.',
    ],
  },
  dot: {
    hail: { speaker: 'gasket', text: "That's DOT! She taught me to weld! She's been retired nine years!" },
    again: { speaker: 'gasket', text: "Dot! You're meant to be on a beach! There's a brochure!" },
    file: [
      'Served forty years, retired, and lasted one afternoon of it.',
      'Hums while she works. It is always the same tune, and Mabel hums it back.',
      'Keeps a list of every dent she ever fixed for you. She calls it her photo album.',
    ],
  },
  marge: {
    hail: { speaker: 'wink', text: "Big Marge! She's towed three moons! One of them on purpose!" },
    again: { speaker: 'wink', text: 'Big Marge is back! Nobody rescued her. She allowed it.' },
    file: [
      'Her tug has no guns. She has never seen the point of them.',
      'Moved a dreadnought once, with a parking ticket and a very firm tone of voice.',
      'Has painted your name on the bow, just under her own and slightly smaller.',
    ],
  },
  nana: {
    hail: { speaker: 'static', text: "Nana Purl's aboard! She says you look cold, Captain!" },
    again: { speaker: 'static', text: "Nana Purl! She wasn't stuck! She was finishing a row!" },
    file: [
      'Knits force fields out of leftover starlight. Knit one, repel one.',
      'You own a scarf now. It is bulletproof and it itches.',
      'Has started on something large. The crew suspects a cosy for the whole ship.',
    ],
  },
  moss: {
    hail: { speaker: 'gauge', text: 'Prospector Moss. Missing since spring. He says he was not lost.' },
    again: { speaker: 'gauge', text: 'Moss again. He says the rock owed him money.' },
    file: [
      'Has staked a claim on every rock in the sector, including one that was a bus stop.',
      'Swears there is a planet of solid gold out there. Has the map. Will not show the map.',
      'Showed you the map. It is a drawing of your ship.',
    ],
  },
  deejay: {
    hail: { speaker: 'wink', text: "DJ Halflight! I'm a fan! I have the mug! Captain, be cool!" },
    again: { speaker: 'wink', text: 'DJ Halflight, live from inside a rock! What a set!' },
    file: [
      'Broadcasts from a stolen lighthouse. Nobody knows how you steal a lighthouse.',
      'Plays requests. The Lattice requests silence every night, and every night gets a drum solo.',
      'Dedicates the last song of every shift to you. It is about a very small ship.',
    ],
  },
  kevin: {
    hail: { speaker: 'facetius', text: 'KEVIN?! YOU HAD ONE JOB, KEVIN! YOU WERE A TRIANGLE!' },
    again: { speaker: 'facetius', text: 'KEVIN! I FROZE YOU IN THERE MYSELF! WITH MY OWN FACETS!' },
    file: [
      'Left the Lattice over creative differences. They wanted a triangle. He wanted to be Kevin.',
      'Writes home every week. The swarm writes back in formation.',
      'Four hundred more swarmlings have asked how one becomes a Kevin. He is preparing a talk.',
    ],
  },
};
