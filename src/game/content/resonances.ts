import type { RelicId, ResonanceId } from '../types';

export interface ResonanceDef {
  id: ResonanceId;
  name: string;
  needs: readonly [RelicId, RelicId];
  text: string;
}

/** Hold both relics and the pair does something neither does alone. */
export const RESONANCES: Record<ResonanceId, ResonanceDef> = {
  glasshouse: { id: 'glasshouse', name: 'Glass House', needs: ['glass', 'shield'], text: 'Prism Shield recharges in 10 s instead of 20' },
  bloodmoon: { id: 'bloodmoon', name: 'Blood Moon', needs: ['vamp', 'redalert'], text: 'Vampiric kills heal three times as often below half hull' },
  perpetual: { id: 'perpetual', name: 'Perpetual Motion', needs: ['fever', 'comboeng'], text: 'Getting hit no longer halves your combo' },
  chainreact: { id: 'chainreact', name: 'Chain Reaction', needs: ['shrapnel', 'exec'], text: 'Executed enemies explode too' },
  thunderroad: { id: 'thunderroad', name: 'Thunder Road', needs: ['static', 'twindash'], text: 'Dash lightning reaches 6 enemies and hits twice as hard' },
  ovation: { id: 'ovation', name: 'Standing Ovation', needs: ['showoff', 'crowd'], text: 'Perfect dashes add 10 combo instead of 3' },
  extendedcut: { id: 'extendedcut', name: 'Extended Cut', needs: ['encore', 'fuse'], text: 'Encore lasts 12 s' },
  borrowed: { id: 'borrowed', name: 'Borrowed Time', needs: ['chrono', 'encore'], text: 'Your ultimate wipes every enemy shot when it starts and when it ends' },
  highroller: { id: 'highroller', name: 'High Roller', needs: ['loaded', 'bounty'], text: 'Caches hit the jackpot twice as often' },
  museum: { id: 'museum', name: 'Museum Piece', needs: ['trophy', 'pristine'], text: 'Trophy Wall fills twice as fast, up to +60%' },
  doublevision: { id: 'doublevision', name: 'Double Vision', needs: ['split', 'echo'], text: 'Weapons fire twice 40% of the time' },
  toughlove: { id: 'toughlove', name: 'Tough Love', needs: ['grudge', 'medic'], text: 'Grudge blasts are half again as wide and repair 1 HP per enemy caught' },
  insurance: { id: 'insurance', name: 'Life Insurance', needs: ['secondwind', 'greed'], text: 'Second Wind restores your whole hull and pays out a cache' },
};

export const RESONANCE_IDS = Object.keys(RESONANCES) as ResonanceId[];

/** Pairs that `id` would complete for someone already holding `relics`. */
export function wouldResonate(relics: readonly RelicId[], id: RelicId): ResonanceDef[] {
  if (relics.includes(id)) return [];
  return RESONANCE_IDS.map((r) => RESONANCES[r]).filter(({ needs: [a, b] }) => (a === id && relics.includes(b)) || (b === id && relics.includes(a)));
}

export function activeResonances(relics: readonly RelicId[]): ResonanceDef[] {
  return RESONANCE_IDS.map((r) => RESONANCES[r]).filter(({ needs: [a, b] }) => relics.includes(a) && relics.includes(b));
}
