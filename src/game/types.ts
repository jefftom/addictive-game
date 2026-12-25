export type WeaponId = 'pulse' | 'orbit' | 'nova' | 'arc' | 'disc' | 'seeker' | 'mines' | 'lance' | 'buoys' | 'wake' | 'starfall';
export type PassiveId =
  | 'power'
  | 'overclock'
  | 'amp'
  | 'thrusters'
  | 'magnet'
  | 'plating'
  | 'nanites'
  | 'fortune'
  | 'velocity'
  | 'dashcoil'
  | 'crit';
export type RelicId =
  | 'glass'
  | 'secondwind'
  | 'vamp'
  | 'chrono'
  | 'comboeng'
  | 'shield'
  | 'exec'
  | 'fever'
  | 'twindash'
  | 'bounty'
  | 'trophy'
  | 'pristine'
  | 'static'
  | 'grudge'
  | 'medic'
  | 'fuse'
  | 'loaded'
  | 'redalert'
  | 'crowd'
  | 'shrapnel'
  | 'showoff'
  | 'encore'
  | 'greed'
  | 'echo'
  | 'split';
/** Small endless upgrades, offered once a build is full. */
export type TuneId = 'guns' | 'cycle' | 'hull';
/** Changes to a weapon at its top level, two each. */
export type RefitId =
  | 'rearguard' | 'bankshot'
  | 'outerring' | 'swatter'
  | 'undertow' | 'coldfront'
  | 'bigfinish' | 'crescendo'
  | 'roundtrip' | 'turningpoint'
  | 'partypopper' | 'biggame'
  | 'crawlers' | 'scorched'
  | 'secondtake' | 'wiper'
  | 'repairdock' | 'deadman'
  | 'afterburner' | 'stickyfloor'
  | 'bigone' | 'twinkle';
/** Two finished weapons wired together (content/fusions.ts). */
export type FusionId = 'carousel' | 'thunderhead' | 'shoal' | 'delivery' | 'lighthouse' | 'powergrid' | 'ringoffire' | 'finale';
/** Bonuses unlocked by holding two particular relics. */
export type ResonanceId =
  | 'glasshouse'
  | 'bloodmoon'
  | 'perpetual'
  | 'chainreact'
  | 'thunderroad'
  | 'ovation'
  | 'extendedcut'
  | 'borrowed'
  | 'highroller'
  | 'museum'
  | 'doublevision'
  | 'toughlove'
  | 'insurance';
export type ShipId = 'spark' | 'vanguard' | 'tempest' | 'bastion' | 'phantom' | 'carton' | 'tug';
export type UltId = 'finale' | 'ram' | 'thunder' | 'hug' | 'timeout' | 'reddot' | 'swing';
/** Twists an elite can carry. */
export type AffixId = 'warded' | 'volatile' | 'swift' | 'commander' | 'hoarder';
/** Short solo challenges (content/trials.ts). */
export type TrialId = 'rings' | 'contact' | 'ceasefire' | 'chain' | 'bowl' | 'derby' | 'repo' | 'rocks' | 'duel' | 'glass';
/** Ways on after a captain falls (content/routes.ts). */
/** Parts bolted on before launch: one gain, one catch. */
export type ModuleId = 'grabby' | 'tank' | 'canopy' | 'ram' | 'drum' | 'salvage' | 'breakfast' | 'speaker' | 'dice' | 'amp' | 'guns' | 'shelf';
export type LunchId = 'stew' | 'sandwich' | 'tin' | 'cake' | 'fish' | 'peppers' | 'cocoa' | 'battery' | 'espresso' | 'basket';
export type RouteId = 'rubble' | 'rush' | 'thinice' | 'tailwind' | 'mess' | 'yard' | 'quiet' | 'livewire';
/** Optional mid-run objectives. */
export type SignalId = 'beacon' | 'hunt' | 'meteors' | 'slipstream' | 'courier' | 'pod';
/** Wingmates (content/mates.ts). */
export type MateId = 'crumb' | 'pip' | 'dot' | 'marge' | 'nana' | 'moss' | 'deejay' | 'kevin';

/** A wingmate and the stars earned by flying together (1 to 3). */
export interface MateConfig {
  id: MateId;
  stars: number;
}
export type EnemyKind =
  | 'drifter'
  | 'swarmling'
  | 'dasher'
  | 'splitter'
  | 'splitling'
  | 'shooter'
  | 'brute'
  | 'courier'
  | 'popper'
  | 'needler'
  | 'parasol'
  | 'tether'
  | 'warden'
  | 'hydra'
  | 'voidheart'
  | 'loom'
  | 'magpie'
  | 'metronome'
  | 'facetius';
export type Shape = 'tri' | 'dart' | 'diamond' | 'circle' | 'hex' | 'square' | 'boss_hex' | 'boss_star' | 'boss_core';
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface Stats {
  maxHp: number;
  regen: number;
  armor: number;
  speed: number;
  damage: number;
  cooldown: number;
  area: number;
  projSpeed: number;
  duration: number;
  amount: number;
  magnet: number;
  luck: number;
  xpGain: number;
  crit: number;
  critMult: number;
  dashCooldown: number;
  dashCharges: number;
  dashDamage: number;
  comboWindow: number;
  revives: number;
  coreGain: number;
  rerolls: number;
  /** Upgrade cards that may be thrown out per run. */
  jettisons: number;
  /** Ultimate charge multiplier. */
  ultGain: number;
}

export interface WeaponInstance {
  id: WeaponId;
  level: number;
  evolved: boolean;
  refits: RefitId[];
  timer: number;
  /** Generic per-weapon scratch value (e.g. orbit angle). */
  phase: number;
}

/** A fused pair, with a clock and a counter for whatever it does. */
export interface Fusion {
  id: FusionId;
  timer: number;
  phase: number;
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  /** Knockback velocity, decays quickly. */
  kx: number;
  ky: number;
  r: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  xp: number;
  score: number;
  mass: number;
  elite: boolean;
  boss: boolean;
  flash: number;
  angle: number;
  spin: number;
  state: number;
  stateT: number;
  aimX: number;
  aimY: number;
  fireT: number;
  summonT: number;
  /** pid of the player this enemy is chasing (always 0 in solo; -1 in co-op until first targeted). */
  tgt: number;
  /** Last orbit-blade hit time, one entry per player (so two orbits never block each other). */
  orbitHitT: number[];
  /** Last Plasma Wake burn, one entry per player. */
  wakeHitT: number[];
  /** Slowed for this much longer (s). */
  chillT: number;
  /** Id of the last dash that hit this enemy, one entry per player (each dash hits once). */
  dashHitId: number[];
  spawnT: number;
  dead: boolean;
  /** Elite twists (empty for everyone else). */
  affixes: readonly AffixId[];
  /** Warded: shield left and at full strength. */
  ward: number;
  wardMax: number;
  /** Hoarder and Magpie: shard value swallowed so far. */
  hoard: number;
  /** Capital ships: hull lost lately (see BOSS_ARMOUR). */
  heat: number;
  /** Tether Twins: id of the other half (-1 for everyone else). */
  mate: number;
  /** Overlord Facetius: the poem he is reading, or read last. */
  poem: Poem | null;
  /** The parade this alien came with (parade.ts), 0 for everyone else. */
  parade: number;
}

/** What a parade looks like. */
export type ShapeId = 'arrow' | 'line' | 'smile' | 'heart' | 'ring';

/** A reading by Overlord Facetius (facetius.ts). Everything on screen follows from the clock `t`. */
export interface Poem {
  /** Index into VERSES, or LIMERICKS when `angry`. */
  verse: number;
  angry: boolean;
  /** Middle of the stage. */
  x: number;
  y: number;
  t: number;
  /** Lane A stands `lane` to the left of `x` and lane B as far to the right; negative swaps them. */
  lane: number;
  gap: number;
  /** Lines dashed through, and which. */
  heckles: number;
  heckled: number;
}

/** A telegraphed blast: hurts pilots and aliens alike when the fuse runs out. */
export interface Hazard {
  kind: 'volatile' | 'meteor' | 'popper' | 'egg' | 'beat' | 'inhale';
  x: number;
  y: number;
  r: number;
  /** Seconds left, and at the start. */
  fuse: number;
  fuseMax: number;
  /** Damage to pilots, and to aliens (before the owner's stats: fixed). */
  hurt: number;
  damage: number;
  owner: number;
}

/** An open jump gate. */
export interface RouteGate {
  id: RouteId;
  x: number;
  y: number;
}

/** A lunchbox somebody in the crew packed. */
export interface LunchBox {
  id: LunchId;
  x: number;
  y: number;
}

/** The running mid-run objective. */
export interface Signal {
  id: SignalId;
  /** Seconds since it began, and when it is lost. */
  t: number;
  limit: number;
  progress: number;
  goal: number;
  /** Where the arrow points: beacon, next gate, courier. */
  x: number;
  y: number;
  r: number;
  gates: { x: number; y: number }[];
  /** Kills on the board when it began (Kill Order). */
  base: number;
  tick: number;
  /** Beacon: someone has reached it. Courier: it was shot down. */
  lit: boolean;
  /** Times a pilot was struck by a meteor. */
  hits: number;
  targetId: number;
}

export interface Projectile {
  kind: 'bolt' | 'missile' | 'disc';
  weapon: WeaponId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  damage: number;
  pierce: number;
  life: number;
  speed: number;
  /** Missile: turn rate. Disc: seconds until it swings back. */
  turn: number;
  /** Missile: blast radius. Disc: length of the outward leg (s). */
  splash: number;
  targetId: number;
  hits: number[];
  evolved: boolean;
  dead: boolean;
  /** pid that fired it (damage stats, kill credit). */
  owner: number;
  /** Damage multiplier against capital ships (ultimate bolts). Absent = 1. */
  bossMult?: number;
  /** Disc: on the way home. */
  back?: boolean;
  /** Refits. Bolt: one more target after its last. */
  bounce?: boolean;
  /** Disc: thrown again when caught, and a blast where it turns round. */
  again?: boolean;
  bang?: boolean;
  /** Missile: bursts into sparks, and hits elites and captains harder. */
  sparks?: boolean;
  biggame?: boolean;
  /** Fusions. Bolt: swims after enemies; seconds until it may bite the same one again, and until its next look round. */
  bite?: number;
  look?: number;
  /** Missile: brings a black hole. */
  parcel?: boolean;
}

/** Sentry Buoy: a parked gun. */
export interface Sentry {
  x: number;
  y: number;
  life: number;
  max: number;
  fireT: number;
  angle: number;
  owner: number;
}

/** A burning stretch of Plasma Wake. */
export interface Patch {
  x: number;
  y: number;
  r: number;
  life: number;
  max: number;
  tickT: number;
  /** Seconds between burns on one enemy. */
  every: number;
  damage: number;
  evolved: boolean;
  owner: number;
  /** Refits: whoever burns in it is slowed, laid by a dash, left by a mine. */
  sticky?: boolean;
  hot?: boolean;
  pool?: boolean;
  /** Fusion: has been part of a closed loop. */
  spent?: boolean;
}

export type WeatherId = 'gas' | 'sinkhole' | 'thunder';

/** One piece of local weather (weather.ts). */
export interface Front {
  id: WeatherId;
  n: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Seconds since it came. */
  t: number;
  /** The cloud, the middle of a sinkhole, or the ring lightning will strike. */
  r: number;
  /** Gas: seconds since it was lit (-1: it was not). */
  lit: number;
  /** Who gets the credit, and how much of it. */
  pid: number;
  kills: number;
  struck: Set<number>;
  /** Sinkholes: the clock of their bite; per pilot, whether they are close, and seconds until the next slingshot. */
  tick: number;
  close: boolean[];
  slung: number[];
}

/** A lump of ice: drifting by, thrown by a dash, or on its way back from something it could not break. */
export interface Comet {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  state: 'drift' | 'fly' | 'back';
  /** Seconds in this state. */
  t: number;
  /** Dashes since it last drifted, and what it destroyed in that time. */
  hits: number;
  kills: number;
  /** Who threw it, and with which dash. */
  pid: number;
  dash: number;
  /** What it bounced off. */
  foe: Enemy | null;
  /** Enemy ids already hit on this throw. */
  struck: Set<number>;
}

/** A falling star: lands on its mark when the fuse runs out. Harmless to pilots. */
export interface Strike {
  x: number;
  y: number;
  r: number;
  t: number;
  fuse: number;
  damage: number;
  evolved: boolean;
  owner: number;
  /** Refit: may call the next star when it destroys something. */
  twinkle?: boolean;
}

/** A relic blast waiting its turn, so chains ripple outward instead of recursing. */
export interface Spark {
  x: number;
  y: number;
  r: number;
  t: number;
  damage: number;
  color: string;
  owner: number;
}

export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  damage: number;
  life: number;
  /** Dashed through, and slipped past without a dash: each pays once. */
  grazed: boolean;
  shaved: boolean;
  dead: boolean;
}

export type PickupKind = 'xp' | 'heart' | 'magnet' | 'bomb' | 'core' | 'cache';

export interface Pickup {
  kind: PickupKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  magnetized: boolean;
  age: number;
  dead: boolean;
  /** pid the pickup is flying to, or -1 for none. */
  owner: number;
}

export interface Ring {
  id: number;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  t: number;
  duration: number;
  damage: number;
  knock: number;
  follow: boolean;
  hit: Set<number>;
  color: string;
  hurtsPlayer: boolean;
  /** pid that created it; `follow` rings track this player. */
  owner: number;
  /** Refits: slows whoever it hits, and sends the shards it crosses to the pilot. */
  cold?: boolean;
  undertow?: boolean;
  /** Fusion: what it does when it has run its course. */
  ends?: 'thunderhead' | 'finale';
}

export interface Mine {
  x: number;
  y: number;
  armT: number;
  life: number;
  radius: number;
  damage: number;
  pull: boolean;
  pullT: number;
  triggered: boolean;
  dead: boolean;
  owner: number;
  /** Refits: chases the nearest enemy, and leaves burning ground. */
  crawls?: boolean;
  scorches?: boolean;
  /** Fusion: came by special delivery. */
  giant?: boolean;
}

export interface Beam {
  id: number;
  x: number;
  y: number;
  angle: number;
  length: number;
  width: number;
  t: number;
  duration: number;
  damage: number;
  evolved: boolean;
  /** Enemies this beam has already hit. */
  hit: Set<number>;
  /** pid that fired it; evolved beams follow this player. */
  owner: number;
  /** Refit: turns at this rate while it burns (rad/s). */
  sweep?: number;
  /** Fusion: a beam that stays lit, and the seconds until it may cut the same enemy again. */
  lamp?: number;
}

/** A wrecking ball on a chain. `hits`: aliens it has only just hit, and for how long they are left alone. */
export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Chain let out right now: the ultimate pays out far more, and it takes a moment to wind in. */
  len: number;
  /** Aliens it has flattened: it grows on them. */
  fed: number;
  /** A throw still in the air: seconds it counts for, and aliens flattened so far. */
  air: number;
  bag: number;
  hits: { id: number; t: number }[];
}

export interface Player {
  /** 0..3, index into world.players. */
  pid: number;
  ship: ShipId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hp: number;
  facingX: number;
  facingY: number;
  invuln: number;
  hurtT: number;
  dashT: number;
  dashDirX: number;
  dashDirY: number;
  dashCharges: number;
  dashRecharge: number;
  dashId: number;
  dashBuffer: number;
  perfectThisDash: boolean;
  shieldT: number;
  shieldReady: boolean;
  /** The ultimate this pilot flies with (their ship's own, or a borrowed one). */
  ult: UltId;
  /** Ultimate meter, 0..1 (1 = ready). */
  ultCharge: number;
  /** Seconds left on the running ultimate (0 = none). */
  ultT: number;
  /** Countdown to the ultimate's next pulse, and its scratch value (e.g. spiral angle). */
  ultTick: number;
  ultPhase: number;
  /** World time of the last one fired: a squadmate who follows quickly makes it a tag team. */
  ultAt: number;
  /** The Red Dot's place in the world while it dances. */
  /** The wrecking ball in tow, or null. */
  ball: Ball | null;
  dotX: number;
  dotY: number;
  /** Slipstream speed boost left (s). */
  slipT: number;
  /** Encore: seconds of faster fire left. */
  encoreT: number;
  /** Trophy Wall: kills counted since it was picked up. */
  trophies: number;
  /** False only after a team wipe (or solo death). Stays true while downed. */
  alive: boolean;
  revivesUsed: number;
  /** Ghost state (co-op only; never set in solo). */
  downed: boolean;
  /** Seconds of revive progress while downed. */
  reviveT: number;
  /** Times downed this run (raises the revive time). */
  downs: number;
}

/** Per-player numbers for the results screen and meta. */
/** What the crew calls a ship: after the first weapon that evolved aboard, and the passive that was strongest just then. */
export interface ShipName {
  weapon: WeaponId;
  passive: PassiveId;
}

export interface PlayerRunStats {
  kills: number;
  dashKills: number;
  perfects: number;
  damage: number;
  hitsTaken: number;
  damageTaken: number;
  gems: number;
  /** Enemy shots that only just missed. */
  shaves: number;
  /** Destroyed with a thrown comet. */
  cometKills: number;
  /** Destroyed by the local weather this pilot turned on them. */
  weatherKills: number;
  downs: number;
  revivesGiven: number;
  evolutions: number;
  maxWeapons: number;
  ults: number;
  /** Tag teams they were part of. */
  tags: number;
  /** Null until the first evolution. Nothing in the run depends on it. */
  name: ShipName | null;
}

export interface PlayerConfig {
  ship: ShipId;
  /** A borrowed ultimate (ship mastery); absent = the ship's own. */
  ult?: UltId;
  /** Helping hand: how much softer hits land on this pilot (`ASSIST`). */
  assist?: Assist;
}

/** Off, a little, a lot. */
export type Assist = 0 | 1 | 2;

export interface ControlInput {
  /** Desired movement, each axis in [-1, 1]; magnitude <= 1. */
  mx: number;
  my: number;
  /** True for one tick when the dash button was pressed. */
  dash: boolean;
  /** True for one tick when the ultimate button was pressed. */
  ult?: boolean;
}

/** A twist on the rules (content/rules.ts): the Daily Run has one, a run under house rules any number. */
export type RuleId =
  | 'coffee' | 'row' | 'swarm' | 'glass' | 'hyper' | 'bounty' | 'rich' | 'blitz' | 'giants'
  | 'popcorn' | 'comets' | 'front' | 'ice' | 'headline' | 'tidy' | 'arsenal' | 'dark' | 'double';

/** A wingmate in flight. */
export interface Mate extends MateConfig {
  /** pid of the pilot it follows. */
  owner: number;
  x: number;
  y: number;
  angle: number;
  /** Seconds until it can act again, and what is left of its last flourish. */
  wait: number;
  act: number;
  /** Kevin: the alien he is pointing at (-1: nobody). */
  targetId: number;
  /** Crumb: the pickup being chased. */
  prey: Pickup | null;
  /** Run time at which it came aboard. */
  joined: number;
}

export interface RunConfig {
  seed: number;
  /** Always equals players[0].ship (meta and achievements read it). */
  ship: ShipId;
  /** One entry per pilot, length 1..4. */
  players: PlayerConfig[];
  workshop: Record<string, number>;
  /** Fitted to every ship in the run. */
  modules: readonly ModuleId[];
  rank: number;
  daily: RuleId | null;
  /** Every twist in force: the Daily's one, or the house rules. */
  rules: readonly RuleId[];
  /** Unlocked content pools; computed from rank. */
  weaponPool: WeaponId[];
  relicsEnabled: boolean;
  hardMode: boolean;
  /** Storm Level 0..10 (content/storm.ts). */
  storm: number;
  /** Alternate capital ships can hold a gate. */
  understudies: boolean;
  /** The captain who has the ship's bell: sure to hold their gate this run, and it comes back when they fall. */
  bell: EnemyKind | null;
  /** Flies along from the start, and who may be waiting in a stranded pod. Off in the Daily and in Trials. */
  mate: MateConfig | null;
  rescue: MateConfig | null;
  /** Gates open when a captain falls. Off where every pilot must meet the same storm. */
  routes: boolean;
  /** Lunchboxes from the crew float round the ships at launch. */
  lunch: boolean;
  /** A trial instead of a run. */
  trial: TrialId | null;
  /** A trial that is passed round a table: this many seconds for everybody, and no medals. */
  turn?: number;
  /** One round of a party game instead of a run. */
  party: PartyId | null;
  /** Party games at one touch screen: the first two start at their own ends of it. */
  across?: boolean;
}

export type PartyId = 'shove' | 'potato' | 'crown' | 'shards' | 'beams' | 'dodge';

/** What can happen in a party game; what `n` counts is up to the cue. */
export type PartyCue =
  /** Seconds to the start; 0 = go. */
  | 'count'
  /** Two hulls touched; n = how hard. */
  | 'nudge'
  /** `by` dashed into `pid`. */
  | 'hit'
  /** Two dashes met head on. */
  | 'clash'
  /** Out of the round. */
  | 'out'
  /** The hot engine went from `by` to `pid`, it knocked, and it blew up. */
  | 'pass'
  | 'tick'
  | 'boom'
  /** The crown was picked up, or knocked loose. */
  | 'crown'
  | 'loose'
  /** A shard picked up (n = its worth), and n of them dropped. */
  | 'grab'
  | 'spill'
  /** A beam switched on, was dashed through, or hit. */
  | 'arm'
  | 'slip'
  | 'burn'
  /** A comet sent off, sent back, or landed. */
  | 'launch'
  | 'return'
  | 'splat'
  /** A cushion thrown by somebody who is out, landed, or knocked aside by a dash. */
  | 'toss'
  | 'thump'
  | 'bat'
  /** Few seconds left, or somebody is about to win. */
  | 'last'
  /** Round over; one cue per winner. */
  | 'win';

export type GameEvent =
  | { t: 'party'; e: PartyCue; x: number; y: number; pid: number; by: number; n: number }
  | { t: 'hit'; x: number; y: number; dmg: number; crit: boolean; ward?: boolean }
  | {
      t: 'kill';
      x: number;
      y: number;
      color: string;
      r: number;
      elite: boolean;
      boss: boolean;
      score: number;
      dash: boolean;
      pid: number;
      /** Render-only (shatter fragments): which vessel died, its hull angle and knockback velocity at death. */
      kind?: EnemyKind;
      angle?: number;
      kx?: number;
      ky?: number;
    }
  | { t: 'shoot'; weapon: WeaponId }
  | { t: 'pickup'; kind: PickupKind; value: number; pid: number }
  | { t: 'levelup'; level: number }
  | { t: 'dash'; x: number; y: number; dx: number; dy: number; pid: number }
  | { t: 'dashready'; pid: number }
  | { t: 'perfect'; x: number; y: number; pid: number }
  /** An enemy shot (at x, y) only just missed. */
  | { t: 'shave'; x: number; y: number; pid: number }
  /** A comet was dashed into: its `n`th hit in a row. */
  | { t: 'comet'; x: number; y: number; dx: number; dy: number; n: number; pid: number }
  /** It destroyed something: its `n`th on this throw. */
  | { t: 'cometkill'; x: number; y: number; n: number }
  /** It hit something it could not break and is on its way back to the pilot. */
  | { t: 'cometback'; x: number; y: number; n: number; pid: number }
  | { t: 'cometburst'; x: number; y: number; r: number }
  /** All `n` of a parade were destroyed in time. */
  | { t: 'parade'; shape: ShapeId; x: number; y: number; n: number; pid: number }
  /** The throw is over: what it destroyed, and how many hits it took. */
  | { t: 'cometend'; x: number; y: number; kills: number; n: number; pid: number }
  | { t: 'weather'; id: WeatherId; x: number; y: number }
  /** A cloud was lit and draws breath; and it has gone up. */
  | { t: 'gaslit'; x: number; y: number; r: number; pid: number }
  | { t: 'gasend'; x: number; y: number; r: number; kills: number; pid: number }
  /** A sinkhole swallowed its `n`th alien. */
  | { t: 'swallow'; x: number; y: number; n: number }
  | { t: 'holeend'; x: number; y: number; r: number; kills: number }
  | { t: 'sling'; x: number; y: number; pid: number }
  | { t: 'thunder'; x: number; y: number; r: number; caught: boolean }
  /** This pilot caught it. */
  | { t: 'charged'; x: number; y: number; pid: number }
  /** The ultimate meter just filled. */
  | { t: 'ultready'; pid: number }
  /** The wrecking ball hit something at speed `v`. */
  | { t: 'clang'; x: number; y: number; v: number; pid: number }
  /** The ball reached the next size worth shouting about, 1 up. */
  | { t: 'grown'; step: number; pid: number }
  /** A throw is over: `n` aliens flattened by it. */
  | { t: 'thrown'; x: number; y: number; n: number; pid: number }
  | { t: 'tagteam'; pids: number[] }
  /** `r` is 0 when the rope tore because a captain went down. */
  | { t: 'tagend'; x: number; y: number; r: number; kills: number }
  | { t: 'ult'; id: UltId; x: number; y: number; pid: number }
  | { t: 'ultend'; id: UltId; x: number; y: number; pid: number }
  | { t: 'hurt'; dmg: number; x: number; y: number; pid: number }
  | { t: 'shieldbreak'; x: number; y: number; pid: number }
  | { t: 'heal'; amount: number; pid: number }
  | { t: 'combo'; tier: number; mult: number }
  | { t: 'combobreak'; combo: number }
  | { t: 'milestone'; name: string; combo: number }
  /** `bell`: this one has the ship's bell. */
  | { t: 'boss'; name: string; title: string; bell?: true }
  | { t: 'bossdead'; x: number; y: number; name: string }
  /** The ship's bell is won back from the captain who just fell. */
  | { t: 'bell'; x: number; y: number; name: string }
  | { t: 'death'; x: number; y: number; pid: number }
  /** The engine was thrown clear, in this direction; it cools with every half second; the ship was shoved without it; it is back. */
  | { t: 'overboard'; x: number; y: number; dx: number; dy: number; pid: number }
  | { t: 'cooling'; left: number }
  | { t: 'bump'; x: number; y: number; pid: number }
  | { t: 'caught'; x: number; y: number; left: number; pid: number }
  /** Self-revive (Second Wind / Revival). */
  | { t: 'revive'; x: number; y: number; pid: number }
  /** Co-op: a pilot went down (ghost) while a teammate is still up. */
  | { t: 'downed'; pid: number; x: number; y: number }
  /** Co-op: `by` revived `pid`. */
  | { t: 'revived'; pid: number; by: number; x: number; y: number }
  /** Co-op: only one pilot is still up while the others are downed. */
  | { t: 'laststand'; pid: number }
  | { t: 'ring'; x: number; y: number; r: number; color: string }
  | { t: 'arc'; points: number[]; evolved: boolean }
  | { t: 'explode'; x: number; y: number; r: number; color: string }
  /** An enemy shot met a blade. */
  | { t: 'swat'; x: number; y: number }
  | { t: 'elite'; x: number; y: number; affixes?: readonly AffixId[] }
  /** An elite's ward gave way (`dash` = shattered by a dash). */
  | { t: 'wardbreak'; x: number; y: number; r: number; dash: boolean }
  /** A Commander fell and its escort broke. */
  | { t: 'rout'; x: number; y: number; r: number; n: number }
  /** A telegraphed blast went off. */
  | { t: 'blast'; kind: Hazard['kind']; x: number; y: number; r: number }
  | { t: 'signal'; id: SignalId; x: number; y: number }
  /** Beacon reached (n = 0) or gate `n` cleared. */
  | { t: 'signalstep'; id: SignalId; x: number; y: number; n: number }
  | { t: 'signalend'; id: SignalId; ok: boolean; x: number; y: number }
  /** A rescued wingmate joins, and a wingmate does its thing (`r`: reach, 0 for a point). */
  | { t: 'mate'; id: MateId; x: number; y: number; pid: number }
  | { t: 'mateact'; id: MateId; x: number; y: number; r: number }
  /** A cache held more than one pick. */
  | { t: 'jackpot'; n: number; x: number; y: number; pid: number }
  /** Two relics found each other. */
  | { t: 'resonance'; id: ResonanceId; pid: number }
  /** A weapon became another, and two became one (unveil.ts). */
  | { t: 'evolve'; id: WeaponId; pid: number }
  | { t: 'fusion'; id: FusionId; pid: number }
  | { t: 'fusionfx'; id: FusionId; x: number; y: number; pid: number }
  /** A closed loop of trail (x, y, x, y, …) and how many it caught. */
  | { t: 'loop'; points: number[]; n: number; pid: number }
  | { t: 'surge' }
  /** A trial's count just reached a medal. */
  | { t: 'medal'; medal: number }
  /** A trial is over: finished (`done`), out of time (`time`) or out of hull. */
  | { t: 'trialend'; medal: number; done: boolean; time: boolean }
  | { t: 'victory' }
  /** Captains' Row: bout `n` of `of` is won, `at` seconds in. */
  | { t: 'bout'; n: number; of: number; at: number }
  | { t: 'sector'; index: number }
  | { t: 'bomb'; x: number; y: number }
  | { t: 'magnet' }
  | { t: 'newbest' }
  | { t: 'enemyshoot'; x: number; y: number }
  /** A Needler fired along its line. */
  | { t: 'needle'; x: number; y: number; x2: number; y2: number }
  /** A Parasol fell and its dome with it. */
  | { t: 'domebreak'; x: number; y: number; r: number }
  /** The Metronome struck (`accent` = marked ground instead of a wall of notes). */
  | { t: 'beat'; x: number; y: number; accent: boolean }
  /** Two gates have opened, and one of them has been flown. */
  | { t: 'routes'; ids: RouteId[] }
  | { t: 'route'; id: RouteId; x: number; y: number; pid: number }
  /** Lunchboxes are out, and somebody flew into one. */
  | { t: 'lunches'; ids: LunchId[] }
  | { t: 'lunch'; id: LunchId; x: number; y: number; pid: number }
  /** What nobody took goes back to the galley. */
  | { t: 'lunchover'; left: LunchBox[] }
  /** The Void Heart starts to breathe in. */
  | { t: 'inhale'; x: number; y: number }
  /** Overlord Facetius: a reading starts, a line leaves, a pilot dashes through one, nobody stopped him. */
  | { t: 'verse'; title: string; x: number; y: number }
  | { t: 'verseline'; letter: string; last: boolean }
  | { t: 'heckle'; x: number; y: number; pid: number; sulk: boolean }
  | { t: 'applause'; x: number; y: number };
