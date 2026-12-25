import { formatNumber, formatTime } from '../core/math';
import { ENEMIES } from '../game/content/enemies';
import { PASSIVES, RELICS } from '../game/content/passives';
import { MODULES } from '../game/content/modules';
import { FUSIONS } from '../game/content/fusions';
import { REFITS } from '../game/content/refits';
import { LUNCHES } from '../game/content/lunch';
import { ROUTES } from '../game/content/routes';
import { WEAPONS } from '../game/content/weapons';
import type { Hazard, PassiveId, WeaponId } from '../game/types';
import type { World } from '../game/world';
import { missionDef, missionText } from '../meta/missions';
import type { SaveData } from '../meta/save';
import { evolutionPath } from './evolution';
import { pilotName } from '../meta/names';

export interface RunReview {
  weapons: string[];
  equipment: string[];
  /** The way flown, gate by gate. */
  routes: string[];
  modules: string[];
  goal?: { title: string; detail: string };
  cause?: string;
  /** What could help against it next time. */
  tip?: string;
}

const BLASTS: Record<Hazard['kind'], string> = {
  volatile: 'a Volatile elite going off', meteor: 'a meteor', popper: 'a Fuse Pod', egg: 'one of the Magpie\'s eggs', beat: 'the Metronome\'s downbeat',
  inhale: 'the Void Heart letting go',
};

/** Snapshot presentation after rewards settle. Never changes the run or offer RNG. */
export function reviewRun(w: World, save: SaveData, pinned: WeaponId | null): RunReview {
  const b = w.players[0]!.build;
  const out: RunReview = {
    weapons: b.weapons.map(v => [v.evolved ? `${WEAPONS[v.id].evolvedName} · Evolved` : `${WEAPONS[v.id].name} · Lv ${v.level}`, ...v.refits.map(id => REFITS[id].name)].join(' + ')),
    equipment: [
      ...(w.players[0]!.lunch ? [`Packed lunch: ${LUNCHES[w.players[0]!.lunch].name}`] : []),
      ...b.fusions.map(f => `Fusion: ${FUSIONS[f.id].name}`),
      ...Object.entries(b.passives).map(([id, level]) => `${PASSIVES[id as PassiveId].name} · Lv ${level}`),
      ...b.relics.map(id => RELICS[id].name),
    ],
    routes: w.routes.flown.map(id => ROUTES[id].name),
    modules: w.cfg.modules.map(id => MODULES[id].name),
  };
  if (w.gameOver && !w.victory) {
    const hit = w.defeat;
    const source = hit?.cause.kind === 'contact' ? `contact with ${ENEMIES[hit.cause.enemy].name}`
      : hit?.cause.kind === 'projectile' ? 'a hostile projectile'
        : hit?.cause.kind === 'blast' ? BLASTS[hit.cause.hazard]
          : hit?.cause.kind === 'sinkhole' ? 'the middle of a sinkhole'
            : hit?.cause.kind === 'beam' ? `a beam from ${ENEMIES[hit.cause.enemy].name}` : null;
    out.cause = source ? `${w.coop ? `Final pilot ${pilotName(hit!.pid)} lost to` : 'Lethal hit:'} ${source}.`
      : 'Lethal hit source unavailable.';
    // Said early on, for whoever has not looked through the settings.
    if (!w.coop && hit && hit.cause.kind !== 'contact' && !save.settings.marks && save.stats.runs <= 8) out.tip = 'Hard to see? Try Danger marks in the settings.';
  }
  if (w.coop) return out;
  if (pinned && b.weapons.some(v => v.id === pinned && !v.evolved)) {
    const p = evolutionPath(b, pinned);
    out.goal = { title: `Next run: ${p.evolvedName}`,
      detail: `Finished at weapon ${p.level}/${p.maxLevel}; ${p.partner} ${p.partnerOwned ? 'owned' : 'missing'}. Start fresh: reach weapon level ${p.maxLevel} and pick ${p.partner}${p.state === 'blocked' ? ' before passive slots fill' : ''}. Evolution offers are random.` };
  } else if (w.cfg.rules.length === 0 || w.cfg.daily) {
    const m = save.missions.find(m => !m.done && m.progress < m.target && missionDef(m.def) && (m.def !== 'daily' || w.cfg.daily !== null));
    if (m) {
      const def = missionDef(m.def)!;
      const fmt = m.def === 'survive' || m.def === 'nohit' ? formatTime : formatNumber;
      out.goal = { title: `Next goal: ${missionText(m)}`, detail: `${def.scope === 'run' ? 'Best single run' : 'Total progress'}: ${fmt(m.progress)} / ${fmt(m.target)}.` };
    }
  }
  return out;
}
