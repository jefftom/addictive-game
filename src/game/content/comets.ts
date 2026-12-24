/** Lumps of old ice that drift through the storm. Nobody's, until somebody dashes into one. */
export const COMET = {
  name: 'Stray Comet', icon: '❄', color: '#cfeaff',
  text: 'Dash into one to bowl it through the swarm. It bounces off what it cannot break: dash it back',
  /** First one, pause between two, and the shorter pause while a captain holds the gate. */
  from: 60, gap: [19, 28], captainGap: [11, 16],
  radius: 26, drift: 62, life: 26, most: 2,
  /** Pixels of grace around the hull for a dash, and around the ice for what it hits. */
  grace: 14, reach: 8,
  /** Every hit in a row makes it faster and harder. */
  speed: 1000, faster: 110, flight: 1.1, damage: 70, harder: 0.5,
  /** In flight it bends toward the next hull it can see: how far it looks, and radians a second. */
  sight: 340, bend: 9,
  /** Share of a captain's hull, times the hits so far. */
  captain: 0.02,
  /** Coming back: speed, seconds before it gives up, hits before it shatters for good. */
  back: 420, backFaster: 45, turn: 3.2, wait: 2.2, volleys: 5,
  burst: 125, burstDamage: 45,
} as const;

/** Destroyed by one comet, from throw to shatter: this many are a strike. */
export const STRIKE = 10;
