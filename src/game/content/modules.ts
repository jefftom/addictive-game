import type { ModuleId, Stats } from '../types';
import type { RouteMods } from './routes';

export interface ModuleDef {
  id: ModuleId;
  name: string;
  icon: string;
  color: string;
  /** What it gives and what it takes. */
  pay: string;
  price: string;
  cost: number;
  /** Applied after the whole build, so a percentage is of everything fitted. */
  tune?: (s: Stats) => void;
  /** The same dials a route turns. */
  mods?: Partial<RouteMods>;
  /** Weapon mounts left on the hull. */
  mounts?: number;
  /** Upgrades and caches waiting at launch (caches: one per pilot). */
  levels?: number;
  caches?: number;
}

const list: readonly ModuleDef[] = [
  {
    id: 'grabby', name: 'Grabby Beam', icon: '∪', color: '#7dffb2', cost: 1200,
    pay: 'Shards come from twice as far', price: 'You fly 5% slower',
    tune: (s) => { s.magnet *= 2; s.speed *= 0.95; },
  },
  {
    id: 'tank', name: 'Spare Tank', icon: '»', color: '#7ff9ff', cost: 1200,
    pay: 'One more dash', price: 'Dashes refill 50% slower',
    tune: (s) => { s.dashCharges += 1; s.dashCooldown *= 1.5; },
  },
  {
    id: 'canopy', name: 'Glass Canopy', icon: '◇', color: '#bfe9ff', cost: 1800,
    pay: 'Weapons hit 40% harder', price: '35% less hull',
    tune: (s) => { s.damage *= 1.4; s.maxHp *= 0.65; },
  },
  {
    id: 'ram', name: 'Battering Ram', icon: '➤', color: '#ff8c42', cost: 1800,
    pay: 'Dashes hit three times as hard', price: 'Weapons hit 10% softer',
    tune: (s) => { s.dashDamage *= 3; s.damage *= 0.9; },
  },
  {
    id: 'drum', name: 'Drum Machine', icon: '♪', color: '#ff8fb8', cost: 2400,
    pay: 'Combos last 2 seconds longer', price: '20% less hull',
    tune: (s) => { s.comboWindow += 2; s.maxHp *= 0.8; },
  },
  {
    id: 'salvage', name: 'Salvage Licence', icon: '⚙', color: '#ffc93c', cost: 2400,
    pay: 'Cores count 50% more', price: 'Alien hulls 15% tougher',
    tune: (s) => { s.coreGain *= 1.5; }, mods: { hull: 1.15 },
  },
  {
    id: 'breakfast', name: 'Big Breakfast', icon: '☀', color: '#ffe08a', cost: 3200,
    pay: 'Launch with three upgrades', price: 'Shards worth 15% less',
    mods: { xp: 0.85 }, levels: 3,
  },
  {
    id: 'speaker', name: 'Loudspeaker', icon: '◉', color: '#ff6b81', cost: 3200,
    pay: 'Shards worth 15% more', price: 'Aliens fly 15% faster',
    mods: { xp: 1.15, pace: 1.15 },
  },
  {
    id: 'dice', name: 'Loaded Dice', icon: '⚄', color: '#ffffff', cost: 4400,
    pay: '10% extra critical chance', price: 'No rerolls, no jettisons',
    tune: (s) => { s.crit += 0.1; s.rerolls = 0; s.jettisons = 0; },
  },
  {
    id: 'amp', name: 'Stage Amp', icon: '⚡', color: '#c9b8ff', cost: 4400,
    pay: 'Ultimates charge 60% faster', price: 'Weapons fire 10% slower',
    tune: (s) => { s.ultGain *= 1.6; s.cooldown *= 1.1; },
  },
  {
    id: 'guns', name: 'Two Big Guns', icon: '⁑', color: '#ff4fd2', cost: 6000,
    pay: 'Weapons hit 40% harder', price: 'Room for only two of them',
    tune: (s) => { s.damage *= 1.4; }, mounts: 2,
  },
  {
    id: 'shelf', name: 'Lucky Shelf', icon: '✦', color: '#ffd23f', cost: 6000,
    pay: 'Launch with a cache to open', price: '15% less hull',
    tune: (s) => { s.maxHp *= 0.85; }, caches: 1,
  },
];

export const MODULES = Object.fromEntries(list.map((m) => [m.id, m])) as Record<ModuleId, ModuleDef>;
export const MODULE_IDS: readonly ModuleId[] = list.map((m) => m.id);
export const MODULE_BAYS = 2;
