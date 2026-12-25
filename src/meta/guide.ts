import { formatTime } from '../core/math';
import { AFFIXES, AFFIX_IDS } from '../game/content/affixes';
import { BOSS_KINDS, BOSS_SCHEDULE, ENEMIES } from '../game/content/enemies';
import { OVERLORD_AT } from '../game/facetius';
import { COMET } from '../game/content/comets';
import { LUNCHES, LUNCH_IDS, lunchText } from '../game/content/lunch';
import { MATES, MATE_IDS } from '../game/content/mates';
import { PASSIVES, RELICS, RELIC_IDS } from '../game/content/passives';
import { FUSIONS, FUSION_COLOR, FUSION_IDS } from '../game/content/fusions';
import { REFITS, REFIT_IDS } from '../game/content/refits';
import { RESONANCES, RESONANCE_IDS } from '../game/content/resonances';
import { ROUTES, ROUTE_IDS } from '../game/content/routes';
import { SIGNALS, SIGNAL_IDS } from '../game/content/signals';
import { WEAPONS, WEAPON_IDS } from '../game/content/weapons';
import { WEATHER } from '../game/content/weather';
import { UNDERSTUDY_RANK } from '../game/runconfig';
import type { EnemyKind, WeatherId } from '../game/types';
import type { World } from '../game/world';
import type { SaveData } from './save';

export type GuideGroup = 'enemy' | 'captain' | 'twist' | 'signal' | 'mate' | 'lunch' | 'route' | 'weapon' | 'evolution' | 'refit' | 'fusion' | 'relic' | 'resonance';

export interface GuideEntry {
  /** `group:id`; also the key in `save.guide`. */
  key: string;
  group: GuideGroup;
  name: string;
  icon: string;
  color: string;
  text: string;
  /** How to find it, shown until then. */
  hint: string;
}

/** Lt. Gauge's field notes on everything that has tried to kill us. */
const NOTES: Record<EnemyKind, string> = {
  drifter: 'Flies at you. That is the whole plan. There are a great many of them.',
  swarmling: 'Hunts in packs of five to eight. Individually harmless. They are never individual.',
  dasher: 'Stops, squints, then charges in a straight line. Be somewhere else, sideways.',
  splitter: 'Break it and you have two problems. Break those and you have none.',
  splitling: 'Half a Cell, twice the hurry.',
  shooter: 'Keeps its distance and fires slow bolts. Slow bolts still arrive.',
  brute: 'Mostly hull. Its plates come off at each quarter. Gasket wants one for the galley.',
  courier: 'Unarmed, overloaded and very quick. Shoot it before it finds the exit.',
  popper: 'Rolls up, lights itself and goes off. Works on its friends too. Encourage this.',
  needler: 'Draws a line, holds it still, then fires along it. The line is a courtesy. Use it.',
  parasol: 'Guns barely scratch anything under its dome. A dash does not care about domes.',
  tether: 'Two of them, one cutting beam. Dash through the beam, or break up the couple.',
  warden: 'Gatekeeper of Sector One. Rings of fire, rings of drones, and a clipboard. Annoy it enough and it shuts the gate, twice.',
  hydra: 'Three necks, one grudge. It points before it charges. Once it is angry, each head wants a turn.',
  voidheart: 'The mothership. Also, regrettably, the mother. When it breathes in, be elsewhere before it breathes out.',
  loom: 'Swings her needles round like clock hands. Walk with the turn, never against it.',
  magpie: 'Steals loose shards and lays eggs that explode. Break it open: it pays interest.',
  metronome: 'One gap in every bar. Stand in the lit lane. On the fourth beat, stand nowhere.',
  facetius: 'Reads his poetry at you. Lines that rhyme break in the same place. Interrupt him twice and he sulks.',
};

const SHAPES: Record<string, string> = { tri: '▲', dart: '➤', diamond: '◆', circle: '●', hex: '⬢', square: '■' };

function enemyHint(kind: EnemyKind): string {
  if (kind === 'splitling') return 'Comes out of something else';
  if (kind === 'courier') return 'Turns up on a signal';
  return `Joins the storm at ${formatTime(ENEMIES[kind].unlockAt)}`;
}

function captainHint(kind: EnemyKind): string {
  if (kind === 'facetius') return `Stay for Overtime. At ${formatTime(OVERLORD_AT)} he will have finished`;
  const slot = BOSS_SCHEDULE.find((b) => b.kind === kind || b.understudy.kind === kind)!;
  const at = `Holds the gate at ${formatTime(slot.at)}`;
  return slot.kind === kind ? at : `${at} on some runs, from rank ${UNDERSTUDY_RANK}`;
}

const ENEMY_KINDS = (Object.keys(ENEMIES) as EnemyKind[]).filter((k) => !BOSS_KINDS.has(k));

const foe = (group: 'enemy' | 'captain', hint: (k: EnemyKind) => string) => (kind: EnemyKind): GuideEntry => {
  const def = ENEMIES[kind];
  return { key: `${group}:${kind}`, group, name: def.name, icon: SHAPES[def.shape] ?? '◆', color: def.color, text: NOTES[kind], hint: hint(kind) };
};

export const GUIDE: readonly GuideEntry[] = [
  ...ENEMY_KINDS.map(foe('enemy', enemyHint)),
  ...[...BOSS_KINDS].map(foe('captain', captainHint)),
  ...AFFIX_IDS.map((id): GuideEntry => ({ key: `twist:${id}`, group: 'twist', ...pickDef(AFFIXES[id]), hint: 'Destroy an elite that has it' })),
  ...([...SIGNAL_IDS, 'pod'] as const).map((id): GuideEntry => ({ key: `signal:${id}`, group: 'signal', ...pickDef(SIGNALS[id]), hint: 'Answer this signal' })),
  { key: 'signal:comet', group: 'signal', ...pickDef(COMET), text: `${COMET.text}.`, hint: 'Drifts past now and then, from the second minute on' },
  ...(Object.keys(WEATHER) as WeatherId[]).map((id): GuideEntry => ({ key: `weather:${id}`, group: 'signal', ...pickDef(WEATHER[id]), text: `${WEATHER[id].text}.`, hint: WEATHER[id].hint })),
  ...MATE_IDS.map((id): GuideEntry => ({ key: `mate:${id}`, group: 'mate', ...pickDef({ ...MATES[id], text: `${MATES[id].role}. ${MATES[id].text}.` }), hint: 'Stuck in a crystal pod, somewhere in the storm' })),
  ...LUNCH_IDS.map((id): GuideEntry => ({ key: `lunch:${id}`, group: 'lunch', ...pickDef({ ...LUNCHES[id], text: lunchText(id) }), hint: 'In one of the lunchboxes at launch, from your third run on' })),
  ...ROUTE_IDS.map((id): GuideEntry => ({ key: `route:${id}`, group: 'route', ...pickDef({ ...ROUTES[id], text: `${ROUTES[id].pay}. ${ROUTES[id].price}.` }), hint: 'One of the gates that open when a captain falls' })),
  ...WEAPON_IDS.map((id): GuideEntry => {
    const w = WEAPONS[id];
    return { key: `weapon:${id}`, group: 'weapon', name: w.name, icon: w.icon, color: w.color, text: w.blurb, hint: w.unlockRank > 1 ? `Joins the upgrade pool at rank ${w.unlockRank}` : 'Pick it from an upgrade' };
  }),
  ...WEAPON_IDS.map((id): GuideEntry => {
    const w = WEAPONS[id];
    return { key: `evolution:${id}`, group: 'evolution', name: w.evolvedName, icon: w.icon, color: '#ffd23f', text: w.evolvedBlurb, hint: `Max ${w.name} and carry ${PASSIVES[w.evolvesWith].name}` };
  }),
  ...REFIT_IDS.map((id): GuideEntry => {
    const w = WEAPONS[REFITS[id].weapon];
    return { key: `refit:${id}`, group: 'refit', name: REFITS[id].name, icon: w.icon, color: w.color, text: `${REFITS[id].text}.`, hint: `Get ${w.name} to its top level` };
  }),
  ...FUSION_IDS.map((id): GuideEntry => {
    const f = FUSIONS[id];
    const [a, b] = f.needs.map((n) => WEAPONS[n]) as [typeof WEAPONS.pulse, typeof WEAPONS.pulse];
    return { key: `fusion:${id}`, group: 'fusion', name: f.name, icon: a.icon + b.icon, color: FUSION_COLOR, text: `${f.text}.`, hint: `Give ${a.name} and ${b.name} their top level and both refits` };
  }),
  ...RELIC_IDS.map((id): GuideEntry => ({ key: `relic:${id}`, group: 'relic', ...pickDef({ color: '#ffe08a', ...RELICS[id] }), hint: 'Found in caches and, from rank 3, level-ups' })),
  ...RESONANCE_IDS.map((id): GuideEntry => {
    const r = RESONANCES[id];
    return { key: `resonance:${id}`, group: 'resonance', name: r.name, icon: '∞', color: '#7ff9ff', text: r.text, hint: `Hold ${RELICS[r.needs[0]].name} and ${RELICS[r.needs[1]].name}` };
  }),
];

function pickDef(d: { name: string; icon: string; color: string; text: string }): Pick<GuideEntry, 'name' | 'icon' | 'color' | 'text'> {
  return { name: d.name, icon: d.icon, color: d.color, text: d.text };
}

export const GUIDE_GROUPS: readonly { id: GuideGroup; title: string }[] = [
  { id: 'enemy', title: 'The Lattice' },
  { id: 'captain', title: 'Capital ships' },
  { id: 'twist', title: 'Elite twists' },
  { id: 'signal', title: 'Signals, strays and weather' },
  { id: 'mate', title: 'Wingmates' },
  { id: 'lunch', title: 'Packed lunches' },
  { id: 'route', title: 'Routes' },
  { id: 'weapon', title: 'Weapons' },
  { id: 'evolution', title: 'Evolutions' },
  { id: 'refit', title: 'Refits' },
  { id: 'fusion', title: 'Fusions' },
  { id: 'relic', title: 'Relics' },
  { id: 'resonance', title: 'Resonances' },
];

/** Share of the guide that pays out, and the cores for it. */
export const GUIDE_PRIZES: readonly { share: number; cores: number }[] = [
  { share: 0.25, cores: 100 },
  { share: 0.5, cores: 200 },
  { share: 0.75, cores: 300 },
  { share: 1, cores: 600 },
];

export const guideFound = (save: SaveData): number => GUIDE.reduce((n, g) => n + (save.guide.seen[g.key] ? 1 : 0), 0);

/** Next pay-out: entries needed in total and its cores; null when the guide is complete. */
export function nextGuidePrize(save: SaveData): { need: number; cores: number } | null {
  const p = GUIDE_PRIZES[save.guide.paid];
  return p ? { need: Math.ceil(GUIDE.length * p.share), cores: p.cores } : null;
}

/** Everything a run has met, destroyed or carried (enemies with a count). */
export function guideFinds(world: World): Record<string, number> {
  const s = world.runStats;
  const out: Record<string, number> = {};
  for (const [kind, n] of Object.entries(s.felled)) out[`${BOSS_KINDS.has(kind as EnemyKind) ? 'captain' : 'enemy'}:${kind}`] = n;
  for (const id of s.twists) out[`twist:${id}`] = 1;
  for (const id of s.answered) out[`signal:${id}`] = 1;
  if (s.comets > 0) out['signal:comet'] = 1;
  for (const [id, n] of Object.entries(s.weather)) if (n > 0) out[`weather:${id}`] = 1;
  for (const m of world.mates) out[`mate:${m.id}`] = 1;
  for (const id of world.routes.flown) out[`route:${id}`] = 1;
  for (const p of world.players) {
    if (p.lunch) out[`lunch:${p.lunch}`] = 1;
    for (const w of p.build.weapons) {
      out[`weapon:${w.id}`] = 1;
      if (w.evolved) out[`evolution:${w.id}`] = 1;
      for (const id of w.refits) out[`refit:${id}`] = 1;
    }
    for (const f of p.build.fusions) out[`fusion:${f.id}`] = 1;
    for (const id of p.build.relics) out[`relic:${id}`] = 1;
    for (const id of RESONANCE_IDS) if (RESONANCES[id].needs.every((r) => p.build.relics.includes(r))) out[`resonance:${id}`] = 1;
  }
  return out;
}

/** Adds a run's finds to the save. Returns the new entries and any cores the guide paid out. */
export function applyGuide(save: SaveData, finds: Record<string, number> | undefined): { fresh: GuideEntry[]; cores: number } {
  const fresh: GuideEntry[] = [];
  for (const g of GUIDE) {
    const n = finds?.[g.key] ?? 0;
    if (n <= 0) continue;
    if (!save.guide.seen[g.key]) fresh.push(g);
    save.guide.seen[g.key] = (save.guide.seen[g.key] ?? 0) + n;
  }
  let cores = 0;
  for (let p = nextGuidePrize(save); p && guideFound(save) >= p.need; p = nextGuidePrize(save)) {
    cores += p.cores;
    save.guide.paid++;
  }
  return { fresh, cores };
}
