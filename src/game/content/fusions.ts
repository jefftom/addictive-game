import type { FusionId, WeaponId } from '../types';

export interface FusionDef {
  id: FusionId;
  name: string;
  needs: readonly [WeaponId, WeaponId];
  text: string;
}

const f = (id: FusionId, a: WeaponId, b: WeaponId, name: string, text: string): FusionDef => ({ id, name, needs: [a, b], text });

/**
 * Two finished weapons (top level, both refits) can be wired together. Both keep firing with everything they had, they
 * share one mount from then on, and the pair does something neither can do alone. A weapon goes into one fusion only.
 * There is one for nearly every weapon a new rank brings.
 */
export const FUSIONS: Record<FusionId, FusionDef> = {
  carousel: f('carousel', 'orbit', 'disc', 'Merry-Go-Round', 'Every 3 s the whole ring of blades flies out, and comes home'),
  thunderhead: f('thunderhead', 'nova', 'arc', 'Thunderhead', 'Every wave ends in lightning, all the way round its edge'),
  shoal: f('shoal', 'pulse', 'seeker', 'The Shoal', 'Your bolts swim after enemies and turn round for another bite'),
  delivery: f('delivery', 'seeker', 'mines', 'Special Delivery', 'Every third volley brings one big missile with a black hole inside'),
  lighthouse: f('lighthouse', 'pulse', 'lance', 'Lighthouse', 'One beam never goes out. It swings to wherever you fly'),
  powergrid: f('powergrid', 'arc', 'buoys', 'Power Grid', 'Every buoy catches your lightning and passes it on'),
  ringoffire: f('ringoffire', 'orbit', 'wake', 'Ring of Fire', 'Fly a loop through your own trail and everything inside it burns'),
  finale: f('finale', 'nova', 'starfall', 'Grand Finale', 'Stars come down all along the edge of every wave'),
};

export const FUSION_IDS = Object.keys(FUSIONS) as FusionId[];
export const FUSION_COLOR = '#ffd9a0';

/** What the fusions do, in numbers the text above has to match. */
export const FUSION = {
  carousel: { every: 3, damage: 3.5, speed: 760, out: 0.5 },
  thunderhead: { bolts: 8, reach: 260, jumps: 4, damage: 1.6 },
  shoal: { turn: 8, life: 1.8, pierce: 2, reach: 360, again: 0.35 },
  delivery: { every: 3, r: 13, speed: 0.72, hole: 190, damage: 3, pull: 1.3 },
  lighthouse: { every: 0.2, damage: 0.7, turn: 4.2, length: 1.1, width: 1.3 },
  powergrid: { reach: 420, jumps: 5, damage: 1.3 },
  ringoffire: { gap: 0.8, minArea: 12000, damage: 26, slack: 1.1 },
  finale: { stars: 12, damage: 1.2, fall: 0.3 },
} as const;
