import type { PassiveId, WeaponId } from '../types';

export interface WeaponStats {
  damage: number;
  cooldown: number;
  count: number;
  pierce: number;
  speed: number;
  area: number;
  duration: number;
  /** Weapon-specific extra (chain range, orbit radius, beam width, etc.). */
  extra: number;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  evolvedName: string;
  color: string;
  icon: string;
  blurb: string;
  evolvedBlurb: string;
  evolvesWith: PassiveId;
  /** Player rank required for the weapon to appear in offers. */
  unlockRank: number;
  /** Index 0 = level 1. */
  levels: WeaponStats[];
  /** What each level-up adds (index 0 describes reaching level 2). */
  levelText: string[];
  evolved: WeaponStats;
}

export const MAX_WEAPON_LEVEL = 5;
export const MAX_WEAPONS = 4;

const s = (
  damage: number,
  cooldown: number,
  count: number,
  pierce: number,
  speed: number,
  area: number,
  duration: number,
  extra = 0,
): WeaponStats => ({ damage, cooldown, count, pierce, speed, area, duration, extra });

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  pulse: {
    id: 'pulse', name: 'Pulse Blaster', evolvedName: 'Photon Storm', color: '#7ff9ff', icon: '◆',
    blurb: 'Fires bolts at the nearest enemy.',
    evolvedBlurb: 'A torrent of piercing photon bolts.',
    evolvesWith: 'overclock', unlockRank: 0,
    levels: [
      s(12, 0.7, 1, 0, 540, 1, 1.1),
      s(12, 0.7, 2, 0, 540, 1, 1.1),
      s(17, 0.7, 2, 1, 560, 1, 1.1),
      s(17, 0.55, 2, 1, 580, 1, 1.1),
      s(22, 0.55, 3, 1, 600, 1, 1.1),
    ],
    levelText: ['+1 bolt', '+5 damage, bolts pierce 1 enemy', '−20% cooldown', '+1 bolt, +5 damage'],
    evolved: s(30, 0.16, 3, 4, 800, 1.4, 1.0),
  },
  orbit: {
    id: 'orbit', name: 'Orbit Blades', evolvedName: 'Halo Saw', color: '#a6ffef', icon: '✦',
    blurb: 'Blades circle your ship, slicing anything close.',
    evolvedBlurb: 'Two rings of saws that turn against each other.',
    evolvesWith: 'amp', unlockRank: 0,
    // speed = angular speed (rad/s), extra = orbit radius, area = blade size multiplier
    levels: [
      s(11, 0.45, 3, 0, 3.4, 1.2, 0, 88),
      s(11, 0.45, 4, 0, 3.4, 1.2, 0, 88),
      s(15, 0.45, 4, 0, 3.6, 1.3, 0, 102),
      s(15, 0.4, 5, 0, 4.0, 1.3, 0, 102),
      s(21, 0.4, 6, 0, 4.1, 1.4, 0, 114),
    ],
    levelText: ['+1 blade', '+4 damage, wider orbit', '+1 blade, spins faster', '+1 blade, +6 damage, wider orbit'],
    evolved: s(64, 0.22, 8, 0, 5.4, 2.3, 0, 180),
  },
  nova: {
    id: 'nova', name: 'Nova', evolvedName: 'Supernova', color: '#6fd2ff', icon: '◎',
    blurb: 'Periodically releases a shockwave that knocks enemies back.',
    evolvedBlurb: 'Twin shockwaves of enormous size.',
    evolvesWith: 'power', unlockRank: 0,
    // area = radius, duration = expansion time, extra = knockback
    levels: [
      s(22, 2.5, 1, 0, 0, 165, 0.35, 240),
      s(30, 2.5, 1, 0, 0, 165, 0.35, 240),
      s(30, 2.5, 1, 0, 0, 195, 0.38, 260),
      s(30, 2.0, 1, 0, 0, 195, 0.38, 260),
      s(42, 2.0, 1, 0, 0, 220, 0.4, 280),
    ],
    levelText: ['+8 damage', '+18% radius', '−20% cooldown', '+12 damage, +13% radius'],
    evolved: s(70, 1.8, 2, 0, 0, 280, 0.45, 360),
  },
  arc: {
    id: 'arc', name: 'Arc Lightning', evolvedName: 'Tempest Arc', color: '#c9b8ff', icon: 'ϟ',
    blurb: 'Lightning jumps between nearby enemies.',
    evolvedBlurb: 'Storms of lightning that chain through crowds.',
    evolvesWith: 'crit', unlockRank: 0,
    // pierce = number of chain jumps, extra = jump range
    levels: [
      s(16, 1.4, 1, 3, 0, 1, 0, 170),
      s(16, 1.4, 1, 4, 0, 1, 0, 170),
      s(24, 1.4, 1, 4, 0, 1, 0, 180),
      s(24, 1.1, 1, 5, 0, 1, 0, 190),
      s(32, 1.1, 2, 5, 0, 1, 0, 200),
    ],
    levelText: ['+1 jump', '+8 damage', '−20% cooldown, +1 jump', '+1 arc, +8 damage'],
    evolved: s(40, 0.6, 2, 8, 0, 1, 0, 230),
  },
  disc: {
    id: 'disc', name: 'Rebound Disc', evolvedName: 'Eternal Return', color: '#5fe0b0', icon: '⊚',
    blurb: 'A cutting disc that flies out, turns, and slices its way home.',
    evolvedBlurb: 'Great discs that grow with every hull they cut.',
    evolvesWith: 'dashcoil', unlockRank: 0,
    // area = disc radius, duration = outward flight time
    levels: [
      s(15, 1.7, 1, 0, 760, 13, 0.7),
      s(22, 1.7, 1, 0, 760, 13, 0.7),
      s(22, 1.7, 2, 0, 760, 14, 0.7),
      s(22, 1.35, 2, 0, 820, 16, 0.72),
      s(32, 1.35, 3, 0, 820, 16, 0.75),
    ],
    levelText: ['+7 damage', '+1 disc', '−20% cooldown, bigger and faster', '+1 disc, +10 damage'],
    evolved: s(46, 1.0, 3, 0, 920, 21, 0.8),
  },
  seeker: {
    id: 'seeker', name: 'Seeker Swarm', evolvedName: 'Hive', color: '#ffb3f0', icon: '➤',
    blurb: 'Homing missiles that explode on impact.',
    evolvedBlurb: 'A hive of fast missiles with huge blasts.',
    evolvesWith: 'velocity', unlockRank: 2,
    // area = splash radius, duration = missile lifetime
    levels: [
      s(18, 1.8, 2, 0, 340, 50, 2.5),
      s(18, 1.8, 3, 0, 340, 50, 2.5),
      s(26, 1.8, 3, 0, 360, 65, 2.5),
      s(26, 1.4, 3, 0, 380, 65, 2.5),
      s(32, 1.4, 5, 0, 380, 70, 2.5),
    ],
    levelText: ['+1 missile', '+8 damage, bigger blasts', '−22% cooldown', '+2 missiles, +6 damage'],
    evolved: s(40, 0.9, 6, 0, 440, 90, 2.8),
  },
  mines: {
    id: 'mines', name: 'Gravity Mines', evolvedName: 'Singularity', color: '#b4ff6a', icon: '✷',
    blurb: 'Drops mines that detonate when enemies come close.',
    evolvedBlurb: 'Mines become black holes that drag enemies in.',
    evolvesWith: 'magnet', unlockRank: 4,
    // area = blast radius, duration = mine lifetime
    levels: [
      s(45, 1.6, 1, 0, 0, 90, 6),
      s(60, 1.6, 1, 0, 0, 90, 6),
      s(60, 1.6, 2, 0, 0, 110, 6),
      s(60, 1.2, 2, 0, 0, 110, 6),
      s(85, 1.2, 3, 0, 0, 120, 6),
    ],
    levelText: ['+15 damage', '+1 mine, bigger blasts', '−25% cooldown', '+1 mine, +25 damage'],
    evolved: s(140, 1.1, 3, 0, 0, 150, 6, 190),
  },
  lance: {
    id: 'lance', name: 'Prism Lance', evolvedName: 'Comet Lance', color: '#fff4a8', icon: '⟋',
    blurb: 'A beam through the nearest enemy and everything behind it.',
    evolvedBlurb: 'Four rotating beams of solid light.',
    evolvesWith: 'thrusters', unlockRank: 5,
    // area = beam length, extra = beam width
    levels: [
      s(30, 2.2, 1, 0, 0, 420, 0.25, 14),
      s(42, 2.2, 1, 0, 0, 420, 0.25, 14),
      s(42, 2.2, 1, 0, 0, 520, 0.28, 22),
      s(42, 1.7, 1, 0, 0, 520, 0.28, 22),
      s(58, 1.7, 2, 0, 0, 560, 0.3, 24),
    ],
    levelText: ['+12 damage', 'Longer, wider beam', '−23% cooldown', 'Fires front and back, +16 damage'],
    evolved: s(90, 1.2, 4, 0, 0, 650, 0.45, 30),
  },
  buoys: {
    id: 'buoys', name: 'Sentry Buoys', evolvedName: 'Picket Line', color: '#8fb8ff', icon: '⌂',
    blurb: 'Drops gun buoys that hold the ground you leave behind.',
    evolvedBlurb: 'Buoys joined by cutting beams. Nothing crosses.',
    evolvesWith: 'plating', unlockRank: 6,
    // count = buoys at once, area = gun range, duration = battery life, extra = seconds between shots
    levels: [
      s(12, 3.0, 2, 0, 640, 330, 9, 0.75),
      s(12, 3.0, 3, 0, 640, 330, 9, 0.75),
      s(18, 3.0, 3, 0, 660, 360, 10, 0.75),
      s(18, 2.6, 3, 0, 680, 360, 10, 0.56),
      s(24, 2.4, 4, 1, 700, 380, 11, 0.56),
    ],
    levelText: ['+1 buoy', '+6 damage, more range', '+33% fire rate', '+1 buoy, +6 damage, shots pierce 1 enemy'],
    evolved: s(32, 1.8, 5, 2, 760, 430, 14, 0.4),
  },
  wake: {
    id: 'wake', name: 'Plasma Wake', evolvedName: 'Phoenix Wake', color: '#7dffcf', icon: '≋',
    blurb: 'Your engines leave a burning trail. Keep moving.',
    evolvedBlurb: 'A wide river of fire that jumps from enemy to enemy, and repairs you.',
    evolvesWith: 'nanites', unlockRank: 8,
    // cooldown = seconds between patches, area = patch radius, duration = burn time, extra = seconds between burns
    levels: [
      s(9, 0.18, 1, 0, 0, 27, 2.0, 0.4),
      s(9, 0.18, 1, 0, 0, 27, 3.0, 0.4),
      s(14, 0.18, 1, 0, 0, 33, 3.0, 0.4),
      s(14, 0.18, 1, 0, 0, 33, 3.8, 0.32),
      s(21, 0.18, 1, 0, 0, 41, 4.0, 0.32),
    ],
    levelText: ['Burns 50% longer', '+5 damage, wider trail', 'Burns 25% faster and longer', '+7 damage, wider trail'],
    evolved: s(34, 0.18, 1, 0, 0, 56, 5.0, 0.3),
  },
  starfall: {
    id: 'starfall', name: 'Starfall', evolvedName: 'Wishing Stars', color: '#b9a8ff', icon: '✶',
    blurb: 'Stars drop on enemies all around you.',
    evolvedBlurb: 'A sky full of stars. Now and then one pays out a core.',
    evolvesWith: 'fortune', unlockRank: 9,
    // area = blast radius, duration = time to land, extra = reach
    levels: [
      s(30, 1.6, 2, 0, 0, 54, 0.45, 460),
      s(42, 1.6, 2, 0, 0, 54, 0.45, 460),
      s(42, 1.6, 3, 0, 0, 60, 0.45, 480),
      s(42, 1.2, 3, 0, 0, 60, 0.42, 480),
      s(58, 1.2, 4, 0, 0, 66, 0.42, 500),
    ],
    levelText: ['+12 damage', '+1 star, bigger blasts', '−25% cooldown', '+1 star, +16 damage'],
    evolved: s(84, 0.75, 6, 0, 0, 80, 0.36, 540),
  },
};

export const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];

export function weaponStats(id: WeaponId, level: number, evolved: boolean): WeaponStats {
  const def = WEAPONS[id];
  if (evolved) return def.evolved;
  return def.levels[Math.max(0, Math.min(def.levels.length - 1, level - 1))]!;
}
