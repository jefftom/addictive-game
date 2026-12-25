import { pow } from '../core/dmath';
import { MAX_PASSIVE_LEVEL, MAX_PASSIVES, MAX_RELICS, PASSIVES, PASSIVE_IDS, RARITY_WEIGHT, RELICS, RELIC_IDS, TUNES, TUNE_IDS } from './content/passives';
import { REFITS, REFIT_IDS } from './content/refits';
import { cardStepOf } from './content/rules';
import { FUSIONS, FUSION_COLOR } from './content/fusions';
import { MAX_WEAPON_LEVEL, WEAPONS } from './content/weapons';
import { availableFusions, fuse, mountsUsed } from './fusions';
import { activeResonances, wouldResonate } from './content/resonances';
import type { FusionId, PassiveId, Rarity, RefitId, RelicId, ShipName, TuneId, WeaponId } from './types';
import { unveil } from './unveil';
import type { Build, World } from './world';

export type Offer =
  /** `from`: the level it is at now, on a card that is worth more than one. */
  | { kind: 'weapon'; id: WeaponId; level: number; isNew: boolean; from?: number }
  | { kind: 'evolve'; id: WeaponId }
  | { kind: 'fuse'; id: FusionId }
  | { kind: 'refit'; id: RefitId }
  | { kind: 'passive'; id: PassiveId; level: number; isNew: boolean; from?: number }
  | { kind: 'relic'; id: RelicId }
  | { kind: 'tune'; id: TuneId; size: TuneSize; times?: number }
  | { kind: 'heal' }
  | { kind: 'cores'; amount: number }
  | { kind: 'score'; amount: number };

/** Most tuning cards are single; a double or a quadruple is the late game's lucky draw. */
export type TuneSize = 1 | 2 | 4;
const TUNE_LUCK = { double: 0.22, quad: 0.06 } as const;

export function offerKey(o: Offer): string {
  switch (o.kind) {
    case 'weapon':
    case 'evolve':
    case 'fuse':
    case 'passive':
    case 'relic':
    case 'refit':
    case 'tune':
      return `${o.kind}:${o.id}`;
    default:
      return o.kind;
  }
}

export function offerRarity(o: Offer): Rarity {
  if (o.kind === 'relic') return RELICS[o.id].rarity;
  if (o.kind === 'evolve' || o.kind === 'fuse') return 'legendary';
  if (o.kind === 'refit') return 'rare';
  if (o.kind === 'tune') return o.size === 4 ? 'epic' : o.size === 2 ? 'rare' : 'common';
  return 'common';
}

/** Weapons whose evolution is currently available. */
export function availableEvolutions(world: World, pid = 0): WeaponId[] {
  const out: WeaponId[] = [];
  const build = world.players[pid]!.build;
  for (const w of build.weapons) {
    if (w.evolved || w.level < MAX_WEAPON_LEVEL) continue;
    const partner = WEAPONS[w.id].evolvesWith;
    if ((build.passives[partner] ?? 0) > 0) out.push(w.id);
  }
  return out;
}

/** Per-card weight of the whole relic shelf, so a longer list means more variety and not more relics. */
const RELIC_SHELF = 5;
/** Same idea for weapons the pilot does not own yet. */
const NEW_WEAPON_SHELF = 42;
/** Relics that would resonate with one already held turn up more often. */
const RESONANCE_PULL = 1.8;
const REFIT_WEIGHT = 7;

interface Candidate {
  offer: Offer;
  weight: number;
}

export function offerCandidates(world: World, cache: boolean, pid = 0): Candidate[] {
  const { cfg } = world;
  const step = cardStep(world);
  const { build, stats, jettisoned } = world.players[pid]!;
  const out: Candidate[] = [];
  const ownedWeapons = new Set(build.weapons.map((w) => w.id));

  for (const w of build.weapons) {
    if (!w.evolved && w.level < MAX_WEAPON_LEVEL) {
      out.push({ offer: { kind: 'weapon', id: w.id, isNew: false, ...raise(w.level, step, MAX_WEAPON_LEVEL) }, weight: 11 });
    }
    if (w.level >= MAX_WEAPON_LEVEL) {
      for (const id of REFIT_IDS) if (REFITS[id].weapon === w.id && !w.refits.includes(id)) out.push({ offer: { kind: 'refit', id }, weight: REFIT_WEIGHT });
    }
  }
  if (mountsUsed(build) < world.mounts) {
    const fresh = cfg.weaponPool.filter((id) => !ownedWeapons.has(id));
    const weight = Math.min(7, NEW_WEAPON_SHELF / fresh.length);
    for (const id of fresh) out.push({ offer: { kind: 'weapon', id, isNew: true, ...raise(0, step, MAX_WEAPON_LEVEL) }, weight });
  }

  const passiveCount = Object.keys(build.passives).length;
  for (const id of PASSIVE_IDS) {
    const lvl = build.passives[id] ?? 0;
    if (lvl > 0 && lvl < MAX_PASSIVE_LEVEL) {
      out.push({ offer: { kind: 'passive', id, isNew: false, ...raise(lvl, step, MAX_PASSIVE_LEVEL) }, weight: 9 });
    } else if (lvl === 0 && passiveCount < MAX_PASSIVES && (PASSIVES[id].helps?.some((w) => ownedWeapons.has(w)) ?? true)) {
      out.push({ offer: { kind: 'passive', id, isNew: true, ...raise(0, step, MAX_PASSIVE_LEVEL) }, weight: 5 });
    }
  }

  if (cfg.relicsEnabled && build.relics.length < MAX_RELICS) {
    const luck = stats.luck;
    for (const id of RELIC_IDS) {
      if (build.relics.includes(id)) continue;
      const rarity = RELICS[id].rarity;
      const tier = rarity === 'legendary' ? 2 : rarity === 'epic' ? 1.5 : 1;
      let weight = (RARITY_WEIGHT[rarity] * RELIC_SHELF * pow(luck, tier)) / RELIC_IDS.length;
      if (cache) weight *= 4;
      if (wouldResonate(build.relics, id).length > 0) weight *= RESONANCE_PULL;
      out.push({ offer: { kind: 'relic', id }, weight });
    }
  }
  return jettisoned.length > 0 ? out.filter((c) => !jettisoned.includes(offerKey(c.offer))) : out;
}

/** Only things the pilot does not own yet can go: an upgrade to something fitted is never a wasted card. */
export function canJettison(o: Offer): boolean {
  return o.kind === 'relic' || ((o.kind === 'weapon' || o.kind === 'passive') && o.isNew);
}

/**
 * Throws card `i` out of the run and deals a new one in its place. Returns the new hand,
 * or null if nothing changed (no charge left, or a card that cannot go).
 */
export function jettison(world: World, offers: readonly Offer[], i: number, cache = false, pid = 0): Offer[] | null {
  const p = world.players[pid]!;
  const gone = offers[i];
  if (!gone || p.jettisons <= 0 || !canJettison(gone)) return null;
  p.jettisons--;
  p.jettisoned.push(offerKey(gone));
  const kept = new Set(offers.filter((_, j) => j !== i).map(offerKey));
  // A full deal holds one card more than the hand keeps, so at least one of them is new.
  const fresh = generateOffers(world, offers.length, cache, pid).find((o) => !kept.has(offerKey(o)));
  return offers.map((o, j) => (j === i && fresh ? fresh : o));
}

/**
 * Builds a set of distinct offers. Fusions and evolutions (if available) are always
 * included first; caches guarantee one relic when relics are unlocked.
 */
export function generateOffers(world: World, count: number, cache = false, pid = 0): Offer[] {
  const rng = world.lootRng;
  const offers: Offer[] = [];
  const used = new Set<string>();

  const best: Offer[] = [
    ...availableFusions(world.players[pid]!.build).map((id): Offer => ({ kind: 'fuse', id })),
    ...availableEvolutions(world, pid).map((id): Offer => ({ kind: 'evolve', id })),
  ];
  for (const o of best) {
    if (offers.length >= count) break;
    offers.push(o);
    used.add(offerKey(o));
  }

  const candidates = offerCandidates(world, cache, pid);

  if (cache && offers.length < count) {
    const relics = candidates.filter((c) => c.offer.kind === 'relic');
    const idx = rng.weightedIndex(relics.map((c) => c.weight));
    if (idx >= 0) {
      const o = relics[idx]!.offer;
      offers.push(o);
      used.add(offerKey(o));
    }
  }

  const pool = candidates.filter((c) => !used.has(offerKey(c.offer)));
  while (offers.length < count && pool.length > 0) {
    const idx = rng.weightedIndex(pool.map((c) => c.weight));
    if (idx < 0) break;
    const [picked] = pool.splice(idx, 1);
    offers.push(picked!.offer);
    used.add(offerKey(picked!.offer));
  }

  // Keep power growth steady: make sure at least one weapon card is on offer when any exists.
  const isWeapon = (o: Offer) => o.kind === 'weapon' || o.kind === 'evolve' || o.kind === 'refit' || o.kind === 'fuse';
  if (!offers.some(isWeapon)) {
    const weaponPool = candidates.filter((c) => c.offer.kind === 'weapon');
    const idx = rng.weightedIndex(weaponPool.map((c) => c.weight));
    if (idx >= 0) {
      const replaceAt = offers.findIndex((o) => o.kind === 'passive' || o.kind === 'heal' || o.kind === 'cores' || o.kind === 'score');
      if (replaceAt >= 0) offers[replaceAt] = weaponPool[idx]!.offer;
      else if (offers.length < count) offers.push(weaponPool[idx]!.offer);
    }
  }

  // Fallbacks once the build is complete.
  const bonus: Offer[] = [
    // A downed pilot can't be healed, so the heal card is hidden for them.
    ...(world.players[pid]!.downed ? [] : [{ kind: 'heal' } as const]),
    { kind: 'cores', amount: 5 + Math.floor(world.time / 60) * 2 },
    { kind: 'score', amount: 500 + Math.floor(world.time) * 10 },
  ];
  // One tuning card always leads, then whatever the shuffle brings.
  const [lead, ...rest] = offers.length < count ? rng.shuffle(TUNE_IDS.map((id): Offer => ({ kind: 'tune', id, size: tuneSize(world, pid), ...(cardStep(world) > 1 ? { times: cardStep(world) } : {}) }))) : [];
  const fillers = lead ? [lead, ...rng.shuffle([...rest, ...bonus])] : [];
  for (const f of fillers) {
    if (offers.length >= count) break;
    offers.push(f);
  }
  return offers;
}

function tuneSize(world: World, pid: number): TuneSize {
  const luck = world.players[pid]!.stats.luck;
  const roll = world.lootRng.next();
  return roll < TUNE_LUCK.quad * luck ? 4 : roll < (TUNE_LUCK.quad + TUNE_LUCK.double) * luck ? 2 : 1;
}

const cardStep = (world: World): number => cardStepOf(world.cfg);

const tuneWorth = (o: Extract<Offer, { kind: 'tune' }>): number => o.size * (o.times ?? 1);

const raise = (from: number, step: number, max: number): { level: number; from?: number } => ({ level: Math.min(max, from + step), ...(step > 1 ? { from } : {}) });

/** The name a ship gets if `weapon` evolves now. Of two passives on the same level, the one that was picked first counts. */
export function christen(build: Pick<Build, 'passives'>, weapon: WeaponId): ShipName | null {
  const passive = strongestPassive(build);
  return passive && { weapon, passive };
}

export function strongestPassive(build: Pick<Build, 'passives'>): PassiveId | null {
  let best: PassiveId | null = null, most = 0;
  for (const [id, level] of Object.entries(build.passives) as [PassiveId, number][]) if (level > most) [best, most] = [id, level];
  return best;
}

export function applyOffer(world: World, offer: Offer, pid = 0): void {
  const p = world.players[pid]!;
  const { build } = p;
  const step = cardStep(world);
  switch (offer.kind) {
    case 'weapon': {
      const existing = build.weapons.find((w) => w.id === offer.id);
      if (existing) existing.level = Math.min(MAX_WEAPON_LEVEL, existing.level + step);
      else if (mountsUsed(build) < world.mounts) {
        world.addWeapon(offer.id, pid);
        build.weapons.at(-1)!.level = step;
      }
      break;
    }
    case 'evolve': {
      const w = build.weapons.find((x) => x.id === offer.id);
      if (w) {
        w.evolved = true;
        w.timer = 0;
        world.runStats.evolutions++;
        p.run.evolutions++;
        p.run.name ??= christen(build, offer.id);
        world.events.push({ t: 'evolve', id: offer.id, pid });
        unveil(world, pid);
      }
      break;
    }
    case 'fuse':
      if (!fuse(build, offer.id)) break;
      world.events.push({ t: 'fusion', id: offer.id, pid });
      unveil(world, pid);
      break;
    case 'refit': {
      const w = build.weapons.find((x) => x.id === REFITS[offer.id].weapon);
      if (w && !w.refits.includes(offer.id)) w.refits.push(offer.id);
      break;
    }
    case 'passive': {
      build.passives[offer.id] = Math.min(MAX_PASSIVE_LEVEL, (build.passives[offer.id] ?? 0) + step);
      break;
    }
    case 'relic': {
      if (!build.relics.includes(offer.id)) {
        const before = activeResonances(build.relics);
        build.relics.push(offer.id);
        for (const r of activeResonances(build.relics)) {
          if (!before.includes(r)) world.events.push({ t: 'resonance', id: r.id, pid });
        }
        if (offer.id === 'loaded') p.rerolls += 2;
      }
      if (offer.id === 'shield') {
        p.shieldReady = true;
        p.shieldT = 0;
      }
      break;
    }
    case 'tune':
      build.tunes[offer.id] = (build.tunes[offer.id] ?? 0) + tuneWorth(offer);
      break;
    case 'heal':
      world.heal(p.stats.maxHp * 0.4, pid);
      break;
    case 'cores':
      world.runStats.coresCollected += offer.amount;
      break;
    case 'score':
      world.addScore(offer.amount);
      break;
  }
  world.refreshStats(pid);
}

export function offerTitle(o: Offer): string {
  switch (o.kind) {
    case 'weapon':
      return WEAPONS[o.id].name;
    case 'evolve':
      return WEAPONS[o.id].evolvedName;
    case 'fuse':
      return FUSIONS[o.id].name;
    case 'passive':
      return PASSIVES[o.id].name;
    case 'relic':
      return RELICS[o.id].name;
    case 'refit':
      return REFITS[o.id].name;
    case 'tune':
      return tuneWorth(o) > 1 ? `${TUNES[o.id].name} ×${tuneWorth(o)}` : TUNES[o.id].name;
    case 'heal':
      return 'Field Repair';
    case 'cores':
      return 'Core Cache';
    case 'score':
      return 'Shard Hoard';
  }
}

export function offerText(o: Offer): string {
  switch (o.kind) {
    case 'weapon':
      return o.isNew ? WEAPONS[o.id].blurb : WEAPONS[o.id].levelText.slice((o.from ?? o.level - 1) - 1, o.level - 1).join('. ');
    case 'evolve':
      return WEAPONS[o.id].evolvedBlurb;
    case 'fuse':
      return `${FUSIONS[o.id].text}. Both weapons keep firing and share one mount, so there is room for a new one.`;
    case 'passive':
      return PASSIVES[o.id].text + (['', '', '. Twice', '. Three times'][o.level - (o.from ?? o.level)] ?? '');
    case 'relic':
      return RELICS[o.id].text;
    case 'refit':
      return `${REFITS[o.id].text}.`;
    case 'tune':
      return TUNES[o.id].text(tuneWorth(o));
    case 'heal':
      return 'Restore 40% of your max HP.';
    case 'cores':
      return `+${o.amount} cores, kept even if you die.`;
    case 'score':
      return `+${o.amount.toLocaleString('en-US')} score.`;
  }
}

export function offerIcon(o: Offer): string {
  switch (o.kind) {
    case 'weapon':
    case 'evolve':
      return WEAPONS[o.id].icon;
    case 'fuse':
      return FUSIONS[o.id].needs.map((id) => WEAPONS[id].icon).join('');
    case 'passive':
      return PASSIVES[o.id].icon;
    case 'relic':
      return RELICS[o.id].icon;
    case 'refit':
      return WEAPONS[REFITS[o.id].weapon].icon;
    case 'tune':
      return TUNES[o.id].icon;
    case 'heal':
      return '✚';
    case 'cores':
      return '◈';
    case 'score':
      return '★';
  }
}

export function offerColor(o: Offer): string {
  switch (o.kind) {
    case 'weapon':
    case 'evolve':
      return WEAPONS[o.id].color;
    case 'fuse':
      return FUSION_COLOR;
    case 'passive':
      return PASSIVES[o.id].color;
    case 'relic':
      return '#ffffff';
    case 'refit':
      return WEAPONS[REFITS[o.id].weapon].color;
    case 'tune':
      return TUNES[o.id].color;
    case 'heal':
      return '#6dff8a';
    case 'cores':
      return '#ffc93c';
    case 'score':
      return '#fff4a8';
  }
}
