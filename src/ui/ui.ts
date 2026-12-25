import { deviceLabels, type InputSlot, type MenuAction } from '../core/bindings';
import { KEY_ACTIONS, KEY_ACTION_NAMES, bindable, hintKey, hintSteer, keyName, withKey, type KeyAction } from '../core/keys';
import { formatNumber, formatTime } from '../core/math';
import { ASSIST, PLAYER_COLORS, PLAYER_MARKS } from '../game/content/coop';
import { ENEMIES, VICTORY_TIME } from '../game/content/enemies';
import { shipName } from '../game/content/names';
import { LUNCHES, lunchText } from '../game/content/lunch';
import { MAX_RELICS, PASSIVES, RARITY_COLOR, RELICS } from '../game/content/passives';
import { activeResonances, wouldResonate } from '../game/content/resonances';
import { FUSIONS } from '../game/content/fusions';
import { MAX_REFITS, REFITS } from '../game/content/refits';
import { RULES, SHAPES } from '../game/content/rules';
import { SHIPS, SHIP_IDS } from '../game/content/ships';
import { ULTS } from '../game/content/ults';
import { WEAPONS } from '../game/content/weapons';
import { WORKSHOP } from '../game/content/workshop';
import type { Assist, MateId, ModuleId, PartyId, PassiveId, RelicId, RuleId, ShipId, TrialId, UltId, WeaponId } from '../game/types';
import { canJettison, offerColor, offerIcon, offerRarity, offerText, offerTitle, type Offer, strongestPassive } from '../game/upgrades';
import type { World } from '../game/world';
import { ACHIEVEMENTS, achievementDef } from '../meta/achievements';
import { boardPlace } from '../meta/board';
import { currentStreak, dailyBonus, playedDailyToday, type DailyInfo } from '../meta/daily';
import type { DareSummary } from '../meta/dare';
import { decodeDare, type Dare, type DareRecord } from '../meta/darecode';
import { doorNews, doorOpen, type DoorId } from '../meta/doors';
import { GUIDE, guideFound } from '../meta/guide';
import { missionDef, missionReward, missionText } from '../meta/missions';
import { PAWS, pawsFound } from '../meta/paws';
import { affordableUpgrades, coopBest, isShipUnlocked, knownShips, nextCost, nextWorkshopGoal, offersHelp, outfitted, workshopLevel, type RunSummary } from '../meta/progression';
import { REGISTRY_SIZE, registered } from '../meta/registry';
import { fittedUlt, paintOf, wornPaint } from '../meta/mastery';
import type { PaintId } from '../meta/paint';
import { TRAILS, rankXpNeeded } from '../meta/rank';
import { seatNames, type PassGame, type Turn } from '../meta/pass';
import { marksLabel, type MinuteMark } from '../meta/runcard';
import { MAX_MEDALS, medalCount, trailOpen, type TrialSummary } from '../meta/trials';
import { moduleNames, modulesHtml } from './modules';
import { trialEndHtml, trialsHtml, trialsMeta } from './trials';
import type { HomeScreen } from '../platform/home';
import { saveKept, type ChatterMode, type SaveData, type Settings, type TrailId } from '../meta/save';
import { decodeTransmission, SIGNAL_LETTERS, SIGNAL_MESSAGE } from '../meta/transmission';
import { VesselArt, vesselIcon } from '../render/vessels';
import { WINTER_MODES, type WinterMode } from '../meta/winter';
import { characterById, type ResolvedLine } from '../story/director';
import { logbookFraction, logbookHint, logbookView, markLogSeen, unseenLogCount } from '../story/logbook';
import { BOSS_IDS, STORY, type BossId, type CharacterDef, type LogbookEntry } from '../story/script';
import { awayHtml, bridgeHtml, emptySpotHtml, lineHtml, trophyNote, trophyUnlocks } from './bridge';
import { TROPHY_KINDS, trophiesWon } from '../meta/bridge';
import { THINGS, type ThingId } from '../meta/catalogue';
import { WISHES } from '../story/catalogue';
import { burst, catalogueHtml } from './catalogue';
import { KEEP_FROM, type KeptRun } from '../meta/keep';
import { BELL_RUNG, CAT_PETTED, FRIDGE_EMPTY, TROPHIES } from '../story/bridge';
import { bellCall, bellResultHtml } from './bell';
import { boardGoal, boardHtml, boardResultHtml, ordinal } from './board';
import { captainsHtml } from './captains';
import { castRole, signatureLine } from './cast';
import { OpeningCrawl } from './crawl';
import { $, copyText, el, esc, focusables, moveFocus, pips, portrait } from './dom';
import { awardHtml } from './awards';
import { dareEndHtml, dareHtml, daresHtml } from './dares';
import { paintReel, paintReelBox, reelBoxHtml, reelHtml } from './reel';
import { pictureOf, saveFile } from './clip';
import { photoHtml, postcardHtml, type Postcard } from './postcard';
import { NAME_MAX, cleanName, everyone, freeSeat, freshlyPassed, nameOf } from '../meta/captains';
import { pilotName } from '../meta/names';
import { unpackCaptain, type Captain } from '../meta/copy';
import { FRIDGE_ROOM, fridge, pin, unpin } from '../meta/fridge';
import { fridgeHtml, pinnedHtml } from './fridge';
import type { Moment } from '../meta/moments';
import type { Reel } from '../meta/reel';
import { heardCount, heardHtml } from './heard';
import { hullOfferHtml, hullPauseHtml, nameUnlocks, registryHtml, type HullOffer } from './registry';
import { pawSvg, pawsHtml } from './paws';
import { evolutionPath, fusionPartners, fusionPaths } from './evolution';
import { breakMeta, houseHtml, houseMeta, ruleNames } from './house';
import { partyHtml, partyMeta, podiumHtml, roundHtml, type PartyBoard } from './party';
import { passCupHtml, passHandHtml, passPickHtml, passSetupHtml, type PassTalk } from './pass';
import { isBreak } from '../meta/house';
import { isRow } from '../meta/row';
import { rowCard, rowResult, rowText } from './row';
import { goalUnlocks, guideHtml, lendHint, masteryGainHtml, masteryHtml, stormHtml, stormMeta } from './goals';
import { featsHtml, missionDoneHtml, newShipsHtml } from './news';
import { mateNames, mateResultHtml, matesHtml, paintMates } from './mates';
import type { RunReview } from './runreview';
import { LOBBY_COUNTDOWN, MIN_COOP_PILOTS, type CoopLobby, type RosterDevice } from './lobby';

export type ScreenId = 'title' | 'hangar' | 'storm' | 'house' | 'trials' | 'trialend' | 'dare' | 'workshop' | 'records' | 'settings' | 'log' | 'transmission' | 'crawl' | 'lobby' | 'levelup' | 'pause' | 'victory' | 'results' | 'reel' | 'photo' | 'postcard' | 'party' | 'board' | 'return' | 'captains' | 'pass' | 'hud';

/** What was left open: what kind of run, when, and how it was going. */
function keptLine({ at, daily, dare, result }: KeptRun): string {
  const kind = daily ? 'Daily Run' : dare ? 'Dare' : result.house ? ruleNames(result.house) : '';
  return [kind, formatTime(at.time), `Level ${at.level}`, `${formatNumber(at.score)} points`].filter(Boolean).join(' · ');
}

/** Mouse/touch actions on a lobby slot card. */
export type LobbyMouseAction = 'left' | 'right' | 'ready' | 'help' | 'name' | 'leave';

/** What the lobby screen shows besides the lobby model itself. */
export interface LobbyView {
  lobby: CoopLobby;
  /** Connected gamepad indices. */
  pads: number[];
  /** Desktop build: RightCtrl is a kbB dash key. */
  allowCtrl: boolean;
  /** `?bots`: show "Add bot". */
  bots: boolean;
  /** Storm Level the squad will fly at, the house rules it came with, and the ultimate fitted to a ship. */
  storm: number;
  house: readonly RuleId[];
  ult(ship: ShipId): UltId;
}

/** Co-op extras for the level-up screen: whose pick it is and how they control it. */
export interface CoopPickInfo {
  pid: number;
  device: RosterDevice;
  /** The picker's controller is unplugged: any other captain may pick for them. */
  lost: boolean;
  /** Devices allowed to steer and pick (the picker's own, or every connected captain's when `lost`). */
  allowed: readonly InputSlot[];
  ship: ShipId;
  /** Pilots in the run. */
  players: number;
  /** Ships by pid (for the round chips). */
  ships: ShipId[];
  /** Level round progress; null for a cache pick. */
  round: { index: number; total: number } | null;
  allowCtrl: boolean;
}

/** Cache screen title: how many picks the cache held. */
const cacheTitle = (haul: number): string => (haul > 1 ? `JACKPOT ×${haul}` : 'CACHE');
const cacheLine = (haul: number, left: number, plain: string): string =>
  haul > 1 ? (left > 0 ? `${left} more ${left === 1 ? 'pick' : 'picks'} after this one` : 'Last pick of the haul') : plain;

const HELP_OFFER = 'Helping hand: take softer hits next run';

/** Where a card takes a weapon or passive, and from where if it is more than the next level. */
const levelFoot = (o: Extract<Offer, { kind: 'weapon' | 'passive' }>): string => {
  const from = o.from ?? o.level - 1;
  return `${pips(from, 5, o.level)}<span>LV ${from > 0 && o.level > from + 1 ? `${from} → ` : ''}${o.level}</span>`;
};
const pilotColor = (pid: number): string => PLAYER_COLORS[pid % PLAYER_COLORS.length]!;
const pilotMark = (pid: number): string => PLAYER_MARKS[pid % PLAYER_MARKS.length]!;

/** Story bits for the results screen. */
export interface ResultsStory {
  /** Game-over quip under the score (absent on a victory). */
  quip?: ResolvedLine;
  /** Story taunt from a boss present at defeat; not lethal-hit attribution. */
  taunt?: ResolvedLine;
  /** Ship's Log entries unlocked by this run. */
  newLog: LogbookEntry[];
  /** The player quit the run from the pause menu (no quip, "Retreated" header). */
  retreat?: boolean;
}

/** A toast on screen for less than this has probably not been read yet. */
const TOAST_READ_MS = 2000;

type LogTab = 'bridge' | 'entries' | 'heard' | 'guide' | 'names' | 'board' | 'paws' | 'fridge' | 'cast' | 'fleet';

/** Desktop (Electron) build extras; the web build passes null and shows neither. */
export interface DesktopUi {
  /** Steam Deck: always fullscreen, so the setting is shown locked on. */
  steamDeck: boolean;
  fullscreen(): boolean;
  /** Resolves with the window's new state (the shell remembers it for the next launch). */
  setFullscreen(on: boolean): Promise<boolean>;
  /** Title-screen "Quit to desktop". */
  quit(): void;
}

export interface UiCallbacks {
  play(daily: boolean): void;
  /** Co-op "Play again" (same roster). */
  again(): void;
  openCoop(): void;
  lobbyMouse(slot: number, action: LobbyMouseAction): void;
  /** Somebody typed what they want to be called. */
  lobbyName(slot: number, name: string): void;
  lobbyShape(id: RuleId | null): void;
  lobbyCrew(on: boolean): void;
  openParty(): void;
  /** A game was switched on or off, or the crew woken up (CREW_LEVELS). */
  setParty(change: PartyId | number): void;
  /** Against the crew, or first to the lobby. */
  flyParty(gather: boolean): void;
  /** Two captains at one touch screen, with or without the crew. */
  flyAcross(crew: boolean): void;
  /** The next round; after the cup, a rematch. */
  nextRound(): void;
  /** Pass It On: who is at the table, everybody's turn, and the choice between two rounds. */
  openPass(): void;
  startPass(names: string[], rounds: number): void;
  flyTurn(): void;
  pickTurn(id: TrialId): void;
  passAgain(): void;
  /** Results: back to the lobby with everybody who just flew. */
  regroup(): void;
  addBot(): void;
  /** `slot` = the device that pressed it; omitted for mouse/touch and autoplay (always accepted). */
  pick(index: number, slot?: InputSlot): void;
  reroll(slot?: InputSlot): void;
  /** Arm or disarm the airlock (the next card picked leaves the run). */
  toss(slot?: InputSlot): void;
  resume(): void;
  /** Ends the run (a trial goes back to the list instead). */
  quitRun(): void;
  /** Leaves the run as it is and goes to the title. */
  finishLater(): void;
  /** Back to the run that was left open; false = not now after all. */
  carryOn(go: boolean): void;
  /** A rule was switched, the dice were asked (`surprise`), or everything goes off (null). */
  setHouse(change: RuleId | 'surprise' | null): void;
  /** Launches under the house rules that are on. */
  flyHouse(coop: boolean): void;
  /** Launches the four-minute storm. */
  flyShape(id: RuleId): void;
  openTrials(): void;
  startTrial(id: TrialId): void;
  /** A dare was pasted or picked from the list. */
  openDare(dare: Dare): void;
  flyDare(dare: Dare): void;
  continueOvertime(): void;
  /** `record`: into a video file as well. */
  watchReel(record: boolean): void;
  /** The finished video, once there is one. */
  saveClip(): Promise<'shared' | 'saved' | 'cancelled'> | null;
  /** Moves on (or back) by a number of moments. */
  cutReel(by: number): void;
  closeReel(): void;
  /** Takes the camera out for the moment it was on last, or `by` further. */
  photograph(by: number): void;
  snap(): void;
  closePhoto(): void;
  cashOut(): void;
  buy(id: string): boolean;
  module(id: ModuleId): 'bought' | 'moved' | null;
  selectShip(id: ShipId): void;
  /** Storm Level for the next runs. */
  setStorm(level: number): void;
  fitUlt(ship: ShipId, ult: UltId): void;
  /** Takes a wingmate along (null: flies alone). */
  setMate(id: MateId | null): void;
  setPaint(ship: ShipId, paint: PaintId): void;
  settingsChanged(s: Settings): void;
  resetSave(): void;
  /** The captain in a chair as a file. */
  captainOut(seat: number): Promise<'shared' | 'saved' | 'cancelled'>;
  /** Somebody out of a file takes the chair: their own, if they are here already. */
  comeAboard(captain: Captain): void;
  newCaptain(name: string): void;
  sitDown(seat: number): void;
  /** A captain leaves this device, with everything they have. */
  farewell(seat: number): void;
  callMe(name: string): void;
  /** A name nobody here has, other than `not`. */
  callSign(not: string): string;
  /** The Daily Run's date. */
  today(): string;
  /** How far the run is that somebody left open, by chair. */
  openRun(seat: number): number | null;
  toTitle(): void;
  pause(): void;
  /** Story state in the save changed (log, intro or transmission): persist it. */
  storyChanged(): void;
  /** Somebody stroked the cat. */
  pet(): void;
  /** Somebody rang the bell. */
  ring(): void;
  /** Orders something for the bridge. */
  order(id: ThingId): boolean;
  /** Somebody touched one of the things on the bridge. Returns the name of the song, if that is what it did. */
  thing(id: ThingId): string | null;
  /** The bridge is left: the jukebox stops. */
  quiet(): void;
  sfx: {
    hover(): void;
    click(): void;
    buy(): void;
    deny(): void;
    tick(p?: number): void;
    countUp(p: number): void;
    fanfare(): void;
    rankUp(): void;
    reveal(r: string): void;
    /** A cache turns its cards over, one after another. */
    flip(rarities: readonly string[]): void;
  };
}

export class UI {
  private screens = new Map<ScreenId, HTMLElement>();
  private cb: UiCallbacks;
  current: ScreenId = 'title';
  private settingsReturn: ScreenId = 'title';
  private coopAvailable = false;
  private offers: Offer[] = [];
  private vessels = new VesselArt();
  /** Where to go from a postcard. */
  private leaveCard = (): void => {};
  private reelHome: 'results' | 'trialend' = 'results';
  private pauseBtn: HTMLButtonElement;
  private topbar: HTMLElement;
  private toasts: HTMLElement;
  private announcements: HTMLElement;
  private tutorialEl: HTMLElement;
  private resultTimers: number[] = [];
  private shownAt = 0;
  /** Anti-mash grace (ms) of the pause on screen: set when the game paused itself (a controller dropped). */
  private pauseGrace = 0;
  private pickGrace = 350;
  private boardGrace = 0;
  /** Co-op level-up: the picker's device (only it may steer the cards). */
  private pickDevice: RosterDevice | null = null;
  /** Devices that may steer the co-op level-up on screen. */
  private pickSlots: readonly InputSlot[] = [];
  /** The web game's place on a home screen, and who wants to know what is being shown. */
  home: HomeScreen | null = null;
  onShow: () => void = () => undefined;
  /** Pause/victory/results of a co-op run also accept WASD + E (kbA). */
  private coopMenus = false;
  /** Cosmetic goal, scoped to one solo run; never part of simulation/save state. */
  runGoal: WeaponId | null = null;
  /** The dare being flown, so the pause menu can start it over. */
  dare: Dare | null = null;

  private crawl: OpeningCrawl | null = null;
  private logTab: LogTab = 'bridge';
  private logEntry: string | null = null;
  private transmissionReturn: 'title' | 'results' = 'title';
  /** Desktop build extras (Quit to desktop, the fullscreen setting); null on the web. */
  private readonly desktop: DesktopUi | null;

  constructor(root: HTMLElement, cb: UiCallbacks, desktop: DesktopUi | null = null) {
    this.vessels.setResolution(4);
    this.cb = cb;
    this.desktop = desktop;
    // A dare can be pasted straight onto the title screen, wherever the Trials have got to.
    document.addEventListener('paste', (e) => {
      if (this.current !== 'title' || e.target instanceof HTMLInputElement) return;
      const dare = decodeDare(e.clipboardData?.getData('text') ?? '');
      if (dare) this.cb.openDare(dare);
    });
    const ids: ScreenId[] = ['title', 'hangar', 'storm', 'house', 'trials', 'trialend', 'dare', 'workshop', 'records', 'settings', 'log', 'transmission', 'crawl', 'lobby', 'levelup', 'pause', 'victory', 'results', 'reel', 'photo', 'postcard', 'party', 'board', 'return', 'captains', 'pass'];
    for (const id of ids) {
      const s = el(`<section class="screen" id="screen-${id}" hidden></section>`);
      this.screens.set(id, s);
      root.appendChild(s);
    }
    this.pauseBtn = el<HTMLButtonElement>('<button class="btn btn-sm" id="pause-btn" aria-label="Pause" hidden>❚❚</button>');
    this.pauseBtn.addEventListener('click', () => this.cb.pause());
    document.body.appendChild(this.pauseBtn);
    this.topbar = el('<div class="topbar" hidden></div>');
    document.body.appendChild(this.topbar);
    this.toasts = document.getElementById('toasts')!;
    this.announcements = el('<div id="sr-announce" class="sr-only" role="status" aria-live="polite"></div>');
    document.body.appendChild(this.announcements);
    this.tutorialEl = document.getElementById('tutorial')!;

    // Sound on hover/click for every button.
    root.addEventListener('pointerover', (e) => {
      const t = (e.target as HTMLElement).closest('button');
      if (t && !(t as HTMLButtonElement).disabled) this.cb.sfx.hover();
    });
    root.addEventListener('focusin', (e) => {
      const target = e.target as HTMLElement;
      if (target.matches('button')) this.cb.sfx.hover();
      // Keep the setting's label and focus ring visible, including fractional
      // layout/scroll rounding on mobile browsers.
      if (this.current === 'settings' && target.matches(':focus-visible')) target.closest('.setting')?.scrollIntoView({ block: 'nearest' });
    });

    window.addEventListener('keydown', (e) => this.onKey(e));
    // Space is the dash key: on screens that appear mid-action it must never activate a button.
    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space' && (this.current === 'levelup' || this.current === 'results' || this.current === 'trialend' || this.current === 'lobby')) e.preventDefault();
    });
  }

  // ───────────────────────── plumbing ─────────────────────────

  private show(id: ScreenId | 'hud'): void {
    if (this.current === 'log' && id !== 'log') this.cb.quiet();
    this.deafen();
    for (const [sid, s] of this.screens) s.hidden = sid !== id;
    if (this.current !== id) this.shownAt = performance.now();
    this.current = id;
    if (id !== 'levelup') this.pickDevice = null;
    if (id !== 'pause') this.pauseGrace = 0;
    document.body.classList.toggle('in-run', id === 'hud');
    if (this.toastsWait()) this.holdToasts();
    else this.releaseToasts();
    this.pauseBtn.hidden = id !== 'hud';
    this.tutorialEl.style.visibility = id === 'hud' && !this.chasing ? 'visible' : 'hidden';
    this.onShow();
    this.topbar.hidden = !(id === 'title' || id === 'hangar' || id === 'storm' || id === 'house' || id === 'trials' || id === 'workshop' || id === 'records' || id === 'log');
  }

  private screen(id: ScreenId): HTMLElement {
    return this.screens.get(id)!;
  }

  private focusFirst(id: ScreenId, selector?: string): void {
    const s = this.screen(id);
    const was = document.activeElement;
    requestAnimationFrame(() => {
      // A player who already moved the focus keeps it.
      const now = document.activeElement;
      if (now !== was && s.contains(now)) return;
      const target = selector ? s.querySelector<HTMLElement>(selector) : focusables(s)[0];
      target?.focus({ preventScroll: true });
    });
  }

  private bind(root: HTMLElement, sel: string, fn: (el: HTMLElement) => void): void {
    root.querySelectorAll<HTMLElement>(sel).forEach((b) =>
      b.addEventListener('click', () => {
        this.cb.sfx.click();
        fn(b);
      }),
    );
  }

  showHud(): void {
    this.show('hud');
    (document.activeElement as HTMLElement | null)?.blur?.();
  }

  /** Where the pause button goes, in CSS pixels; null = its own corner. */
  placePause(at: { x: number; y: number } | null): void {
    Object.assign(this.pauseBtn.style, at ? { left: `${at.x - 20}px`, top: `${at.y - 20}px`, right: 'auto' } : { left: '', top: '', right: '' });
  }

  hideAll(): void {
    this.show('hud');
    this.pauseBtn.hidden = true;
  }

  /**
   * True right after a screen that pops up during play appears, so a held or
   * mashed key/button cannot pick a card or skip the results by accident.
   */
  private inGrace(): boolean {
    const grace = this.current === 'levelup' ? this.pickGrace : this.current === 'results' ? 900 : this.current === 'trialend' ? 450 : this.current === 'postcard' || this.current === 'return' ? 500 : this.current === 'board' || this.current === 'pass' ? this.boardGrace : this.current === 'pause' ? this.pauseGrace : 0;
    return performance.now() - this.shownAt < grace;
  }

  /** Whether Back has something to go back from here. A pause is as good as goodbye: the run waits (*Finish later*). */
  get holdsBack(): boolean {
    return this.current !== 'title' && this.current !== 'pause';
  }

  /** The phone's Back gesture and the browser's Back button: what Escape does. False if the page may be left. */
  goBack(): boolean {
    if (!this.holdsBack) return false;
    if (this.current === 'hud') this.cb.pause();
    else if (this.current !== 'results') (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true }));
    else if (!this.inGrace()) this.cb.toTitle();
    return true;
  }

  private onKey(e: KeyboardEvent): void {
    const id = this.current;
    if (id === 'hud' || id === 'crawl') return;
    // Slot-routed screens: Input sends each device's own keys through the app (menuAction).
    if (id === 'lobby') {
      if (e.code === 'Escape' && !e.repeat) {
        e.preventDefault();
        this.cb.toTitle();
      }
      return;
    }
    if (id === 'levelup' && this.pickDevice !== null) return;
    const s = this.screen(id as ScreenId);
    if (id === 'transmission' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.isComposing && (/^[a-z]$/i.test(e.key) || e.code === 'Backspace')) {
      e.preventDefault();
      if (!e.repeat) {
        const selector = e.code === 'Backspace' ? '[data-signal="undo"]' : `[data-letter="${e.key.toUpperCase()}"]`;
        s.querySelector<HTMLButtonElement>(selector)?.click();
      }
      return;
    }
    // At the film and the camera the first keyboard pilot's E is an Enter too, though the browser does not know it.
    const ofE = this.coopMenus && e.code === 'KeyE' && (id === 'reel' || id === 'photo');
    if (ofE && s.contains(document.activeElement)) {
      if (!e.repeat) (document.activeElement as HTMLElement).click();
      return;
    }
    const activates = ofE || e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space';
    if (id === 'reel') {
      const by = activates || e.code === 'ArrowRight' || (this.coopMenus && e.code === 'KeyD') ? 1 : e.code === 'ArrowLeft' || (this.coopMenus && e.code === 'KeyA') ? -1 : 0;
      // Enter on a button that has the focus is that button's.
      if (activates && s.contains(document.activeElement)) return;
      if (by) e.preventDefault();
      if (by && !e.repeat) this.cb.cutReel(by);
      else if (e.code === 'Escape' && !e.repeat) this.cb.closeReel();
      return;
    }
    if (id === 'photo') {
      if (activates && document.activeElement?.matches('[data-act="photo-close"]')) return;
      if (activates) e.preventDefault();
      if (activates && !e.repeat) this.cb.snap();
      else if (e.code === 'Escape' && !e.repeat) this.cb.closePhoto();
      return;
    }
    if ((id === 'levelup' || id === 'results' || id === 'trialend') && (e.code === 'Space' || (activates && (e.repeat || this.inGrace())))) {
      e.preventDefault();
      return;
    }
    if ((id === 'pause' || id === 'board' || id === 'pass' || id === 'postcard' || id === 'return') && activates && this.inGrace()) {
      e.preventDefault();
      return;
    }
    if (e.repeat && (activates || e.code.startsWith('Digit') || e.code.startsWith('Numpad'))) {
      e.preventDefault();
      return;
    }
    if (e.code === 'ArrowDown' || e.code === 'ArrowUp' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' && ['range', 'text'].includes((document.activeElement as HTMLInputElement).type) && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) return;
      e.preventDefault();
      const dx = e.code === 'ArrowLeft' ? -1 : e.code === 'ArrowRight' ? 1 : 0;
      const dy = e.code === 'ArrowUp' ? -1 : e.code === 'ArrowDown' ? 1 : 0;
      moveFocus(s, dx, dy);
      return;
    }
    if (this.coopMenus && (id === 'pause' || id === 'victory' || id === 'results' || id === 'postcard' || id === 'board')) {
      // Co-op menus: kbA steers focus with WASD and activates with E (kbB has arrows + Enter).
      const v = ({ KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] } as Record<string, [number, number]>)[e.code];
      if (v) {
        e.preventDefault();
        moveFocus(s, v[0], v[1]);
        return;
      }
      if (e.code === 'KeyE') {
        e.preventDefault();
        if (e.repeat || this.inGrace()) return;
        const a = document.activeElement as HTMLElement | null;
        if (a && s.contains(a)) a.click();
        else focusables(s)[0]?.focus();
        return;
      }
    }
    if (id === 'levelup') {
      if (this.inGrace()) return;
      const n = ['Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3'].indexOf(e.code);
      if (n >= 0) {
        e.preventDefault();
        this.cb.pick(n % 3);
        return;
      }
      if (e.code === 'KeyR') {
        e.preventDefault();
        this.cb.reroll();
      } else if (e.code === 'KeyX' || e.code === 'Delete') {
        e.preventDefault();
        this.cb.toss();
      } else if (e.code === 'Escape' && s.classList.contains('tossing')) this.cb.toss();
      return;
    }
    if (e.code === 'KeyR' && (id === 'trialend' || id === 'pause') && !this.inGrace()) {
      const again = s.querySelector<HTMLButtonElement>('[data-act="retry"]');
      if (again) {
        e.preventDefault();
        if (!e.repeat) again.click();
        return;
      }
    }
    if (e.code === 'Escape' || (e.code === 'KeyP' && id === 'pause')) {
      if (id === 'transmission') { e.preventDefault(); this.closeTransmission(); return; }
      if (id === 'pause') this.cb.resume();
      else if (id === 'return') this.cb.carryOn(false);
      else if (id === 'postcard') this.leaveCard();
      else if (id === 'settings') this.back();
      else if (id === 'log' && this.closeLogReader()) return;
      else if (id === 'trialend') this.cb.openTrials();
      else if (id === 'board') this.cb.openParty();
      else if (id === 'hangar' || id === 'storm' || id === 'house' || id === 'trials' || id === 'dare' || id === 'workshop' || id === 'records' || id === 'log' || id === 'party' || id === 'captains') this.cb.toTitle();
      else if (id === 'pass') this.leavePass();
      return;
    }
    if (id === 'title' && (e.code === 'Enter' || e.code === 'Space') && document.activeElement === document.body) {
      e.preventDefault();
      ($(s, '.btn-primary') as HTMLElement).click();
      return;
    }
    if (id === 'results' && e.code === 'Enter' && document.activeElement === document.body) {
      e.preventDefault();
      // Whatever was flown, the button knows how to fly it again.
      ($(s, '[data-act="again"]') as HTMLElement).click();
    }
  }

  /**
   * Co-op level-up: a menu action from one device (routed by Input). Only the
   * current picker's device may steer, pick or reroll; mouse/touch clicks are
   * handled by the buttons themselves and always accepted.
   */
  menuAction(slot: InputSlot, action: MenuAction): void {
    if (this.current !== 'levelup' || this.pickDevice === null || !this.pickSlots.includes(slot)) return;
    const s = this.screen('levelup');
    if (action === 'left' || action === 'right' || action === 'up' || action === 'down') {
      const dx = action === 'left' ? -1 : action === 'right' ? 1 : 0;
      const dy = action === 'up' ? -1 : action === 'down' ? 1 : 0;
      moveFocus(s, dx, dy);
      return;
    }
    if (this.inGrace()) return;
    if (action === 'reroll') {
      this.cb.reroll(slot);
    } else if (action === 'toss') {
      this.cb.toss(slot);
    } else if (action === 'pick0' || action === 'pick1' || action === 'pick2') {
      this.cb.pick(Number(action.slice(4)), slot);
    } else if (action === 'confirm') {
      const a = document.activeElement as HTMLElement | null;
      const i = a && s.contains(a) ? a.dataset.pick : undefined;
      if (i !== undefined) this.cb.pick(Number(i), slot);
      else if (a?.dataset.act === 'reroll') this.cb.reroll(slot);
      else if (a?.dataset.act === 'toss') this.cb.toss(slot);
      else if (a?.hasAttribute('data-evolution-toggle')) a.click();
      else s.querySelector<HTMLElement>('[data-pick="0"]')?.focus({ preventScroll: true });
    }
  }

  /** Gamepad navigation for menus. */
  padNav(nav: { up: boolean; down: boolean; left: boolean; right: boolean; confirm: boolean; back: boolean; alt: boolean; alt2?: boolean }): void {
    const id = this.current;
    if (id === 'hud') return;
    if (id === 'crawl') {
      if (nav.confirm || nav.back) this.crawl?.skip();
      return;
    }
    if (id === 'reel') {
      if (nav.back) this.cb.closeReel();
      else if (nav.confirm || nav.right) this.cb.cutReel(1);
      else if (nav.left) this.cb.cutReel(-1);
      return;
    }
    if (id === 'photo') {
      if (nav.back) this.cb.closePhoto();
      else if (nav.confirm) this.cb.snap();
      return;
    }
    const s = this.screen(id as ScreenId);
    if (nav.up) moveFocus(s, 0, -1);
    if (nav.down) moveFocus(s, 0, 1);
    if (nav.left) moveFocus(s, -1, 0);
    if (nav.right) moveFocus(s, 1, 0);
    if (nav.confirm && !this.inGrace()) {
      const a = document.activeElement as HTMLElement | null;
      if (a && s.contains(a)) a.click();
      else focusables(s)[0]?.focus();
    }
    if (nav.alt && id === 'levelup') this.cb.reroll();
    if (nav.alt2 && id === 'levelup') this.cb.toss();
    if (nav.back && !this.inGrace()) {
      if (id === 'transmission') { this.closeTransmission(); return; }
      if (id === 'pause') this.cb.resume();
      else if (id === 'return') this.cb.carryOn(false);
      else if (id === 'postcard') this.leaveCard();
      else if (id === 'settings') this.back();
      else if (id === 'log' && this.closeLogReader()) return;
      else if (id === 'trialend') this.cb.openTrials();
      else if (id === 'board') this.cb.openParty();
      else if (id === 'hangar' || id === 'storm' || id === 'house' || id === 'trials' || id === 'dare' || id === 'workshop' || id === 'records' || id === 'log' || id === 'party' || id === 'captains') this.cb.toTitle();
      else if (id === 'pass') this.leavePass();
    }
  }

  /** Times the bridge has been looked at, so that somebody else says hello. */
  private visits = 0;

  private back(): void {
    if (this.settingsReturn === 'pause') this.show('pause');
    else this.cb.toTitle();
  }

  announce(text: string): void {
    const line = document.createElement('p');
    line.textContent = text;
    this.announcements.appendChild(line);
    while (this.announcements.children.length > 4) this.announcements.firstElementChild?.remove();
  }

  /** Toasts cover neither the upgrade cards nor a line of advice: new ones wait, and unread ones come back after. */
  private heldToasts: [text: string, icon: string, gold: boolean][] = [];
  private toastTimer = 0;
  private chasing = false;
  private liveToasts: { el: HTMLElement; at: number; urgent: boolean; args: [string, string, boolean] }[] = [];

  /** Two at a time while flying: a taller stack reaches the ship on a phone held upright. The older one goes once it could be read. */
  private roomForToast(): boolean {
    if (this.current !== 'hud' || this.toasts.children.length < 2) return true;
    const oldest = this.liveToasts.find((t) => t.el.isConnected);
    const left = oldest ? oldest.at + TOAST_READ_MS - performance.now() : 0;
    if (left <= 0) {
      this.toasts.firstElementChild!.remove();
      return true;
    }
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      if (!this.toastsWait()) this.releaseToasts();
    }, left);
    return false;
  }

  private toastsWait(): boolean {
    return this.chasing || this.current === 'levelup' || (this.current === 'hud' && !this.tutorialEl.hidden);
  }

  /** The engine is overboard: advice steps aside and news waits until it is over. */
  chase(on: boolean): void {
    if (this.chasing === on) return;
    this.chasing = on;
    this.tutorialEl.style.visibility = this.current === 'hud' && !on ? 'visible' : 'hidden';
    if (on) this.holdToasts();
    else if (!this.toastsWait()) this.releaseToasts();
  }

  private releaseToasts(): void {
    for (const t of this.heldToasts.splice(0)) this.toast(...t);
  }

  private holdToasts(): void {
    const now = performance.now();
    this.liveToasts = this.liveToasts.filter((t) => {
      if (t.urgent) return true;
      if (t.el.isConnected && now - t.at < TOAST_READ_MS) this.heldToasts.push(t.args);
      t.el.remove();
      return false;
    });
  }

  /** `urgent` toasts show at once, whatever is open. */
  toast(text: string, icon = '◆', gold = false, urgent = false): void {
    if (!urgent && (this.toastsWait() || !this.roomForToast())) {
      this.heldToasts.push([text, icon, gold]);
      return;
    }
    const t = el(`<div class="toast${gold ? ' gold' : ''}"><span class="t-icon">${esc(icon)}</span><span>${esc(text)}</span></div>`);
    this.toasts.appendChild(t);
    while (this.toasts.children.length > 4) this.toasts.firstElementChild?.remove();
    this.liveToasts = this.liveToasts.filter((x) => x.el.isConnected);
    this.liveToasts.push({ el: t, at: performance.now(), urgent, args: [text, icon, gold] });
    window.setTimeout(() => t.remove(), 3700);
  }

  tutorial(text: string | null, sub = ''): void {
    if (!text) {
      this.tutorialEl.hidden = true;
      if (!this.toastsWait()) this.releaseToasts();
      return;
    }
    this.tutorialEl.innerHTML = `${esc(text)}${sub ? `<small>${esc(sub)}</small>` : ''}`;
    this.tutorialEl.hidden = false;
    if (this.toastsWait()) this.holdToasts();
  }

  private renderTopbar(save: SaveData): void {
    this.topbar.innerHTML = `<span class="cores">${formatNumber(save.cores)}</span>`;
  }

  // ───────────────────────── Title ─────────────────────────

  /** `coopAvailable`: show the Co-op button (keyboard/mouse or a gamepad; hidden on touch-only devices). */
  showTitle(save: SaveData, daily: DailyInfo, touch: boolean, coopAvailable = false, kept: KeptRun | null = null): void {
    const s = this.screen('title');
    this.coopAvailable = coopAvailable;
    const streak = currentStreak(save);
    const played = playedDailyToday(save);
    const need = rankXpNeeded(save.rank);
    const affordable = affordableUpgrades(save);
    const ship = SHIPS[save.ship];
    const best = save.stats.bestScore;
    const unread = unseenLogCount(save);
    const logCount = save.story?.logUnlocked.length ?? 0;
    const missions = save.missions
      .map((m) => {
        const def = missionDef(m.def);
        const k = Math.min(1, m.progress / m.target);
        const prog = def?.scope === 'run' ? `Best ${formatNumber(m.progress)} / ${formatNumber(m.target)}` : `${formatNumber(m.progress)} / ${formatNumber(m.target)}`;
        return `<div class="mission${m.done ? ' done' : ''}">
          <span class="m-text">${esc(missionText(m))}</span><span class="m-reward">+${missionReward(m.tier)} ◈</span>
          <div class="meter"><i style="width:${(k * 100).toFixed(1)}%"></i></div>
          <span class="m-prog">${prog}</span>
        </div>`;
      })
      .join('');
    const door = (id: DoorId, name: string, meta: string, cls = ''): string =>
      doorOpen(save, id) ? `<button class="btn ${cls}" data-act="${id}"><span>${name}</span><span class="meta">${meta}</span></button>` : '';

    s.className = 'screen scrim';
    s.innerHTML = `
      <div class="title-left">
        <div class="title-head">
          <h1 class="logo"><span>ALLIED BEACON FLEET</span>SHARD<br/>STORM</h1>
          ${save.crew.length > 0 ? `<button class="btn btn-sm who-chip" style="--cc:${PLAYER_COLORS[save.captain.seat]}" data-act="captains"><span><b><i aria-hidden="true">${PLAYER_MARKS[save.captain.seat]}</i> ${esc(nameOf(save))}</b><small>Not you?</small></span></button>` : save.stats.runs > 0 ? '<button class="btn btn-sm who-chip" data-act="captains">Captains</button>' : ''}
        </div>
        ${kept ? '' : `<p class="tagline">One small starship against a crystal armada, led by an overlord who writes poetry. Your guns fire on their own: steer, dash, chain the combo and hold the line for 10:00.</p>`}
        ${
          kept
            ? `<button class="btn btn-primary" data-act="carry"><span>Carry on<small>${esc(keptLine(kept))}</small></span> <span class="key">${touch ? 'TAP' : 'ENTER'}</span></button>`
            : `<button class="btn btn-primary" data-act="play"><span>Play${[save.storm.level > 0 ? `Storm Level ${save.storm.level}` : '', bellCall(save)].filter(Boolean).map((t) => `<small>${esc(t)}</small>`).join('')}</span> <span class="key">${touch ? 'TAP' : 'ENTER'}</span></button>`
        }
        <div class="menu-grid">
          ${kept ? `<button class="btn${doorOpen(save, 'break') ? '' : ' wide'}" data-act="play"><span>New run</span><span class="meta">${save.storm.level > 0 ? `Storm Level ${save.storm.level}` : ''}</span></button>` : ''}
          ${door('break', 'Coffee Break', kept ? '' : breakMeta(save), kept ? 'btn-break' : 'btn-break wide')}
          ${door('daily', 'Daily Run', `${esc(daily.modifier.name)} · ${played ? `best ${formatNumber(save.daily.best[daily.date] ?? 0)}` : `+${dailyBonus(streak + 1)} ◈`}${streak > 0 ? ` · <span class="streak">🔥 ${streak}</span>` : ''}`, 'btn-gold wide')}
          ${
            coopAvailable
              ? `<button class="btn btn-coop${doorOpen(save, 'party') ? '' : ' wide'}" data-act="coop"><span class="label">Co-op<span class="marks" aria-hidden="true">▲●■◆</span></span><span class="meta">${save.coop.runs > 0 ? `${formatNumber(save.coop.runs)} squad ${save.coop.runs === 1 ? 'run' : 'runs'}` : doorOpen(save, 'party') ? '' : '2–4 captains · one screen'}</span></button>`
              : ''
          }
          ${door('party', 'Party Games', partyMeta(save), coopAvailable ? 'btn-party' : 'btn-party wide')}
          ${door('hangar', 'Hangar', esc(ship.name))}
          ${door('workshop', 'Workshop', affordable > 0 ? `<span class="badge">${affordable} READY</span>` : `◈ ${formatNumber(save.cores)}`)}
          <button class="btn" data-act="log"><span>Ship's Log</span><span class="meta">${unread > 0 ? `<span class="badge badge-ice">${unread} NEW</span>` : `${logCount}/${STORY.logbook.length}`}</span></button>
          ${door('records', 'Records', `${Object.keys(save.achievements).length}/${ACHIEVEMENTS.length}`)}
          ${door('storm', 'Storm Level', stormMeta(save))}
          ${door('trials', 'Trials', trialsMeta(save))}
          ${door('house', 'House Rules', houseMeta(save))}
          <button class="btn" data-act="settings"><span>Settings</span><span class="meta"></span></button>
          ${this.desktop ? '<button class="btn wide" data-act="quit"><span>Quit to desktop</span><span class="meta"></span></button>' : ''}
        </div>
        <p class="hint">${touch ? 'Drag to move · tap DASH, or lift your thumb and flick, to dash · tap the gold ring for your ultimate' : esc(`${hintSteer(save.settings.keys).join(' / ')} · ${hintKey(save.settings.keys, 'dash')} to dash · ${hintKey(save.settings.keys, 'ult')} for your ultimate`)}</p>
      </div>
      <div class="title-right" ${save.stats.runs > 0 ? '' : 'hidden'}>
        ${save.transmission?.unlocked ? `<button class="btn" data-act="transmission">Transmission <span class="meta">${save.transmission.solved || save.transmission.revealed ? 'READ' : 'DECODE · OPTIONAL'}</span></button>` : ''}
        <div class="panel">
          <div class="rank-row"><span class="eyebrow">Rank</span><span class="dim num">${formatNumber(save.rankXp)} / ${formatNumber(need)} XP</span></div>
          <div class="rank-row"><span class="rank-num">${save.rank}</span><span class="dim">${best > 0 ? `Best score <b class="num">${formatNumber(best)}</b>` : 'No runs yet'}</span></div>
          <div class="meter" style="--c: var(--violet)"><i style="width:${((save.rankXp / need) * 100).toFixed(1)}%"></i></div>
          ${boardGoal(save)}
        </div>
        <div class="panel">
          <div class="rank-row"><h3>Missions</h3><span class="eyebrow">${save.missionsCompleted} done</span></div>
          ${missions || '<p class="dim">Missions appear after your first run.</p>'}
        </div>
      </div>`;
    if (kept) this.bind(s, '[data-act="carry"]', () => this.cb.carryOn(true));
    this.bind(s, '[data-act="play"]', () => this.cb.play(false));
    this.bind(s, '[data-act="daily"]', () => this.cb.play(true));
    this.bind(s, '[data-act="break"]', () => this.cb.flyShape('coffee'));
    this.bind(s, '[data-act="coop"]', () => this.cb.openCoop());
    this.bind(s, '[data-act="hangar"]', () => this.showHangar(save));
    this.bind(s, '[data-act="storm"]', () => this.showStorm(save));
    this.bind(s, '[data-act="trials"]', () => this.showTrials(save));
    this.bind(s, '[data-act="house"]', () => this.showHouse(save));
    this.bind(s, '[data-act="party"]', () => this.cb.openParty());
    this.bind(s, '[data-act="workshop"]', () => this.showWorkshop(save));
    this.bind(s, '[data-act="records"]', () => this.showRecords(save));
    this.bind(s, '[data-act="log"]', () => this.showLog(save));
    this.bind(s, '[data-act="transmission"]', () => this.showTransmission(save));
    this.bind(s, '[data-act="settings"]', () => this.showSettings(save, 'title'));
    this.bind(s, '[data-act="captains"]', () => this.showCaptains(save));
    this.bind(s, '[data-act="quit"]', () => this.desktop?.quit());
    this.renderTopbar(save);
    this.show('title');
    this.focusFirst('title', kept ? '[data-act="carry"]' : '[data-act="play"]');
  }

  // ───────────────────────── Trials ─────────────────────────

  showTrials(save: SaveData): void {
    const s = this.screen('trials');
    s.className = 'screen scrim-heavy';
    s.innerHTML = `<div class="sub">
      <div class="sub-head"><div><div class="eyebrow">${medalCount(save)} of ${MAX_MEDALS} medals</div><h2>Trials</h2></div><button class="btn btn-sm" data-act="back">Back <span class="key">ESC</span></button></div>
      ${daresHtml(save)}
      ${rowCard(save)}
      ${trialsHtml(save)}
    </div>`;
    this.bind(s, '[data-act="back"]', () => this.cb.toTitle());
    this.bind(s, '[data-act="row"]', () => this.cb.flyShape('row'));
    this.bind(s, '[data-trial]', (b) => this.cb.startTrial(b.dataset.trial as TrialId));
    this.bind(s, '[data-dare]', (b) => this.cb.openDare(decodeDare(save.dares[Number(b.dataset.dare)]!.code)!));
    const paste = $(s, '[data-dare-paste]') as HTMLInputElement;
    paste.addEventListener('input', () => {
      const dare = decodeDare(paste.value);
      if (dare) this.cb.openDare(dare);
      else $(s, '[data-dare-bad]').textContent = paste.value.trim() ? 'There is no dare in that. Copy the whole message and try again.' : '';
    });
    this.renderTopbar(save);
    this.show('trials');
    s.scrollTop = 0;
    this.focusFirst('trials', '[data-trial]');
  }

  showDare(dare: Dare, rec: DareRecord, touch: boolean): void {
    const s = this.screen('dare');
    s.className = 'screen modal scrim-heavy';
    s.innerHTML = dareHtml(dare, rec, touch);
    $(s, '[data-dare-ship]').appendChild(this.shipArt(dare.ship, paintOf(dare.ship, 'stock').color));
    this.bind(s, '[data-act="accept"]', () => this.cb.flyDare(dare));
    this.bind(s, '[data-act="later"]', () => this.cb.toTitle());
    this.show('dare');
    this.focusFirst('dare', '[data-act="accept"]');
  }

  /** `answer`: the message that dares them back, if the run was worth one. */
  showDareEnd(r: DareSummary, answer: string | null, moments: readonly Moment[], touch: boolean): void {
    const s = this.screen('trialend');
    s.className = 'screen modal scrim-heavy';
    s.innerHTML = dareEndHtml(r, !!answer, touch, reelBoxHtml(moments, true));
    this.bindReel('trialend');
    this.bind(s, '[data-act="retry"]', () => this.cb.flyDare(r.dare));
    this.bind(s, '[data-act="dare-back"]', (b) => void this.sendDare(answer!, b));
    this.bind(s, '[data-act="list"]', () => this.cb.openTrials());
    this.show('trialend');
    this.focusFirst('trialend', '.btn-primary');
    if (r.beaten) this.cb.sfx.fanfare();
  }

  showTrialEnd(r: TrialSummary, save: SaveData, moments: readonly Moment[], touch: boolean): void {
    const s = this.screen('trialend');
    s.className = 'screen modal scrim-heavy';
    s.innerHTML = trialEndHtml(r, save, touch, reelBoxHtml(moments, true));
    this.bindReel('trialend');
    this.bind(s, '[data-act="retry"]', () => this.cb.startTrial(r.id));
    this.bind(s, '[data-act="next"]', (b) => this.cb.startTrial(b.dataset.next as TrialId));
    this.bind(s, '[data-act="list"]', () => this.cb.openTrials());
    this.show('trialend');
    this.focusFirst('trialend', '[data-act="retry"]');
    if (r.gained.length > 0) this.cb.sfx.fanfare();
    for (const a of r.achievements) this.toast(`Achievement: ${a.name}`, '★', true);
  }

  // ───────────────────────── Storm Levels ─────────────────────────

  showStorm(save: SaveData, redraw = false): void {
    const s = this.screen('storm');
    s.className = 'screen scrim-heavy';
    s.innerHTML = `<div class="sub">
      <div class="sub-head"><div><div class="eyebrow">Choose your weather</div><h2>Storm Level</h2></div><button class="btn btn-sm" data-act="back">Back <span class="key">ESC</span></button></div>
      ${stormHtml(save)}
    </div>`;
    this.bind(s, '[data-act="back"]', () => this.cb.toTitle());
    this.bind(s, '[data-act="launch"]', () => this.cb.play(false));
    this.bind(s, '[data-storm]', (b) => {
      this.cb.setStorm(Number(b.dataset.storm));
      const top = s.scrollTop;
      this.showStorm(save, true);
      s.scrollTop = top;
    });
    this.renderTopbar(save);
    this.show('storm');
    this.focusFirst('storm', `[data-storm="${save.storm.level}"]`);
    if (!redraw) s.querySelector(`[data-storm="${save.storm.level}"]`)?.scrollIntoView({ block: 'nearest' });
  }

  // ───────────────────────── House rules ─────────────────────────

  /** `focus`: what to come back to after a change; `dealt`: the mix was just drawn. */
  showHouse(save: SaveData, focus = '[data-act="surprise"]', dealt = false): void {
    const s = this.screen('house');
    const top = this.current === 'house' ? s.scrollTop : 0;
    s.className = 'screen scrim-heavy';
    s.innerHTML = `<div class="sub">
      <div class="sub-head"><div><div class="eyebrow">Just for fun</div><h2>House Rules</h2></div><button class="btn btn-sm" data-act="back">Back <span class="key">ESC</span></button></div>
      ${houseHtml(save, this.coopAvailable, dealt)}
    </div>`;
    const change = (what: RuleId | 'surprise' | null, back: string) => {
      this.cb.setHouse(what);
      this.showHouse(save, back, what === 'surprise');
    };
    this.bind(s, '[data-act="back"]', () => this.cb.toTitle());
    this.bind(s, '[data-act="surprise"]', () => change('surprise', '[data-act="surprise"]'));
    this.bind(s, '[data-act="clear"]', () => change(null, '[data-act="surprise"]'));
    this.bind(s, '[data-act="fly"]', () => this.cb.flyHouse(false));
    this.bind(s, '[data-act="fly-coop"]', () => this.cb.flyHouse(true));
    this.bind(s, '[data-rule]', (b) => change(b.dataset.rule as RuleId, `[data-rule="${b.dataset.rule}"]`));
    this.renderTopbar(save);
    this.show('house');
    s.scrollTop = top;
    this.focusFirst('house', focus);
  }

  // ───────────────────────── Party games ─────────────────────────

  showParty(save: SaveData, touch: boolean, focus = '[data-act="fly"]'): void {
    const s = this.screen('party');
    const top = this.current === 'party' ? s.scrollTop : 0;
    s.className = 'screen scrim-heavy';
    s.innerHTML = `<div class="sub">
      <div class="sub-head"><div><div class="eyebrow">Six small games, one ring</div><h2>Party Games</h2></div><button class="btn btn-sm" data-act="back">Back <span class="key">ESC</span></button></div>
      ${partyHtml(save, this.coopAvailable, touch)}
    </div>`;
    const change = (what: PartyId | number, back: string) => {
      this.cb.setParty(what);
      this.showParty(save, touch, back);
    };
    this.bind(s, '[data-act="back"]', () => this.cb.toTitle());
    this.bind(s, '[data-act="fly"]', () => this.cb.flyParty(false));
    this.bind(s, '[data-act="gather"]', () => this.cb.flyParty(true));
    this.bind(s, '[data-act="pass"]', () => this.cb.openPass());
    this.bind(s, '[data-act="across"]', (b) => this.cb.flyAcross(!!b.dataset.crew));
    this.bind(s, '[data-game]', (b) => change(b.dataset.game as PartyId, `[data-game="${b.dataset.game}"]`));
    this.bind(s, '[data-level]', (b) => change(Number(b.dataset.level), `[data-level="${b.dataset.level}"]`));
    this.renderTopbar(save);
    this.show('party');
    s.scrollTop = top;
    this.focusFirst('party', focus);
  }

  /** The stars after a round, or the podium once somebody has them all. */
  showBoard(b: PartyBoard, touch: boolean): void {
    const s = this.screen('board'), { match } = b.night;
    s.className = 'screen modal scrim';
    this.coopMenus = true;
    this.boardGrace = match.over ? 900 : 600;
    s.innerHTML = match.over ? podiumHtml(b, touch) : roundHtml(b, touch);
    s.querySelectorAll<HTMLElement>('[data-art]').forEach((n) => {
      const pid = Number(n.dataset.art);
      n.appendChild(this.shipArt(match.seats[pid]!.ship, pilotColor(pid)));
    });
    const go = (fn: () => void) => () => { if (!this.inGrace()) fn(); };
    this.bind(s, '[data-act="next"], [data-act="rematch"]', go(() => this.cb.nextRound()));
    this.bind(s, '[data-act="leave"]', go(() => this.cb.openParty()));
    this.bind(s, '[data-act="title"]', go(() => this.cb.toTitle()));
    this.show('board');
    this.focusFirst('board', '.btn-primary');
    this.announce(s.querySelector('h2')!.textContent!);
    for (const a of b.achievements) this.toast(`Achievement: ${a.name}`, '★', true);
  }

  /** Pass It On: names for the table, as many as there are people. */
  showPass(names: readonly string[], rounds: number, focus = '[type="submit"]'): void {
    const s = this.screen('pass'), top = this.current === 'pass' ? s.scrollTop : 0;
    s.className = 'screen scrim-heavy';
    this.boardGrace = 0;
    s.innerHTML = passSetupHtml(names, rounds);
    const read = (): string[] => [...s.querySelectorAll<HTMLInputElement>('.pass-names input')].map((i) => i.value);
    this.bind(s, '[data-act="back"]', () => this.cb.openParty());
    this.bind(s, '[data-act="more"]', () => {
      const more = seatNames([...read(), '']);
      this.showPass(more, rounds, `.pass-names li:nth-child(${more.length}) input`);
      s.querySelector<HTMLInputElement>('.pass-names li:last-child input')!.select();
    });
    this.bind(s, '[data-act="less"]', (b) => this.showPass(read().filter((_, i) => i !== Number(b.dataset.at)), rounds));
    this.bind(s, '[data-rounds]', (b) => this.showPass(read(), Number(b.dataset.rounds), `[data-rounds="${b.dataset.rounds}"]`));
    const form = $(s, '.pass-form') as HTMLFormElement;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      // Enter in a name goes on to the next one, and the last one starts.
      const boxes = [...s.querySelectorAll<HTMLInputElement>('.pass-names input')], at = boxes.indexOf(document.activeElement as HTMLInputElement);
      if (at >= 0 && at < boxes.length - 1) boxes[at + 1]!.select();
      else this.cb.startPass(seatNames(read()), rounds);
    });
    this.show('pass');
    s.scrollTop = top;
    this.focusFirst('pass', focus);
  }

  /** Between two turns: how the last one went, and who is next. `fresh`: the turn that has just ended. */
  showTurn(g: PassGame, fresh: Turn | null, talk: PassTalk | null, touch: boolean): void {
    const s = this.screen('pass');
    s.className = 'screen modal scrim';
    // The thumb that was just steering is still on its way.
    this.boardGrace = fresh ? 900 : 300;
    s.innerHTML = g.over ? passCupHtml(g, talk) : g.up === null ? passPickHtml(g, talk) : passHandHtml(g, fresh, talk, touch);
    const go = (fn: (b: HTMLElement) => void) => (b: HTMLElement) => { if (!this.inGrace()) fn(b); };
    this.bind(s, '[data-act="go"]', go(() => this.cb.flyTurn()));
    this.bind(s, '[data-game]', go((b) => this.cb.pickTurn(b.dataset.game as TrialId)));
    this.bind(s, '[data-act="again"]', go(() => this.cb.passAgain()));
    this.bind(s, '[data-act="table"]', go(() => this.cb.openPass()));
    this.bind(s, '[data-act="title"]', go(() => this.cb.toTitle()));
    // Everybody's game: it takes two presses to end it.
    this.bind(s, '[data-act="leave"]', go((b) => {
      if (b.dataset.sure) this.cb.openParty();
      else {
        b.dataset.sure = '1';
        b.textContent = 'Stop for everybody?';
        b.classList.add('btn-rose');
      }
    }));
    this.show('pass');
    // From one hand-over to the next it stays the same screen, but whoever tapped twice is still tapping.
    this.shownAt = performance.now();
    this.focusFirst('pass', '.btn-primary, [data-game]');
    this.announce([...s.querySelectorAll('h2, .pass-up b')].map((n) => n.textContent).join('. '));
  }

  private leavePass(): void {
    const s = this.screen('pass');
    const leave = s.querySelector<HTMLElement>('[data-act="leave"], [data-act="back"]');
    if (leave) leave.click();
    else this.cb.openParty();
  }

  /** How long until the next round starts by itself, 1 → 0. */
  boardTick(left: number): void {
    this.screen('board').querySelector<HTMLElement>('.party-go')?.style.setProperty('--k', left.toFixed(3));
  }

  // ───────────────────────── Hangar ─────────────────────────

  private shipArt(ship: ShipId, accent: string, locked = false): HTMLCanvasElement {
    const c = vesselIcon(this.vessels, ship, accent, 168, { locked });
    c.setAttribute('aria-hidden', 'true');
    return c;
  }

  /** `focus`: selector of the button that keeps the focus when the screen is only being redrawn. */
  showHangar(save: SaveData, launch = false, focus?: string): void {
    const s = this.screen('hangar');
    s.className = 'screen scrim-heavy';
    // Whatever is scratching at the door waits at the end of the row.
    const cards = [...SHIP_IDS].sort((a, b) => Number(!!SHIPS[a].secret) - Number(!!SHIPS[b].secret)).map((id) => {
      const def = SHIPS[id];
      const unlocked = isShipUnlocked(save, id);
      if (def.secret && !unlocked) return `<div class="panel card ship-card locked unknown" data-ship="${id}">
        <div class="ship-art">${pawSvg}</div>
        <div class="ship-class">Unregistered</div>
        <h3>???</h3>
        <p class="ship-blurb">Something is scratching at the hangar door. It has left prints all over the Ship's Log.</p>
        <div class="dim">🔒 ${esc(def.unlockText)} <span class="num">(${pawsFound(save)}/${PAWS.length})</span></div>
      </div>`;
      const ach = def.unlockAchievement ? achievementDef(def.unlockAchievement) : null;
      const prog = ach?.progress?.(save);
      const w = WEAPONS[def.weapon];
      const ult = ULTS[fittedUlt(save, id)];
      const v = STORY.vessels[id];
      const cap = characterById(STORY.pilots[id]);
      return `<div class="panel card ship-card${save.ship === id ? ' selected' : ''}${unlocked ? '' : ' locked'}" data-ship="${id}" style="--sc:${def.color}">
        <div class="ship-art" data-art="${id}"></div>
        <div class="ship-class">${esc(v.className)}</div>
        <div class="row"><h3 style="color:${def.color}">${esc(def.name)}</h3>${save.ship === id ? '<span class="badge badge-ice">SELECTED</span>' : ''}</div>
        ${cap ? `<div class="ship-captain">${portrait(cap, 'sm')}<span>${esc(cap.name)}</span></div>` : ''}
        <p class="ship-blurb">${esc(v.blurb)}</p>
        <div class="desc">${esc(def.trait)}<br/><span class="dim">Starts with <b style="color:${w.color}">${esc(w.name)}</b></span></div>
        <div class="desc ship-ult"><b>${ult.icon} ${esc(ult.name)}</b> ${esc(ult.text)}</div>
        ${
          unlocked
            ? `<button class="btn btn-sm" data-select="${id}" ${save.ship === id ? 'disabled' : ''}>${save.ship === id ? 'Selected' : 'Select'}</button>`
            : `<div class="dim">🔒 ${esc(def.unlockText)}${prog ? ` <span class="num">(${prog[0]}/${prog[1]})</span>` : ''}</div>`
        }
        ${unlocked ? masteryHtml(save, id) : ''}
      </div>`;
    }).join('');
    s.innerHTML = `<div class="sub">
      <div class="sub-head"><div><div class="eyebrow">Allied Beacon Fleet · Choose your ship</div><h2>Hangar</h2></div><button class="btn btn-sm" data-act="back">Back <span class="key">ESC</span></button></div>
      ${launch ? '<button class="btn btn-primary" data-act="launch">Launch solo · Normal run</button>' : ''}
      ${matesHtml(save)}
      <div class="grid-cards">${cards}</div>
      <p class="hint">${esc(lendHint)}</p>
    </div>`;
    paintMates(s, save);
    s.querySelectorAll<HTMLElement>('[data-art]').forEach((n) => {
      const id = n.dataset.art as ShipId;
      n.appendChild(this.shipArt(id, isShipUnlocked(save, id) ? paintOf(id, wornPaint(save, id)).color : '#4a4a66', !isShipUnlocked(save, id)));
    });
    this.bind(s, '[data-act="back"]', () => this.cb.toTitle());
    this.bind(s, '[data-act="launch"]', () => this.cb.play(false));
    // Swapping keeps the page where it is and the focus on the button just used.
    const swap = (sel: string, apply: () => void) => {
      const top = s.scrollTop;
      apply();
      this.showHangar(save, launch, sel);
      s.scrollTop = top;
    };
    this.bind(s, '[data-mate]', (b) => swap(`[data-mate="${b.dataset.mate}"]`, () => this.cb.setMate(save.mates.aboard === b.dataset.mate ? null : (b.dataset.mate as MateId))));
    this.bind(s, '[data-ult]', (b) => swap(`[data-ship="${b.dataset.ship}"] [data-ult="${b.dataset.ult}"]`, () => this.cb.fitUlt(b.dataset.ship as ShipId, b.dataset.ult as UltId)));
    this.bind(s, '[data-paint]', (b) => swap(`[data-ship="${b.dataset.ship}"] [data-paint="${b.dataset.paint}"]`, () => this.cb.setPaint(b.dataset.ship as ShipId, b.dataset.paint as PaintId)));
    this.bind(s, '[data-select]', (b) => {
      this.cb.selectShip(b.dataset.select as ShipId);
      this.showHangar(save, launch);
    });
    this.show('hangar');
    this.focusFirst('hangar', focus);
  }

  // ───────────────────────── Co-op lobby ─────────────────────────

  private lobbyView: LobbyView | null = null;

  /** Opens (or re-renders) the co-op lobby. */
  showLobby(view: LobbyView): void {
    this.lobbyView = view;
    const s = this.screen('lobby');
    // Somebody else pressed something while a name was being typed.
    const box = s.querySelector<HTMLInputElement>('.slot-name-box'), typing = box && { by: box.dataset.by, text: box.value };
    box?.removeAttribute('data-by');
    s.className = 'screen scrim-heavy';
    const { lobby } = view;
    const joinedDevices = new Set(lobby.joined().map((j) => j.device));
    const joinHints: string[] = [];
    if (!joinedDevices.has('kbA')) joinHints.push(`<li><span class="key">SPACE</span><span>Keyboard · WASD</span></li>`);
    if (!joinedDevices.has('kbB')) joinHints.push(`<li><span class="key">ENTER</span><span>Keyboard · Arrows</span></li>`);
    const freePads = view.pads.filter((i) => !joinedDevices.has(`pad${i}` as InputSlot));
    if (freePads.length > 0) for (const i of freePads) joinHints.push(`<li><span class="key">Ⓐ</span><span>Controller ${i + 1}</span></li>`);
    else if (view.pads.length === 0) joinHints.push(`<li><span class="key">Ⓐ</span><span>Any controller</span></li>`);
    let firstEmpty = true;
    const cards = lobby.slots
      .map((slot, i) => {
        const head = `<div class="slot-top"><span class="slot-id"><b>${pilotMark(i)}</b> ${esc(slot?.name ?? `P${i + 1}`)}</span>${slot ? `<span class="slot-dev">${esc(slot.device === 'bot' ? 'Bot pilot' : deviceLabels(slot.device, view.allowCtrl).name)}</span>` : ''}</div>`;
        if (!slot) {
          const hints = firstEmpty ? `<ul class="join-list">${joinHints.join('')}</ul>` : '';
          const body = firstEmpty ? '<div class="join-pulse">Press to join</div>' : '<div class="join-idle">Open slot</div>';
          firstEmpty = false;
          return `<div class="panel slot-card empty" style="--pc:${pilotColor(i)}" data-slot="${i}">${head}${body}${hints}</div>`;
        }
        const def = SHIPS[slot.ship];
        const vessel = STORY.vessels[slot.ship];
        const w = WEAPONS[def.weapon];
        const lab = slot.device === 'bot' ? null : deviceLabels(slot.device, view.allowCtrl);
        const confirmKey = slot.device === 'kbA' ? 'SPACE' : lab?.join ?? '';
        const canCycle = !slot.ready && slot.device !== 'bot';
        return `<div class="panel slot-card${slot.ready ? ' ready' : ''}" style="--pc:${pilotColor(i)}" data-slot="${i}">
          ${head}
          <div class="slot-art" data-art="${i}"></div>
          <div class="slot-ship">
            <button class="slot-arrow" data-lobby="left" aria-label="Previous ship" ${canCycle ? '' : 'disabled'}>◀</button>
            <div class="slot-name"><h3>${esc(def.name)}</h3><span>${esc(vessel.className)}</span></div>
            <button class="slot-arrow" data-lobby="right" aria-label="Next ship" ${canCycle ? '' : 'disabled'}>▶</button>
          </div>
          <div class="slot-desc">${lobby.party ? `<span class="dim">${esc(vessel.className)}. On the ring every ship flies the same.</span>` : `${esc(def.trait)} <span class="dim">Starts with <b style="color:${w.color}">${esc(w.name)}</b>. Ultimate: <b class="ult-ink">${esc(ULTS[view.ult(slot.ship)].name)}</b>.</span>`}</div>
          ${slot.device === 'bot' ? '' : `<button class="slot-help${slot.name ? ' on' : ''}" data-lobby="name" ${canCycle ? '' : 'disabled'}><span>Name</span>${lab && canCycle ? `<i>${esc(lab.rename)}</i>` : ''}<b>${esc(slot.name ?? `P${i + 1}`)}</b></button>
          <button class="slot-help${slot.assist ? ' on' : ''}" data-lobby="help" ${canCycle ? '' : 'disabled'}><span>Helping hand</span>${lab && canCycle ? `<i>${esc(lab.help)}</i>` : ''}<b>${ASSIST[slot.assist ?? 0]!.name}</b></button>`}
          ${
            slot.ready
              ? `<button class="btn btn-sm slot-ready is-ready" data-lobby="ready"><span>Ready ✓</span>${lab ? `<span class="key">${esc(lab.back)}<span class="k-word"> cancel</span></span>` : ''}</button>`
              : `<button class="btn btn-sm slot-ready" data-lobby="ready"><span>Ready up</span>${lab ? `<span class="key">${esc(confirmKey)}</span>` : ''}</button>`
          }
          <div class="slot-keys">${lab ? `<span><b>${esc(lab.cycle)}</b> ship<br><b>${esc(lab.dash)}</b> dash${lobby.party ? '' : ` · <b>${esc(lab.ult)}</b> ult`}</span>` : '<span>Flies itself</span>'}<button class="slot-leave" data-lobby="leave">${lab && !slot.ready ? `Leave · ${esc(lab.back)}` : 'Leave'}</button></div>
        </div>`;
      })
      .join('');
    const twists = view.house.filter((id) => !SHAPES.includes(id));
    const weather = twists.length > 0 ? ` · House rules: ${esc(ruleNames(twists))}` : view.storm > 0 && !lobby.shape ? ` · Storm Level ${view.storm}` : '';
    const lengthKeys = [...new Set(lobby.joined().flatMap((j) => (j.device === 'bot' ? [] : [deviceLabels(j.device).length])))].join(' · ');
    const length = (id: RuleId | null, name: string, meta: string): string =>
      `<button ${id ? `style="--c:${RULES[id].color}"` : ''} data-shape="${id ?? ''}" aria-pressed="${lobby.shape === id}"><b>${esc(name)}</b><span>${meta}</span></button>`;
    const seat = (crew: boolean, name: string, meta: string): string => `<button data-crew="${crew}" aria-pressed="${lobby.crew === crew}"><b>${name}</b><span>${meta}</span></button>`;
    const lengths = lobby.party
      ? `<div class="lobby-length" role="group" aria-label="Who takes the empty seats">${lengthKeys ? `<span class="key">${lengthKeys}</span>` : ''}${seat(true, 'With the crew', 'fills to 4')}${seat(false, 'Just us', '2–4')}</div>`
      : lobby.shapes.length > 0
      ? `<div class="lobby-length" role="group" aria-label="How long to fly">${lengthKeys ? `<span class="key">${lengthKeys}</span>` : ''}${length(null, 'The whole storm', '10:00')}${lobby.shapes.map((id) => length(id, RULES[id].name, id === 'coffee' ? '4:00' : '♛ 7')).join('')}</div>`
      : '';
    s.innerHTML = `<div class="sub lobby-wrap">
      <div class="sub-head"><div><div class="eyebrow">${lobby.party ? 'Party games' : 'Local co-op'} · one screen · 2–4 captains${lobby.party ? '' : weather}</div><h2>${lobby.party ? 'Gather Round' : 'Assemble the Squadron'}</h2></div>${lengths}<button class="btn btn-sm" data-act="back">Back <span class="key">${view.pads.length > 0 ? 'ESC · Ⓑ' : 'ESC'}</span></button></div>
      <div class="lobby">${cards}</div>
      <div class="lobby-foot">
        <div class="lobby-status" id="lobby-status"></div>
        <p class="hint">${lobby.party ? 'Everybody against everybody · steer and dash, nothing else · first to three rounds takes the cup' : 'Shared XP and level-ups · every captain picks their own upgrades · fly over a downed captain to revive them'}</p>
        <p class="hint">Helping hand: hits land softer on that captain${lobby.party ? ', and they can take more of them' : ''}. For younger siblings and first evenings</p>
        <p class="hint">Gamepads are best for 3–4 captains${view.pads.length > 0 ? ` · ${view.pads.length} controller${view.pads.length === 1 ? '' : 's'} detected` : ' · press a button on a controller to wake it up'}</p>
        ${view.bots && lobby.joined().length < 4 ? '<button class="btn btn-sm" data-act="bot">Add bot</button>' : ''}
      </div>
    </div>`;
    s.querySelectorAll<HTMLElement>('[data-art]').forEach((n) => {
      const i = Number(n.dataset.art);
      n.appendChild(this.shipArt(lobby.slots[i]!.ship, pilotColor(i)));
    });
    this.bind(s, '[data-act="back"]', () => (lobby.party ? this.cb.openParty() : this.cb.toTitle()));
    this.bind(s, '[data-act="bot"]', () => this.cb.addBot());
    this.bind(s, '[data-crew]', (b) => this.cb.lobbyCrew(b.dataset.crew === 'true'));
    s.querySelectorAll<HTMLElement>('[data-shape]').forEach((b) =>
      b.addEventListener('click', () => {
        this.cb.sfx.click();
        this.cb.lobbyShape((b.dataset.shape || null) as RuleId | null);
      }),
    );
    s.querySelectorAll<HTMLElement>('[data-lobby]').forEach((b) =>
      b.addEventListener('click', () => {
        const card = b.closest<HTMLElement>('[data-slot]');
        if (!card) return;
        this.cb.sfx.click();
        if (b.dataset.lobby === 'name') return this.askName(b, Number(card.dataset.slot));
        this.cb.lobbyMouse(Number(card.dataset.slot), b.dataset.lobby as LobbyMouseAction);
      }),
    );
    const at = typing?.by ? lobby.slots.findIndex((j) => !!j && j.device === typing.by && !j.ready) : -1;
    if (at >= 0) this.askName($(s, `[data-slot="${at}"] [data-lobby="name"]`), at, typing!.text);
    this.lobbyTick();
    if (this.current !== 'lobby') {
      this.show('lobby');
      (document.activeElement as HTMLElement | null)?.blur?.();
    }
  }

  /** Turns a pilot's name into a box to type a new one in. */
  private askName(row: HTMLElement, slot: number, typed = ''): void {
    const box = el<HTMLInputElement>('<input class="slot-name-box" type="text" autocomplete="off" spellcheck="false" enterkeyhint="done" />'), who = this.lobbyView!.lobby.slots[slot]!;
    box.maxLength = NAME_MAX;
    box.value = typed;
    box.placeholder = who.name ?? 'Type a name';
    box.setAttribute('aria-label', `What to call P${slot + 1}`);
    box.dataset.by = who.device;
    row.replaceWith(box);
    const done = (name: string): void => {
      if (!box.dataset.by) return;
      box.removeAttribute('data-by');
      this.cb.lobbyName(slot, name);
    };
    // These keys are letters here, not somebody else's buttons.
    box.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') done(box.value);
      else if (e.key === 'Escape') done('');
    });
    box.addEventListener('blur', () => done(box.value));
    box.focus();
  }

  /** Updates the lobby status line (countdown) without re-rendering the cards. */
  lobbyTick(): void {
    const view = this.lobbyView;
    if (!view) return;
    const el = this.screen('lobby').querySelector<HTMLElement>('#lobby-status');
    if (!el) return;
    const { lobby } = view;
    const joined = lobby.joined();
    let html: string;
    let cls = '';
    if (lobby.countdown >= 0) {
      html = `Launching in <b class="num">${Math.max(1, Math.ceil(lobby.countdown))}</b>`;
      cls = 'go';
      el.style.setProperty('--k', String(1 - lobby.countdown / LOBBY_COUNTDOWN));
    } else if (joined.length === 0) {
      html = 'Each captain presses their join key';
    } else if (joined.length < MIN_COOP_PILOTS) {
      html = 'Need one more captain to launch';
    } else {
      const waiting = lobby.slots.map((sl, i) => (sl && !sl.ready ? sl.name ?? `P${i + 1}` : '')).filter(Boolean);
      html = `Waiting for ${esc(waiting.join(', '))} to ready up`;
    }
    el.className = `lobby-status ${cls}`;
    el.innerHTML = html;
  }

  // ───────────────────────── Workshop ─────────────────────────

  /** `focus`: the button to land on after a purchase. `bought`: what has just been ordered for the bridge. */
  showWorkshop(save: SaveData, focus?: string, bought: ThingId | null = null): void {
    const s = this.screen('workshop');
    const y = focus ? s.scrollTop : 0;
    s.className = 'screen scrim-heavy';
    const cards = WORKSHOP.map((def) => {
      const lvl = workshopLevel(save, def.id);
      const cost = nextCost(save, def);
      const can = cost !== null && save.cores >= cost;
      return `<div class="panel card">
        <div class="row"><div class="glyph">${esc(def.icon)}</div>${pips(lvl, def.maxLevel)}</div>
        <h3>${esc(def.name)}</h3>
        <div class="desc">${esc(def.text)} per level</div>
        <button class="btn btn-sm ${can ? 'btn-gold' : ''}" data-buy="${def.id}" ${cost === null ? 'disabled' : ''}>
          <span>${cost === null ? 'Maxed' : `Upgrade to ${lvl + 1}`}</span><span class="cores">${cost === null ? '—' : formatNumber(cost)}</span>
        </button>
      </div>`;
    }).join('');
    const goal = nextWorkshopGoal(save);
    // Whatever can still be bought comes first.
    const sold = WORKSHOP.every((def) => nextCost(save, def) === null), done = outfitted(save);
    s.innerHTML = `<div class="sub">
      <div class="sub-head"><div><div class="eyebrow">Permanent upgrades</div><h2>Workshop</h2></div>
        <div style="display:flex;gap:12px;align-items:center"><span class="cores" style="font-size:22px">${formatNumber(save.cores)}</span><button class="btn btn-sm" data-act="back">Back <span class="key">ESC</span></button></div></div>
      ${goal ? `<p class="dim">Next goal: <b>${esc(goal.def.name)}</b>, ${formatNumber(goal.missing)} more cores.</p>` : ''}
      ${done ? catalogueHtml(save, bought) : ''}
      ${sold ? modulesHtml(save) : ''}
      <div class="grid-cards">${cards}</div>
      ${sold ? '' : modulesHtml(save)}
      ${done ? '' : catalogueHtml(save, bought)}
    </div>`;
    this.bind(s, '[data-act="back"]', () => this.cb.toTitle());
    s.querySelectorAll<HTMLElement>('[data-module]').forEach((b) =>
      b.addEventListener('click', () => {
        const id = b.dataset.module as ModuleId;
        const done = this.cb.module(id);
        if (!done) {
          this.cb.sfx.deny();
          return;
        }
        if (done === 'bought') this.cb.sfx.buy();
        this.showWorkshop(save, `[data-module="${id}"]`);
      }),
    );
    s.querySelectorAll<HTMLElement>('[data-buy]').forEach((b) =>
      b.addEventListener('click', () => {
        const id = b.dataset.buy!;
        if (this.cb.buy(id)) {
          this.cb.sfx.buy();
          this.showWorkshop(save, `[data-buy="${id}"]`);
        } else {
          this.cb.sfx.deny();
        }
      }),
    );
    this.bind(s, '[data-order]', (b) => {
      const id = b.dataset.order as ThingId;
      if (this.cb.order(id)) {
        this.cb.sfx.buy();
        this.showWorkshop(save, '.page-news [data-act="bridge"]', id);
      } else {
        this.cb.sfx.deny();
      }
    });
    this.bind(s, '[data-act="bridge"]', () => this.showLog(save, { tab: 'bridge', focus: `[data-thing="${bought}"]` }));
    this.renderTopbar(save);
    this.show('workshop');
    this.focusFirst('workshop', focus);
    // Coming from the bridge it opens on the catalogue; after a purchase it stays where it was.
    if (focus === '.pages .btn') s.querySelector('.pages')?.scrollIntoView({ block: 'start' });
    else s.scrollTop = y;
  }

  // ───────────────────────── Records ─────────────────────────

  showRecords(save: SaveData): void {
    const s = this.screen('records');
    s.className = 'screen scrim-heavy';
    const st = save.stats;
    const rows: [string, string][] = [
      ['Runs', formatNumber(st.runs)],
      ['Best score', formatNumber(st.bestScore)],
      // Co-op runs count toward these lifetime records too; say so once there are any.
      [save.coop.runs > 0 ? 'Longest run (any mode)' : 'Longest run', formatTime(st.bestTime)],
      ['Best combo', formatNumber(st.bestCombo)],
      ['Highest level', String(st.bestLevel)],
      ['Enemies destroyed', formatNumber(st.kills)],
      ['Bosses defeated', formatNumber(st.bossKills)],
      ...(save.bell.won > 0 ? [['Bells won back', formatNumber(save.bell.won)] as [string, string]] : []),
      ['Perfect dashes', formatNumber(st.perfects)],
      ['Weapons evolved', formatNumber(st.evolutions)],
      [save.coop.runs > 0 ? 'Victories (all modes)' : 'Victories', formatNumber(st.victories)],
      ['Cores earned', formatNumber(st.coresEarned)],
      ['Time in the storm', formatTime(st.timePlayed)],
      ['Co-op runs', formatNumber(save.coop.runs)],
      ...(['2', '3', '4'] as const)
        .filter((n) => coopBest(save, Number(n)) > 0)
        .map((n): [string, string] => [`Squad best (${n}P)`, formatNumber(coopBest(save, Number(n)))]),
      ...(save.coop.runs > 0
        ? ([
            ['Co-op victories', formatNumber(save.coop.victories)],
            ['Teammates revived', formatNumber(save.coop.revives)],
          ] as [string, string][])
        : []),
    ];
    const ach = ACHIEVEMENTS.map((a) => {
      const got = !!save.achievements[a.id];
      const prog = !got && a.progress ? a.progress(save) : null;
      return `<div class="panel ach ${got ? 'unlocked' : 'locked'}"><div class="glyph">${got ? '★' : '☆'}</div><div><h3>${esc(a.name)}</h3><div class="dim">${esc(a.text)}${prog ? ` <span class="num">(${formatNumber(prog[0])}/${formatNumber(prog[1])})</span>` : ''}</div></div></div>`;
    }).join('');
    const hist = save.history.slice(-24);
    const maxScore = Math.max(1, ...hist.map((h) => h.score));
    const bars = hist
      .map((h, i) => {
        const cls = [i === hist.length - 1 ? 'last' : '', (h.players ?? 1) > 1 ? 'coop' : ''].filter(Boolean).join(' ');
        return `<i class="${cls}" style="height:${Math.max(4, (h.score / maxScore) * 100)}%" title="${formatNumber(h.score)}${(h.players ?? 1) > 1 ? ` · co-op ${h.players}` : ''}"></i>`;
      })
      .join('');
    s.innerHTML = `<div class="sub">
      <div class="sub-head"><div><div class="eyebrow">Your storm so far</div><h2>Records</h2></div><button class="btn btn-sm" data-act="back">Back <span class="key">ESC</span></button></div>
      <div class="panel"><div class="stat-list">${rows.map(([k, v]) => `<div><span class="dim">${k}</span><b class="num">${v}</b></div>`).join('')}</div>
      ${hist.length > 1 ? `<div style="margin-top:14px"><div class="eyebrow" style="margin-bottom:8px">Last ${hist.length} runs</div><div class="history">${bars}</div></div>` : ''}</div>
      <h3>Achievements · ${Object.keys(save.achievements).length}/${ACHIEVEMENTS.length}</h3>
      <div class="grid-cards">${ach}</div>
    </div>`;
    this.bind(s, '[data-act="back"]', () => this.cb.toTitle());
    this.renderTopbar(save);
    this.show('records');
    this.focusFirst('records');
  }

  // ───────────────────────── Settings ─────────────────────────

  showSettings(save: SaveData, from: 'title' | 'pause'): void {
    this.settingsReturn = from;
    const s = this.screen('settings');
    s.className = 'screen scrim-heavy';
    const st = save.settings;
    const keyboard = !window.matchMedia('(pointer: coarse)').matches, touch = !keyboard || navigator.maxTouchPoints > 0;
    let { keys } = st;
    const slider = (id: keyof Settings, label: string, v: number, sub = '') =>
      `<div class="setting"><label for="set-${id}">${label}${sub ? `<small>${sub}</small>` : ''}</label><input type="range" id="set-${id}" min="0" max="100" value="${Math.round(v * 100)}" /></div>`;
    const toggle = (id: keyof Settings, label: string, sub: string, v: boolean, disabled = false) =>
      `<div class="setting"><label for="set-${id}">${label}<small>${sub}</small></label><input type="checkbox" class="toggle" id="set-${id}" ${v ? 'checked' : ''} ${disabled ? 'disabled' : ''} /></div>`;
    const trails = (Object.keys(TRAILS) as TrailId[])
      .map((t) => `<option value="${t}" ${st.trail === t ? 'selected' : ''} ${trailOpen(save, t) ? '' : 'disabled'}>${TRAILS[t].name}${trailOpen(save, t) ? '' : TRAILS[t].medals ? ` (${TRAILS[t].medals} medals)` : TRAILS[t].row ? " (Captains' Row)" : ` (rank ${TRAILS[t].rank})`}</option>`)
      .join('');
    const chatterLabels: Record<ChatterMode, string> = { all: 'All', important: 'Important only', off: 'Off' };
    const chatter = (Object.keys(chatterLabels) as ChatterMode[])
      .map((m) => `<option value="${m}" ${st.chatter === m ? 'selected' : ''}>${chatterLabels[m]}</option>`)
      .join('');
    s.innerHTML = `<div class="sub">
      <div class="sub-head"><div><div class="eyebrow">Options</div><h2>Settings</h2></div><button class="btn btn-sm" data-act="back">Back <span class="key">ESC</span></button></div>
      <div class="panel settings-list">
        ${slider('master', 'Master volume', st.master)}
        ${slider('music', 'Music', st.music)}
        ${slider('sfx', 'Sound effects', st.sfx)}
        <div class="setting"><label for="set-chatter">Crew chatter<small>Bridge-crew comms during a run</small></label><select id="set-chatter">${chatter}</select></div>
        ${slider('shake', 'Screen shake', st.shake)}
        ${slider('vibration', 'Vibration', st.vibration, 'Phones and gamepads · 0 turns it off')}
        ${slider('gridMotion', 'Grid motion', st.gridMotion, 'Arena grid ripples · 0 keeps it still')}
        ${
          this.desktop
            ? `<div class="setting"><label for="set-fullscreen">Fullscreen<small>${this.desktop.steamDeck ? 'Always on with Steam Deck' : 'Also F11 or Alt+Enter'}</small></label><input type="checkbox" class="toggle" id="set-fullscreen" ${this.desktop.steamDeck || this.desktop.fullscreen() ? 'checked' : ''} ${this.desktop.steamDeck ? 'disabled' : ''} /></div>`
            : ''
        }
        ${this.homeRow()}
        ${toggle('flashes', 'Screen flashes', 'Turn off to reduce flashing effects', st.flashes)}
        ${toggle('marks', 'Danger marks', 'A ring on every alien shot, and hazard tape along whatever is about to hurt. For colour-blind captains, and for busy screens', st.marks)}
        ${toggle('postfx', 'Enhanced graphics', 'Bloom and shockwaves (WebGL2). Turn off on slow machines', st.postfx)}
        ${toggle('damageNumbers', 'Damage numbers', 'Show numbers when enemies are hit', st.damageNumbers)}
        ${toggle('ghost', 'Race your best attempt', 'How far ahead of it you are, in Trials and the Daily Run', st.ghost)}
        ${toggle('breakReminder', 'Break reminder', 'A gentle nudge after an hour of play', st.breakReminder)}
        ${toggle('showFps', 'Show FPS', 'Performance overlay', st.showFps)}
        ${touch ? toggle('lefty', 'Buttons on the left', 'DASH and the gold ring under your left thumb', st.lefty) : ''}
        ${
          keyboard
            ? `<div class="setting setting-keys"><label>Your own keys<small>One more for each, next to the usual ones. Pick what to change, then press a key. For runs on your own</small></label><div class="own-keys" role="group" aria-label="Your own keys">${KEY_ACTIONS.map((a) => `<button class="btn btn-sm" data-key-for="${a}"></button>`).join('')}</div></div>`
            : ''
        }
        <div class="setting"><label for="set-assist">Helping hand<small>Hits land softer, from your next solo run. The Daily Run, Trials and dares stay as they are. In co-op, each captain sets their own in the lobby</small></label><select id="set-assist">${ASSIST.map((a, i) => `<option value="${i}" ${st.assist === i ? 'selected' : ''}>${a.name}</option>`).join('')}</select></div>
        <div class="setting"><label for="set-trail">Ship trail<small>Unlock more with ranks and Trials medals</small></label><select id="set-trail">${trails}</select></div>
        <div class="setting"><label for="set-winter">Lantern Week<small>Snow, lights and a hat for everybody. The fleet hangs them up at the end of December</small></label><select id="set-winter">${WINTER_MODES.map((m) => `<option value="${m}" ${st.winter === m ? 'selected' : ''}>${{ season: 'In December', on: 'All year', off: 'Never' }[m]}</option>`).join('')}</select></div>
        ${save.achievements.facetius ? toggle('crown', 'The crown', 'He would like you to wear it', st.crown) : ''}
        ${
          from === 'title'
            ? `<div class="setting"><label>Captains<small>Somebody else's turn, or a copy of your captain to keep or to take to another device</small></label><div class="confirm-row"><button class="btn btn-sm" data-act="captains">Who's flying?</button></div></div>
              <div class="setting"><label>Reset progress<small>Erases ${save.crew.length > 0 ? `${esc(nameOf(save))}'s ` : ''}cores, upgrades, ranks and records${save.crew.length > 0 ? '. The other captains keep theirs' : ''}</small></label><div class="confirm-row" id="reset-row"><button class="btn btn-sm btn-rose" data-act="reset">Reset…</button></div></div>`
            : ''
        }
      </div>
    </div>`;
    const read = (): Settings => ({
      master: Number(($(s, '#set-master') as HTMLInputElement).value) / 100,
      music: Number(($(s, '#set-music') as HTMLInputElement).value) / 100,
      sfx: Number(($(s, '#set-sfx') as HTMLInputElement).value) / 100,
      shake: Number(($(s, '#set-shake') as HTMLInputElement).value) / 100,
      vibration: Number(($(s, '#set-vibration') as HTMLInputElement).value) / 100,
      gridMotion: Number(($(s, '#set-gridMotion') as HTMLInputElement).value) / 100,
      flashes: ($(s, '#set-flashes') as HTMLInputElement).checked,
      marks: ($(s, '#set-marks') as HTMLInputElement).checked,
      postfx: ($(s, '#set-postfx') as HTMLInputElement).checked,
      damageNumbers: ($(s, '#set-damageNumbers') as HTMLInputElement).checked,
      ghost: ($(s, '#set-ghost') as HTMLInputElement).checked,
      breakReminder: ($(s, '#set-breakReminder') as HTMLInputElement).checked,
      showFps: ($(s, '#set-showFps') as HTMLInputElement).checked,
      trail: ($(s, '#set-trail') as HTMLSelectElement).value as TrailId,
      crown: s.querySelector<HTMLInputElement>('#set-crown')?.checked ?? st.crown,
      winter: ($(s, '#set-winter') as HTMLSelectElement).value as WinterMode,
      chatter: ($(s, '#set-chatter') as HTMLSelectElement).value as ChatterMode,
      assist: Number(($(s, '#set-assist') as HTMLSelectElement).value) as Assist,
      lefty: s.querySelector<HTMLInputElement>('#set-lefty')?.checked ?? st.lefty,
      keys,
    });
    this.bindHome(s);
    // The fullscreen toggle is window state kept by the desktop shell, not part of the save.
    s.querySelectorAll('input:not(#set-fullscreen), select').forEach((i) => i.addEventListener('input', () => this.cb.settingsChanged(read())));
    const fs = s.querySelector<HTMLInputElement>('#set-fullscreen');
    fs?.addEventListener('change', () => {
      void this.desktop?.setFullscreen(fs.checked).then((on) => this.fullscreenChanged(on));
    });
    this.bind(s, '[data-act="back"]', () => this.back());
    this.bind(s, '[data-act="captains"]', () => this.showCaptains(save));
    const drawKeys = (waiting: KeyAction | null = null): void =>
      s.querySelectorAll<HTMLButtonElement>('[data-key-for]').forEach((b) => {
        const a = b.dataset.keyFor as KeyAction, own = keys[a];
        b.classList.toggle('on', a === waiting);
        b.innerHTML = `${KEY_ACTION_NAMES[a]} <span class="key">${a === waiting ? 'any key' : own ? esc(keyName(own)) : '–'}</span>`;
      });
    drawKeys();
    this.bind(s, '[data-key-for]', (b) => {
      const a = b.dataset.keyFor as KeyAction;
      this.hearKey(b, (code) => {
        if (code !== undefined) {
          keys = withKey(keys, a, code);
          this.cb.settingsChanged(read());
        }
        drawKeys();
      });
      drawKeys(a);
    });
    const resetRow = s.querySelector<HTMLElement>('#reset-row');
    if (resetRow) {
      this.bind(resetRow, '[data-act="reset"]', () => {
        resetRow.innerHTML = `<button class="btn btn-sm btn-rose" data-act="confirm">Erase everything</button><button class="btn btn-sm" data-act="cancel">Keep</button>`;
        this.bind(resetRow, '[data-act="confirm"]', () => this.cb.resetSave());
        this.bind(resetRow, '[data-act="cancel"]', () => this.showSettings(save, from));
        resetRow.querySelector<HTMLElement>('[data-act="cancel"]')?.focus();
      });
    }
    this.show('settings');
    this.focusFirst('settings');
  }

  /** Stops waiting for a key. */
  private deafen: () => void = () => undefined;

  /**
   * Waits for the next key, which does nothing else. `null`: Backspace or Delete, take the key away. `undefined`: Esc, or
   * the captain has looked elsewhere. A key that is needed for something else is waited past.
   */
  private hearKey(at: HTMLElement, done: (code: string | null | undefined) => void): void {
    // One at a time. Safari does not give a button the focus that it was clicked for.
    this.deafen();
    at.focus();
    const stop = new AbortController();
    const end = (code: string | null | undefined): void => {
      stop.abort();
      this.deafen = () => undefined;
      done(code);
    };
    this.deafen = () => end(undefined);
    const { signal } = stop;
    const hush = (e: Event): void => e.preventDefault();
    window.addEventListener('keydown', (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      // The key-up of the key that was chosen would press the button again.
      window.addEventListener('keyup', hush, { capture: true, once: true });
      if (e.code === 'Escape') end(undefined);
      else if (e.code === 'Backspace' || e.code === 'Delete') end(null);
      else if (bindable(e.code)) end(e.code);
    }, { capture: true, signal });
    // And so would that of the Space it was pressed with.
    window.addEventListener('keyup', hush, { capture: true, signal });
    at.addEventListener('blur', () => end(undefined), { signal });
  }

  /** The way onto the home screen, where there is one. */
  private homeRow(): string {
    const way = this.home?.way;
    if (!way) return '';
    const what = 'Its own icon, the whole screen, and it starts without a connection';
    return way === 'button'
      ? `<div class="setting" id="set-home"><label>An app of its own<small>${what}</small></label><div class="confirm-row"><button class="btn btn-sm" data-act="install">Install</button></div></div>`
      : `<div class="setting" id="set-home"><label>On your home screen<small>${what}. Open the Share menu and choose “Add to Home Screen”. It keeps its own progress there, so save a copy of your captain first and bring it in</small></label></div>`;
  }

  /** The browser has made up its mind about installing while Settings was open. */
  homeChanged(): void {
    if (this.current !== 'settings') return;
    const s = this.screen('settings'), old = s.querySelector('#set-home');
    if (old && !this.home?.way) old.remove();
    else if (!old && this.home?.way) {
      s.querySelector('#set-flashes')!.closest('.setting')!.before(el(this.homeRow()));
      this.bindHome(s);
    }
  }

  private bindHome(s: HTMLElement): void {
    this.bind(s, '[data-act="install"]', () => void this.home?.install().finally(() => this.homeChanged()));
  }

  /** The window went in or out of fullscreen (Settings toggle, F11, Alt+Enter): keep the toggle in step. */
  fullscreenChanged(on: boolean): void {
    const fs = this.screen('settings').querySelector<HTMLInputElement>('#set-fullscreen');
    if (fs && !fs.disabled) fs.checked = on;
  }

  // ───────────────────────── Captains ─────────────────────────

  /** Everybody who shares this device. `ask`: a question that is open, and `focus` what has the focus once it is drawn. */
  showCaptains(save: SaveData, ask: { bye?: number; guest?: Captain } = {}, focus = '[data-act="sit"], .newcomer [type="submit"]'): void {
    const s = this.screen('captains');
    // Somebody who is about to be one of several needs a name, and can still change it.
    if (!save.captain.name) this.cb.callMe(this.cb.callSign(''));
    s.className = 'screen scrim-heavy';
    s.innerHTML = captainsHtml({ save, today: this.cb.today(), browser: !this.desktop, kept: saveKept(), open: ask.bye === undefined ? null : this.cb.openRun(ask.bye), ...ask }, this.cb.callSign(save.captain.name));
    for (const c of everyone(save)) $(s, `[data-art="${c.captain.seat}"]`).appendChild(this.shipArt(c.ship, paintOf(c.ship, wornPaint(c, c.ship)).color));

    this.bind(s, '[data-act="back"]', () => this.cb.toTitle());
    this.bind(s, '[data-act="sit"]', (b) => this.cb.sitDown(Number(b.dataset.seat)));
    this.bind(s, '[data-act="bye"]', (b) => this.showCaptains(save, { bye: Number(b.dataset.seat) }, '[data-act="stay"]'));
    this.bind(s, '[data-act="stay"], [data-act="keep"]', () => this.showCaptains(save));
    this.bind(s, '[data-act="farewell"]', (b) => {
      this.cb.farewell(Number(b.dataset.seat));
      this.showCaptains(save);
    });
    this.bind(s, '[data-act="copy"]', (b) => {
      void this.cb.captainOut(Number(b.dataset.seat)).then((how) => { if (how !== 'cancelled') b.textContent = 'Copy saved'; });
    });

    const mine = s.querySelector<HTMLInputElement>('.selected .name-box input');
    if (mine) {
      const rename = (): void => {
        this.cb.callMe(mine.value);
        $(s, '.selected [data-name]').textContent = nameOf(save);
      };
      mine.addEventListener('input', rename);
      this.bind(s, '.selected [data-act="dice"]', () => {
        mine.value = this.cb.callSign(mine.value);
        rename();
      });
    }
    const form = s.querySelector<HTMLFormElement>('.newcomer');
    if (form) {
      const box = $(form, 'input') as HTMLInputElement;
      this.bind(form, '[data-act="dice"]', () => { box.value = this.cb.callSign(box.value); });
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        this.cb.newCaptain(cleanName(box.value) || this.cb.callSign(''));
      });
    }

    const file = $(s, 'input[type="file"]') as HTMLInputElement;
    this.bind(s, '[data-act="bring"]', () => file.click());
    if (ask.guest) this.bind(s, '[data-act="take"]', () => this.cb.comeAboard(ask.guest!));
    file.addEventListener('change', () => {
      void file.files?.[0]?.text().then((text) => {
        const guest = unpackCaptain(text);
        file.value = '';
        if (guest === 'newer') this.toast('That captain flew a newer version of the game.', '✕');
        else if (guest === 'none') this.toast('There is no captain in that file, or it was damaged on the way.', '✕');
        else if (everyone(save).some((c) => c.captain.id === guest.save.captain.id)) this.showCaptains(save, { guest }, '[data-act="keep"]');
        else if (freeSeat(save) === null) this.toast('All four chairs are taken. Somebody has to say goodbye first.', '✕');
        else this.cb.comeAboard(guest);
      });
    });
    this.renderTopbar(save);
    this.show('captains');
    this.focusFirst('captains', focus);
  }

  // ───────────────────────── Level-up ─────────────────────────

  /**
   * Level-up / cache picks. Solo: unchanged. Co-op (`opts.pilot`): one modal
   * per pick, headed by whose pick it is (number, colour, mark, ship), with the
   * round chips and that pilot's device hints; only their device steers.
   */
  showLevelUp(offers: Offer[], opts: { cache: boolean; rerolls: number; jettisons: number; tossing: boolean; level: number; world: World; reroll?: boolean; pilot?: CoopPickInfo; hull?: (weapon: WeaponId) => HullOffer | null }): void {
    this.offers = offers;
    // The anti-mash grace restarts on every new pick (so on every picker change), not on rerolls.
    if (!opts.reroll) this.shownAt = performance.now();
    const s = this.screen('levelup');
    const co = opts.pilot ?? null;
    this.pickDevice = co ? co.device : null;
    this.pickSlots = co ? co.allowed : [];
    const pid = co ? co.pid : 0;
    const haul = opts.cache ? opts.world.players[pid]!.cacheHaul : 1;
    const left = opts.world.players[pid]!.pendingCaches;
    const keys = co && co.device !== 'bot' && !co.lost ? deviceLabels(co.device, co.allowCtrl) : null;
    const held = opts.reroll ? (document.activeElement as HTMLElement | null)?.dataset.pick : undefined;
    const opening = opts.cache && !opts.reroll;
    // Nobody should have to choose a card that still lies face down.
    this.pickGrace = opening ? 520 : 350;
    s.className = `screen scrim-heavy${co ? ' coop-pick' : ''}${opts.tossing ? ' tossing' : ''}${opening ? ' opening' : ''}`;
    if (co) s.style.setProperty('--pc', pilotColor(pid));
    else s.style.removeProperty('--pc');
    const pickKey = (i: number): string => {
      if (!co) return `<span class="key">${i + 1}</span>`;
      return keys?.picks ? `<span class="key">${esc(keys.picks[i]!)}</span>` : '';
    };
    const cards = offers
      .map((o, i) => {
        const rarity = offerRarity(o);
        let tag = '';
        let foot = '';
        if (o.kind === 'evolve') {
          tag = 'EVOLUTION';
          foot = `<span>${esc(WEAPONS[o.id].name)} + ${esc(PASSIVES[WEAPONS[o.id].evolvesWith].name)}</span>`;
        } else if (o.kind === 'fuse') {
          tag = 'FUSION';
          foot = `<span>${FUSIONS[o.id].needs.map((id) => esc(WEAPONS[id].name)).join(' + ')}</span>`;
        } else if (o.kind === 'weapon') {
          tag = o.isNew ? 'NEW WEAPON' : 'WEAPON';
          foot = levelFoot(o);
        } else if (o.kind === 'passive') {
          tag = o.isNew ? 'NEW PASSIVE' : 'PASSIVE';
          foot = levelFoot(o);
          const evolves = Object.values(WEAPONS).find((w) => w.evolvesWith === o.id);
          if (evolves && o.isNew) foot += `</div><div class="o-foot"><span>Evolves ${esc(evolves.name)}</span>`;
        } else if (o.kind === 'relic') {
          tag = `${RELICS[o.id].rarity.toUpperCase()} RELIC`;
          foot = `<span>SLOT ${opts.world.players[pid]!.build.relics.length + 1} OF ${MAX_RELICS}</span>`;
        } else if (o.kind === 'refit') {
          const { weapon } = REFITS[o.id];
          const w = opts.world.players[pid]!.build.weapons.find((x) => x.id === weapon)!;
          tag = `REFIT ${w.refits.length + 1} OF ${MAX_REFITS}`;
          foot = `<span>${esc(w.evolved ? WEAPONS[weapon].evolvedName : WEAPONS[weapon].name)}</span>`;
        } else if (o.kind === 'tune') {
          tag = 'TUNING';
          const n = opts.world.players[pid]!.build.tunes[o.id] ?? 0;
          foot = `<span>${n > 0 ? `${n} FITTED` : 'NEW'}</span>`;
        } else {
          tag = 'BONUS';
        }
        const stays = opts.tossing && !canJettison(o);
        // Two parts that become one thing.
        const parts = o.kind === 'fuse' ? FUSIONS[o.id].needs.map((id) => WEAPONS[id]) : o.kind === 'evolve' ? [WEAPONS[o.id], PASSIVES[WEAPONS[o.id].evolvesWith]] : null;
        return `<button class="offer ${rarity}${parts ? ' pair' : ''}${o.kind === 'fuse' ? ' fusion' : ''}" data-pick="${i}" ${stays ? 'disabled' : ''} style="--oc:${offerColor(o) === '#ffffff' ? RARITY_COLOR[rarity] : offerColor(o)}">
          <div class="o-top"><div class="glyph">${parts ? parts.map((w) => `<i style="color:${w.color}">${esc(w.icon)}</i>`).join('') : esc(offerIcon(o))}</div><span class="o-tag">${tag}</span></div>
          <div class="o-name">${esc(offerTitle(o))}</div>
          <div class="o-text">${esc(offerText(o))}</div>
          ${o.kind === 'weapon' ? this.evolutionHint(opts.world, pid, o.id) : ''}
          ${o.kind === 'evolve' ? hullOfferHtml(opts.hull?.(o.id) ?? null) : ''}
          ${o.kind === 'weapon' || o.kind === 'refit' ? this.fusionHint(opts.world, pid, o.kind === 'refit' ? REFITS[o.id].weapon : o.id) : ''}
          ${o.kind === 'relic' ? this.resonanceHint(opts.world, pid, o.id) : ''}
          <div class="o-foot">${foot}${pickKey(i)}</div>
        </button>`;
      })
      .join('');
    const rerollKey = co && keys ? esc(keys.reroll) : 'R';
    const tossKey = co && keys ? esc(keys.toss) : 'X';
    const noKeys = co && !keys;
    const canToss = opts.jettisons > 0 && offers.some(canJettison);
    const hints = !co
      ? ''
      : keys
        ? `<div class="lu-hints">${esc(keys.picks ? `${keys.picks.join(' ')} take` : `${keys.cycle} choose`)} · ${esc(keys.confirm)} take selected · ${esc(keys.reroll)} reroll${opts.jettisons > 0 ? ` · ${esc(keys.toss)} jettison` : ''}</div>`
        : co.lost
          ? `<div class="lu-hints">${co.allowed.length ? 'Any captain: your own pick keys · confirm takes selected · or click a card' : 'Click a card to pick'}</div>`
          : `<div class="lu-hints">${esc(pilotName(co.pid))} is a bot pilot and is choosing…</div>`;
    const head = co
      ? this.coopLevelHead(co, opts)
      : `<div class="lu-head${opts.cache ? ' cache' : ''}${haul > 1 ? ' jackpot' : ''}"><div class="eyebrow">${opts.cache ? cacheLine(haul, left, 'Cache opened') : `Level ${opts.level}`}</div><h2>${opts.cache ? cacheTitle(haul) : 'LEVEL UP'}</h2></div>`;
    s.innerHTML = `
      ${head}
      <div class="offers">${cards}</div>
      <div class="lu-actions">
        <button class="btn btn-sm btn-violet" data-act="reroll" ${opts.rerolls > 0 ? '' : 'disabled'}><span>Reroll (${opts.rerolls})</span>${noKeys ? '' : `<span class="key">${rerollKey}</span>`}</button>
        ${opts.world.players[pid]!.stats.jettisons > 0 ? `<button class="btn btn-sm btn-rose" data-act="toss" aria-pressed="${opts.tossing}" ${canToss ? '' : 'disabled'}><span>${opts.tossing ? 'Keep them all' : `Jettison (${opts.jettisons})`}</span>${noKeys ? '' : `<span class="key">${tossKey}</span>`}</button>` : ''}
      </div>
      ${opts.tossing ? '<p class="lu-toss" role="status">Choose a card to throw out. It will not come back this run.</p>' : ''}
      ${hints}
      ${this.evolutionGuide(opts.world, pid, !co)}`;
    this.bindEvolution(s);
    s.querySelectorAll<HTMLElement>('[data-pick]').forEach((b) =>
      b.addEventListener('click', () => {
        if (!this.inGrace()) this.cb.pick(Number(b.dataset.pick));
      }),
    );
    this.bind(s, '[data-act="reroll"]', () => this.cb.reroll());
    this.bind(s, '[data-act="toss"]', () => { if (!this.inGrace()) this.cb.toss(); });
    if (opening) this.cb.sfx.flip(offers.map(offerRarity));
    else {
      const top = offers.map(offerRarity).find((r) => r === 'legendary' || r === 'epic');
      if (top) this.cb.sfx.reveal(top);
    }
    this.show('levelup');
    const first = () => s.querySelector<HTMLElement>('[data-pick]:not(:disabled)')?.focus({ preventScroll: true });
    // A redraw of the same pick keeps the pilot's place in the row. Otherwise a card is selected at once: the
    // grace above stops a mashed key, and a confirm must never be spent on selecting when the machine is slow.
    const same = held === undefined ? null : s.querySelector<HTMLButtonElement>(`[data-pick="${held}"]`);
    if (same && !same.disabled) same.focus({ preventScroll: true });
    else first();
  }

  private coopLevelHead(co: CoopPickInfo, opts: { cache: boolean; level: number; world: World }): string {
    const def = SHIPS[co.ship];
    const picker = opts.world.players[co.pid]!;
    const haul = opts.cache ? picker.cacheHaul : 1;
    const chips = co.round
      ? `<div class="lu-chips">${co.ships
          .map((ship, i) => {
            const state = i < co.pid ? 'done' : i === co.pid ? 'now' : 'wait';
            const tail = state === 'done' ? '✓' : state === 'now' ? '…' : '·';
            return `<span class="lu-chip ${state}" style="--cc:${pilotColor(i)}" title="${esc(SHIPS[ship].name)}"><b>${pilotMark(i)}</b>${esc(pilotName(i))} <i>${tail}</i></span>`;
          })
          .join('')}</div>`
      : '';
    const eyebrow = opts.cache
      ? cacheLine(haul, picker.pendingCaches, `Cache · ${esc(pilotName(co.pid))}'s bonus pick`)
      : `Level ${opts.level} · pick ${co.round ? co.round.index : 1} of ${co.round ? co.round.total : co.players}`;
    return `<div class="lu-head coop${opts.cache ? ' cache' : ''}${haul > 1 ? ' jackpot' : ''}">
      <div class="lu-who"><b>${pilotMark(co.pid)}</b> ${esc(pilotName(co.pid))}<span>${esc(def.name)}</span></div>
      <div class="eyebrow">${esc(eyebrow)}</div>
      <h2>${opts.cache ? cacheTitle(haul) : 'LEVEL UP'}</h2>
      ${chips}
      ${co.lost && co.device !== 'bot' ? `<div class="lu-lost" role="status">⚠ ${esc(deviceLabels(co.device).name)} is disconnected · ${co.allowed.length ? 'any captain' : 'the mouse'} can pick for ${esc(pilotName(co.pid))}</div>` : ''}
    </div>`;
  }

  offerAt(i: number): Offer | undefined {
    return this.offers[i];
  }

  // ───────────────────────── Pause / victory ─────────────────────────

  private evolutionHint(world: World, pid: number, id: WeaponId): string {
    const path = evolutionPath(world.players[pid]!.build, id);
    return `<div class="evolution-hint"><strong>→ ${esc(path.evolvedName)}</strong><span>Current ${path.level}/${path.maxLevel} · ${esc(path.partner)} ${path.partnerOwned ? '✓' : 'needed'}</span><span>${esc(path.state === 'building' ? path.description : path.requirements)}</span></div>`;
  }

  /** Shown only when the other half is on board: what the two would make, and what it still takes. */
  private fusionHint(world: World, pid: number, id: WeaponId): string {
    return fusionPartners(world.players[pid]!.build, id)
      .map((f) => {
        const other = f.halves.find((h) => h.id !== id)!;
        return `<div class="fusion-hint"><strong>${esc(f.def.name)}</strong><span>Fuses with ${esc(other.name)} once both have their top level and refits</span></div>`;
      })
      .join('');
  }

  /** Shown only when this relic would complete a pair, so it always reads as good news. */
  private resonanceHint(world: World, pid: number, id: RelicId): string {
    return wouldResonate(world.players[pid]!.build.relics, id)
      .map((r) => {
        const partner = r.needs[0] === id ? r.needs[1] : r.needs[0];
        return `<div class="resonance-hint"><strong>⧉ ${esc(r.name)}</strong><span>With ${esc(RELICS[partner].name)}: ${esc(r.text)}</span></div>`;
      })
      .join('');
  }

  private evolutionGuide(world: World, pid: number, pinnable: boolean, context = 'levelup'): string {
    const build = world.players[pid]!.build;
    const region = `evolutions-${context}-${pid}`;
    return `<section class="evolution-guide"><button class="btn" data-evolution-toggle aria-expanded="false" aria-controls="${region}">Evolution paths${pinnable && this.runGoal ? ` · Goal: ${esc(WEAPONS[this.runGoal].evolvedName)}` : ''}</button>
      <div class="evolution-body" id="${region}" hidden>${build.weapons.map(w => {
        const p = evolutionPath(build, w.id), pinned = pinnable && this.runGoal === w.id;
        return `<article class="evolution-path" data-evolution="${w.id}"><h3>${esc(p.name)} → ${esc(p.evolvedName)}</h3>
          <p>${esc(p.description)}</p><p class="num">Weapon ${p.level}/${p.maxLevel} · ${esc(p.partner)}: ${p.partnerOwned ? 'owned' : 'missing'}</p>
          <p class="evolution-state" data-state="${p.state}">${esc(p.state === 'building' ? `Needs: ${p.requirements}` : p.requirements)}</p>
          ${w.refits.map((id) => `<p><b>${esc(REFITS[id].name)}</b>: ${esc(REFITS[id].text)}</p>`).join('')}
          ${pinnable && p.state !== 'evolved' && p.state !== 'blocked' ? `<button class="btn btn-sm" data-pin="${w.id}" aria-pressed="${pinned}">${pinned ? 'Unpin' : 'Pin'} ${esc(p.evolvedName)}</button>` : ''}</article>`;
      }).join('')}${fusionPaths(build).map((f) => `<article class="evolution-path fusion-path" data-fusion="${f.def.id}"><h3>${f.halves.map((h) => esc(h.name)).join(' + ')} → ${esc(f.def.name)}</h3>
          <p>${esc(f.def.text)}.</p>
          <p class="evolution-state" data-state="${f.fused ? 'evolved' : 'building'}">${f.fused ? 'Fused' : f.halves.map((h) => `${esc(h.name)}: ${h.needs}`).join(' · ')}</p></article>`).join('')}<p class="dim">A goal helps plan your picks; it does not change which cards appear.</p></div></section>`;
  }

  private bindEvolution(root: HTMLElement): void {
    const toggle = root.querySelector<HTMLButtonElement>('[data-evolution-toggle]');
    const body = root.querySelector<HTMLElement>('.evolution-body');
    toggle?.addEventListener('click', () => {
      if (!body) return;
      body.hidden = !body.hidden;
      toggle.setAttribute('aria-expanded', String(!body.hidden));
    });
    root.querySelectorAll<HTMLButtonElement>('[data-pin]').forEach(button => button.addEventListener('click', () => {
      if (this.inGrace()) return;
      const id = button.dataset.pin as WeaponId;
      this.runGoal = this.runGoal === id ? null : id;
      root.querySelectorAll<HTMLButtonElement>('[data-pin]').forEach(b => {
        const key = b.dataset.pin as WeaponId, pinned = this.runGoal === key;
        b.setAttribute('aria-pressed', String(pinned));
        b.textContent = `${pinned ? 'Unpin' : 'Pin'} ${WEAPONS[key].evolvedName}`;
      });
      if (toggle) toggle.textContent = `Evolution paths${this.runGoal ? ` · Goal: ${WEAPONS[this.runGoal].evolvedName}` : ''}`;
      this.announce(this.runGoal ? `Goal pinned: ${WEAPONS[this.runGoal].evolvedName}` : 'Evolution goal cleared');
    }));
  }

  /** One pilot's build as chips. */
  private buildChips(world: World, pid: number): string {
    const b = world.players[pid]!.build;
    return [
      ...b.weapons.map((w) => `<span style="color:${w.evolved ? 'var(--gold)' : WEAPONS[w.id].color}">${esc(w.evolved ? WEAPONS[w.id].evolvedName : WEAPONS[w.id].name)} ${w.evolved ? '★' : `LV${w.level}`}</span>`),
      ...(Object.keys(b.passives) as PassiveId[]).map((id) => `<span style="color:${PASSIVES[id].color}">${esc(PASSIVES[id].name)} LV${b.passives[id]}</span>`),
      ...b.relics.map((id) => `<span style="color:${RARITY_COLOR[RELICS[id].rarity]}">${esc(RELICS[id].name)}</span>`),
      ...b.fusions.map((f) => `<span class="fused" title="${esc(FUSIONS[f.id].text)}">${esc(FUSIONS[f.id].name)}</span>`),
      ...activeResonances(b.relics).map((r) => `<span class="resonance" title="${esc(r.text)}">⧉ ${esc(r.name)}</span>`),
    ].join('');
  }

  /** "▲ P1 · Spark" header for a pilot (co-op screens). */
  private pilotTag(pid: number, ship: ShipId): string {
    return `<span class="pilot-tag" style="--pc:${pilotColor(pid)}"><b>${pilotMark(pid)}</b> ${esc(pilotName(pid))}<span>${esc(SHIPS[ship].name)}</span></span>`;
  }

  /** `note`: why the game paused itself (`noteOk`: good news, e.g. a controller came back). */
  showPause(world: World, save: SaveData, note = '', noteOk = false): void {
    const s = this.screen('pause');
    s.className = 'screen modal scrim-heavy';
    this.coopMenus = world.coop;
    const party = world.party?.def;
    const build = world.coop
      ? `<div class="coop-builds">${world.players
          .map(
            (p) => `<div class="pilot-build" style="--pc:${pilotColor(p.pid)}">
              <div class="pb-head">${this.pilotTag(p.pid, p.ship)}${p.downed ? '<span class="pb-down">DOWN</span>' : `<span class="dim num">${Math.ceil(p.hp)}/${Math.round(p.stats.maxHp)} HP</span>`}</div>
              ${p.run.name ? hullPauseHtml(p.run, null) : ''}
              ${p.lunch ? `<p class="dim">Packed lunch: ${esc(LUNCHES[p.lunch].name)}. ${esc(lunchText(p.lunch))}</p>` : ''}
              <div class="build-list">${this.buildChips(world, p.pid)}</div>
            </div>`,
          )
          .join('')}</div>`
      : `<div class="build-list">${this.buildChips(world, 0)}</div>`;
    const { trial } = world, { turn } = world.cfg;
    s.innerHTML = `<div class="panel modal-box${world.coop && !party ? ' wide' : ''}">
      <div><div class="eyebrow">${party ? `Party games · ${esc(party.name)}` : `${trial ? `${turn ? 'Pass It On' : 'Trial'} · ${esc(trial.def.name)} · ` : this.dare ? `Dare · ${formatNumber(this.dare.line.score)} to beat · ` : ''}${formatTime(world.time)}${trial ? '' : ` · Level ${world.level} · ${formatNumber(world.score)} pts`}${world.coop ? ` · ${world.players.length} captains` : ''}`}</div><h2>Paused</h2></div>
      ${party ? `<p class="dim">${esc(party.rule)}. ${esc(party.tip)}.</p>` : ''}
      ${trial ? `<p class="dim">${esc(trial.def.text)}. ${esc(trial.def.tip)}</p>` : ''}
      ${note ? `<div class="pause-note${noteOk ? ' ok' : ''}" role="status">${esc(note)}</div>` : ''}
      ${party || trial || world.coop ? '' : hullPauseHtml(world.players[0]!.run, strongestPassive(world.players[0]!.build))}
      ${party ? '' : build}
      ${world.cfg.modules.length ? `<p class="dim">Modules: ${esc(moduleNames(world.cfg.modules))}</p>` : ''}
      ${!world.coop && world.players[0]!.lunch ? `<p class="dim">Packed lunch: ${esc(LUNCHES[world.players[0]!.lunch].name)}. ${esc(lunchText(world.players[0]!.lunch))}</p>` : ''}
      ${world.mates.length ? `<p class="dim">Flying along: ${esc(mateNames(world))}</p>` : ''}
      ${world.coop || trial ? '' : this.evolutionGuide(world, 0, true, 'pause')}
      <div class="modal-actions">
        <button class="btn btn-primary" data-act="resume">Resume <span class="key">${world.coop ? 'ESC · START' : 'ESC'}</span></button>
        ${(trial && !turn) || this.dare ? '<button class="btn" data-act="retry">Start over <span class="key">R</span></button>' : ''}
        <button class="btn" data-act="settings">Settings</button>
        ${world.coop || trial || world.time < KEEP_FROM ? '' : '<button class="btn" data-act="later">Finish later</button>'}
        <button class="btn btn-rose" data-act="quit">${turn ? 'Stop the game' : trial ? 'All trials' : party ? 'Leave the party' : 'End run'}</button>
      </div>
    </div>`;
    this.bindEvolution(s);
    this.bind(s, '[data-act="resume"]', () => this.cb.resume());
    this.bind(s, '[data-act="settings"]', () => this.showSettings(save, 'pause'));
    // A pause the game opened by itself (a controller dropped) ignores mashed confirm presses for a moment.
    if (note && !noteOk) this.settle();
    this.bind(s, '[data-act="retry"]', () => (trial ? this.cb.startTrial(trial.def.id) : this.cb.flyDare(this.dare!)));
    this.bind(s, '[data-act="later"]', () => this.cb.finishLater());
    this.bind(s, '[data-act="quit"]', () => this.cb.quitRun());
    this.show('pause');
    this.focusFirst('pause', '[data-act="resume"]');
  }

  /** The pause menu ignores confirm presses for a moment: the one that led here may still be bouncing. */
  settle(): void {
    this.pauseGrace = 700;
    this.shownAt = performance.now();
  }

  /** The run that was left open is being put back together: how far along that is, 0 to 1. */
  showReturn(k: number): void {
    const s = this.screen('return');
    if (this.current !== 'return') {
      s.className = 'screen modal scrim-heavy';
      s.innerHTML = `<div class="panel modal-box return-box">
        <div><div class="eyebrow">One moment, Captain</div><h2>Putting everything back</h2></div>
        <p class="dim">Every alien, every shard and every shot goes back to where you left it.</p>
        <div class="meter" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-label="Putting everything back"><i></i></div>
        <div class="modal-actions"><button class="btn" data-act="not-now">Not now <span class="key">ESC</span></button></div>
      </div>`;
      this.bind(s, '[data-act="not-now"]', () => this.cb.carryOn(false));
      this.show('return');
      this.focusFirst('return', '[data-act="not-now"]');
    }
    const pc = Math.round(k * 100);
    $(s, '.meter').setAttribute('aria-valuenow', String(pc));
    $(s, '.meter i').style.width = `${pc}%`;
  }

  showVictory(world: World): void {
    const s = this.screen('victory');
    s.className = 'screen modal scrim-heavy';
    this.coopMenus = world.coop;
    const v = world.pace > 1 ? STORY.victoryShort : STORY.victory;
    const score = world.coop
      ? `Your squad of ${world.players.length} held the line with <b class="num">${formatNumber(world.score)}</b> points. Fly on together into <b>Overtime</b>, where Overlord Facetius is about to finish his poem, or cash out now.`
      : `You held the line with <b class="num">${formatNumber(world.score)}</b> points. Keep going into <b>Overtime</b>, where Overlord Facetius is about to finish his poem, or cash out now.`;
    s.innerHTML = `<div class="panel modal-box victory-box">
      <div><div class="eyebrow">Victory · ${formatTime(VICTORY_TIME / world.pace)} survived${world.coop ? ' · squad victory' : ''}</div><h2 class="victory-title">${esc(v.title)}</h2></div>
      <div class="victory-text">${v.paragraphs.map((p, i) => `<p style="animation-delay:${(0.25 + i * 0.35).toFixed(2)}s">${esc(p)}</p>`).join('')}</div>
      <p class="victory-score">${score}</p>
      <div class="modal-actions">
        <button class="btn btn-primary" data-act="continue">Continue into Overtime</button>
        <button class="btn btn-gold" data-act="cashout">Cash out</button>
      </div>
    </div>`;
    this.bind(s, '[data-act="continue"]', () => this.cb.continueOvertime());
    this.bind(s, '[data-act="cashout"]', () => this.cb.cashOut());
    this.show('victory');
    this.focusFirst('victory', '[data-act="continue"]');
  }

  // ───────────────────────── Optional transmission ─────────────────────────

  showTransmission(save: SaveData): void {
    const progress = save.transmission;
    if (!progress?.unlocked || (this.current !== 'title' && this.current !== 'results')) return;
    this.transmissionReturn = this.current;
    this.coopMenus = false;
    const s = this.screen('transmission');
    s.className = 'screen scrim-heavy';
    s.innerHTML = `<div class="sub signal-sub">
      <div class="sub-head"><div><div class="eyebrow">Optional · Signal 01</div><h2>Lost signal</h2></div><button class="btn btn-sm" data-signal="back">Back to ${this.transmissionReturn}</button></div>
      <div class="panel signal-puzzle">
        <h3>Restore the missing word</h3>
        <p>A light that guides lost ships home. Six letters.</p>
        <p class="dim">Use each letter once. Tap the tiles or type letters, then choose Decode. No timer — your progress is saved.</p>
        <div class="signal-answer" role="group" aria-label="Your answer"></div>
        <div class="signal-letters">${[...SIGNAL_LETTERS].map(c => `<button class="btn" data-letter="${c}" aria-label="Add ${c}">${c}</button>`).join('')}</div>
        <div class="signal-actions"><button class="btn btn-primary" data-signal="decode">Decode</button><button class="btn" data-signal="undo">Undo</button><button class="btn" data-signal="clear">Clear</button></div>
        <p class="signal-feedback" role="status" aria-live="polite"></p>
        <p class="signal-hint" hidden>Hint: it begins with BE.</p>
        <div class="signal-actions"><button class="btn" data-signal="hint">Show hint</button><button class="btn" data-signal="reveal">Reveal answer</button></div>
      </div>
      <div class="panel signal-message" tabindex="-1" hidden><h3>Relay Seven · Message restored</h3><p>${esc(SIGNAL_MESSAGE)}</p><p class="dim">Story only — no gameplay rewards.</p></div>
      <button class="btn btn-primary" data-signal="play">Play a solo run</button>
    </div>`;
    const complete = () => progress.solved || progress.revealed;
    const button = (key: string) => s.querySelector<HTMLButtonElement>(`[data-signal="${key}"]`)!;
    const update = (feedback = '') => {
      const done = complete(), answer = s.querySelector<HTMLElement>('.signal-answer')!;
      answer.innerHTML = Array.from({ length: 6 }, (_, i) => `<span>${progress.letters[i] ?? '·'}</span>`).join('');
      answer.setAttribute('aria-label', `Your answer: ${progress.letters.split('').join(' ') || 'empty'}, ${progress.letters.length} of 6 letters`);
      s.querySelectorAll<HTMLButtonElement>('[data-letter]').forEach(b => { b.disabled = done || progress.letters.includes(b.dataset.letter!); });
      button('decode').disabled = done || progress.letters.length !== 6;
      button('undo').disabled = button('clear').disabled = done || !progress.letters.length;
      button('hint').disabled = done || progress.hinted;
      button('reveal').disabled = done;
      s.querySelector<HTMLElement>('.signal-hint')!.hidden = !progress.hinted;
      s.querySelector<HTMLElement>('.signal-message')!.hidden = !done;
      s.querySelector<HTMLElement>('.signal-feedback')!.textContent = done ? `${progress.solved ? 'Decoded' : 'Answer revealed'}: BEACON. Message restored.` : feedback || 'Choose six letters to restore the signal.';
    };
    const persist = () => this.cb.storyChanged();
    const focusNext = () => {
      if (progress.letters.length === 6) button('decode').focus();
      else s.querySelector<HTMLButtonElement>('[data-letter]:not([disabled])')?.focus({ preventScroll: true });
    };
    this.bind(s, '[data-letter]', b => {
      if (complete() || progress.letters.includes(b.dataset.letter!)) return;
      progress.letters += b.dataset.letter!; persist(); update(); focusNext();
    });
    this.bind(s, '[data-signal="undo"], [data-signal="clear"]', b => {
      if (complete()) return;
      progress.letters = b.dataset.signal === 'undo' ? progress.letters.slice(0, -1) : '';
      persist(); update(); focusNext();
    });
    this.bind(s, '[data-signal="hint"]', () => { progress.hinted = true; persist(); update('Hint shown below.'); focusNext(); });
    this.bind(s, '[data-signal="decode"], [data-signal="reveal"]', b => {
      const result = decodeTransmission(progress, b.dataset.signal === 'reveal');
      persist(); update(result === 'incorrect' ? 'Signal does not match. Rearrange the letters, or use a hint.' : 'Choose all six letters first.');
      if (complete()) s.querySelector<HTMLElement>('.signal-message')!.focus();
    });
    this.bind(s, '[data-signal="back"]', () => this.closeTransmission());
    this.bind(s, '[data-signal="play"]', () => this.cb.play(false));
    update(); this.show('transmission'); this.focusFirst('transmission');
  }

  private closeTransmission(): void {
    if (this.transmissionReturn === 'results') {
      this.show('results'); this.focusFirst('results', '[data-act="transmission"]');
    } else this.cb.toTitle();
  }

  // ───────────────────────── Results ─────────────────────────

  showResults(sum: RunSummary, save: SaveData, touch: boolean, story: ResultsStory = { newLog: [] }, review?: RunReview, card?: { marks: MinuteMark[]; moments: readonly Moment[]; text: string; dare: string | null }): void {
    for (const t of this.resultTimers) window.clearTimeout(t);
    this.resultTimers = [];
    const r = sum.result;
    const s = this.screen('results');
    s.className = 'screen scrim-heavy';
    const coop = (r.players ?? 1) > 1 && !!r.team;
    const house = r.house ? ruleNames(r.house) : '';
    // The short storm is a run like any other: it moves the rank, and leads back to the long one.
    const short = isBreak(r.house);
    const row = isRow(r.house);
    // The next go is the rematch, wherever there is one to be had.
    const bell = house && !short ? '' : bellCall(save);
    const mode = short ? `${coop ? `Co-op · ${r.players} pilots · ` : ''}Another four minutes` : row ? `${coop ? `Co-op · ${r.players} pilots · ` : ''}Back to the front of the row` : house ? `${coop ? `Co-op · ${r.players} pilots` : 'Solo'} · Same house rules` : coop ? `Co-op · ${r.players} pilots` : r.daily ? 'Daily Run' : 'Solo · Normal run';
    this.coopMenus = coop;
    const killedBoss = r.bossesKilled.map((k) => ENEMIES[k].name).join(', ');
    const head = r.victory ? (coop ? 'Squad victory' : 'Victory') : story.retreat ? 'Retreated' : coop ? 'Squad down' : 'Ship lost';
    // The best of the captains on this device who were passed for the first time.
    const past = house || !sum.among ? undefined : freshlyPassed(save, r.score, sum.among).at(-1);
    const stamps = [
      sum.row?.best && sum.row.before ? (r.victory ? 'NEW BEST TIME' : 'FURTHEST YET') : '',
      sum.newBest.score && !sum.row ? (coop ? 'NEW SQUAD BEST' : 'NEW BEST SCORE') : '',
      sum.daily?.best && r.daily ? 'DAILY BEST' : '',
      past ? `AHEAD OF ${esc(past.short)}` : '',
      sum.newBest.time && !sum.newBest.score ? (coop ? 'LONGEST RUN · ANY MODE' : 'LONGEST RUN') : '',
    ].filter(Boolean);
    const goal = nextWorkshopGoal(save);
    const affordable = affordableUpgrades(save);
    const need = rankXpNeeded(save.rank);
    const missions = save.missions
      .map((m) => {
        const k = Math.min(1, m.progress / m.target);
        return `<div class="mission"><span class="m-text">${esc(missionText(m))}</span><span class="m-reward">+${missionReward(m.tier)} ◈</span><div class="meter"><i style="width:${(k * 100).toFixed(1)}%"></i></div></div>`;
      })
      .join('');
    const level = sum.storm.level;
    const weather = level > 0 ? ` · Storm Level ${level}` : '';
    const news = !house || short ? doorNews(save) : null;
    const carpet = sum.row?.trail ? [`<div class="unlock"><b>NEW TRAIL</b><span>The ${TRAILS.carpet.name}, for walking down the whole row. Find it in Settings.</span></div>`] : [];
    const unlocks = [
      ...(news ? [`<div class="unlock door-unlock"><b>${esc(news.name)}</b><span>${esc(news.text)}</span></div>`] : []),
      ...carpet,
      ...goalUnlocks(sum),
      nameUnlocks(sum.names, save),
      ...story.newLog.map(
        (e) =>
          `<div class="unlock log-unlock"><b>NEW LOG ENTRY</b><span>${esc(e.title)}</span><button class="btn btn-sm" data-log="${esc(e.id)}">Read</button></div>`,
      ),
      ...trophyUnlocks(sum.trophies),
      ...sum.rankUps.map((u) => `<div class="unlock"><b>RANK ${u.rank}</b><span>${esc(u.reward)}</span></div>`),
    ].join('');

    s.innerHTML = `<div class="sub">
      <div class="results-head">
        ${coop ? '' : '<div class="res-ship" aria-hidden="true"></div>'}
        <div>
          <div class="eyebrow">${head} · ${formatTime(r.time)}${coop ? ` · Co-op · ${r.players} captains` : ''}${r.daily ? ' · Daily Run' : ''}${weather}${house ? ` · ${esc(house)}` : ''}${r.assisted ? ' · With a helping hand' : ''}</div>
          ${!coop && r.names?.[0] ? `<div class="hull-name">${esc(shipName(r.names[0]))}</div>` : ''}
          <div class="big-score" id="res-score">${r.row ? rowText(r.row.falls, r.row.of) : 0}</div>
          <div class="dim">${
            r.row
              ? `${sum.row!.before ? `${sum.row!.best ? 'Best until now' : 'Best'} ${rowText(sum.row!.before, r.row.of)}` : "Your first go at Captains' Row"} · ${formatNumber(r.score)} points`
              : house
              ? sum.prevBest.score > 0
                ? `${short ? 'Best Coffee Break' : 'Best with this mix'} ${formatNumber(Math.max(sum.prevBest.score, r.score))}`
                : short ? 'Your first Coffee Break' : 'The first run with this mix'
              : coop
              ? sum.prevBest.score > 0
                ? `Team score · squad best (${r.players} captains) ${formatNumber(Math.max(sum.prevBest.score, r.score))}`
                : `Team score · first ${r.players}-captain squad record`
              : sum.prevBest.score > 0
                ? `Best ${formatNumber(Math.max(sum.prevBest.score, r.score))}`
                : 'Your first score on the board'
          }</div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;align-items:flex-end">${stamps.map((t, i) => `<span class="stamp" style="animation-delay:${1.2 + i * 0.25}s">${t}</span>`).join('')}</div>
      </div>
      ${review?.cause ? `<p class="res-cause">${esc(review.cause)}${review.tip ? ` ${esc(review.tip)}` : ''}</p>` : ''}
      ${sum.nearMiss ? `<div class="near-miss">${esc(sum.nearMiss)}</div>` : ''}
      ${offersHelp(sum, save) && !story.retreat ? `<div class="res-help"><button class="btn btn-sm" data-act="assist">${HELP_OFFER}</button></div>` : ''}
      <div class="result-actions">
        <button class="btn btn-primary" data-act="again"><span>Play again<small>${mode}${weather}</small>${bell ? `<small class="bell-call">${esc(bell)}</small>` : ''}</span><span class="key">${touch ? 'TAP' : coop ? 'ENTER · E · Ⓐ' : 'ENTER'}</span></button>
        ${coop ? '<button class="btn" data-act="lobby">Back to the lobby</button>' : ''}
        ${row ? (coop ? '' : '<button class="btn" data-act="trials">Back to the Trials</button>') : house && !short ? '<button class="btn" data-act="house">Change the rules</button>' : !coop ? '<button class="btn" data-act="change-ship">Change ship · Normal run</button>' : ''}
        <button class="btn btn-gold" data-act="workshop"><span>Workshop</span><span class="meta">${affordable > 0 ? `<span class="badge">${affordable} READY</span>` : goal ? `${formatNumber(goal.missing)} ◈ to go` : ''}</span></button>
        ${!coop && save.crew.length > 0 ? `<button class="btn" data-act="captains">Who's next?</button>` : ''}
        <button class="btn" data-act="menu">Return to title</button>
      </div>
      ${rowResult(sum)}
      ${newShipsHtml(sum.unlockedShips, !coop)}
      ${bellResultHtml(sum.bell, save)}
      ${reelBoxHtml(card?.moments ?? [])}
      ${sum.mates.some((m) => m.first) ? mateResultHtml(sum.mates, save) : ''}
      ${unlocks ? `<div class="res-news">${unlocks}</div>` : ''}
      ${coop || house ? '' : boardResultHtml(sum.board, save, sum.among)}
      ${sum.mates.some((m) => m.first) ? '' : mateResultHtml(sum.mates, save)}
      ${!coop && !r.daily && save.transmission?.unlocked ? '<div class="panel signal-invite"><span>A transmission is available. Decode it now or come back from the title screen.</span><button class="btn" data-act="transmission">Transmission · Optional</button></div>' : ''}
      ${story.taunt ? `<div class="res-taunt" style="--cc:${story.taunt.speaker.color}">${portrait(story.taunt.speaker, 'md')}<div><div class="res-taunt-name">${esc(story.taunt.speaker.name)}</div><q>${esc(story.taunt.text)}</q></div></div>` : ''}
      ${!story.taunt && story.quip ? `<div class="res-quip" style="--cc:${story.quip.speaker.color}">${portrait(story.quip.speaker, 'sm')}<div><span class="res-quip-name">${esc(story.quip.speaker.name)}</span><q>${esc(story.quip.text)}</q></div></div>` : ''}
      ${coop ? this.coopTable(r) + (house ? '' : boardResultHtml(sum.board, save)) : ''}
      <div class="results-grid">
        <div class="panel">
          <div class="kpis">
            <div class="kpi"><b>${formatTime(r.time)}</b><span>Survived</span></div>
            <div class="kpi"><b>${r.level}</b><span>Level</span></div>
            <div class="kpi"><b>${formatNumber(r.kills)}</b><span>Destroyed</span></div>
            <div class="kpi"><b>${formatNumber(r.maxCombo)}</b><span>Best combo</span></div>
            <div class="kpi"><b>${coop ? r.perfectsTeam ?? r.perfects : r.perfects}</b><span>Perfect dashes</span></div>
            <div class="kpi"><b>${r.bossesKilled.length}</b><span>Bosses</span></div>
          </div>
          ${killedBoss ? `<p class="dim" style="margin:12px 0 0">Defeated: ${esc(killedBoss)}</p>` : ''}
          ${card ? `<div class="run-card"><div class="run-strip" role="img" aria-label="${esc(marksLabel(card.marks))}">${card.marks.map((m) => `<i class="${m}"></i>`).join('')}</div><button class="btn btn-sm" data-act="copy-card">Copy run card</button>${card.dare ? '<button class="btn btn-sm btn-gold" data-act="dare">Dare a friend</button>' : ''}</div>` : ''}
          <div style="margin-top:16px" ${house && !short ? 'hidden' : ''}>
            <div class="rank-row"><span class="eyebrow">Rank ${save.rank}</span><span class="dim num">+${formatNumber(sum.rankXpGained)} XP</span></div>
            <div class="meter" style="--c: var(--violet);margin-top:6px"><i id="res-rank" style="width:${sum.rankUps.length ? 0 : ((sum.rankXpBefore / need) * 100).toFixed(1)}%"></i></div>
          </div>
          ${sum.mastery.map(masteryGainHtml).join('')}
        </div>
        <div class="panel">
          <h3 style="margin-bottom:8px">Cores earned</h3>
          <div id="res-rewards">${sum.rewards.map((l, i) => `<div class="reward-line" style="animation-delay:${0.4 + i * 0.18}s"><span class="label">${esc(l.label)}</span><b class="cores">${formatNumber(l.amount)}</b></div>`).join('')}</div>
          <div class="reward-total"><span>Total</span><span class="cores" id="res-total">0</span></div>
          <div class="dim" style="margin-top:6px">Balance <span class="cores">${formatNumber(save.cores)}</span></div>
        </div>
      </div>
      ${review && !coop ? `<div class="panel res-review"><h3>Final build</h3><p>${review.weapons.map(esc).join(' · ')}</p>${review.equipment.length ? `<p class="dim">${review.equipment.map(esc).join(' · ')}</p>` : ''}${review.routes.length ? `<p class="dim">Route: ${review.routes.map(esc).join(' → ')}</p>` : ''}${review.modules.length ? `<p class="dim">Modules: ${review.modules.map(esc).join(' + ')}</p>` : ''}${review.goal ? `<div class="res-goal"><h3>${esc(review.goal.title)}</h3><p>${esc(review.goal.detail)}</p></div>` : ''}</div>` : ''}
      ${house ? '' : `<div class="panel"><div class="rank-row"><h3>Missions</h3></div>${missionDoneHtml(sum.missionsCompleted)}${missions}</div>`}
      ${featsHtml(sum.achievements)}
    </div>`;

    paintMates(s, save);
    s.querySelectorAll<HTMLElement>('[data-new-ship]').forEach((n) => {
      const id = n.dataset.newShip as ShipId;
      n.appendChild(this.shipArt(id, SHIPS[id].color));
    });
    s.querySelector('.res-ship')?.appendChild(this.shipArt(r.ship, paintOf(r.ship, wornPaint(save, r.ship)).color));
    s.querySelectorAll<HTMLElement>('[data-pilot-ship]').forEach(n => {
      const i = Number(n.dataset.pilotShip), pilot = r.team?.[i];
      if (pilot) n.appendChild(vesselIcon(this.vessels, pilot.ship, pilotColor(i), 56));
    });
    this.bind(s, '[data-act="again"]', () => {
      if (this.inGrace()) return;
      if (coop) this.cb.again();
      else if (short || row) this.cb.flyShape(short ? 'coffee' : 'row');
      else if (house) this.cb.flyHouse(false);
      else this.cb.play(r.daily);
    });
    this.bind(s, '[data-fly]', (b) => {
      if (this.inGrace()) return;
      this.cb.selectShip(b.dataset.fly as ShipId);
      if (short) this.cb.flyShape('coffee');
      else this.cb.play(false);
    });
    this.bind(s, '[data-act="assist"]', (b) => {
      if (this.inGrace()) return;
      const assist: Assist = save.settings.assist ? 0 : 1;
      this.cb.settingsChanged({ ...save.settings, assist });
      b.textContent = assist ? 'Helping hand is on. Press again to turn it off' : HELP_OFFER;
    });
    this.bind(s, '[data-act="workshop"]', () => this.showWorkshop(save));
    this.bind(s, '[data-act="mates"]', () => { if (!this.inGrace()) this.showHangar(save, !coop); });
    this.bind(s, '[data-act="lobby"]', () => { if (!this.inGrace()) this.cb.regroup(); });
    this.bind(s, '[data-act="house"]', () => { if (!this.inGrace()) this.showHouse(save); });
    this.bind(s, '[data-act="trials"]', () => { if (!this.inGrace()) this.cb.openTrials(); });
    this.bind(s, '[data-act="change-ship"]', () => { if (!this.inGrace()) this.showHangar(save, true); });
    this.bind(s, '[data-act="transmission"]', () => { if (!this.inGrace()) this.showTransmission(save); });
    this.bind(s, '[data-act="storm"]', () => {
      if (this.inGrace()) return;
      this.cb.setStorm(sum.storm.opened ?? save.storm.level);
      this.showStorm(save);
    });
    this.bind(s, '[data-act="guide"]', () => this.showLog(save, { tab: 'guide' }));
    this.bind(s, '[data-act="board"]', () => this.showLog(save, { tab: 'board' }));
    this.bind(s, '[data-act="bridge"]', () => { if (!this.inGrace()) this.showLog(save, { tab: 'bridge', focus: '.bridge-bell' }); });
    this.bindReel('results');
    this.bind(s, '[data-act="copy-card"]', (b) => {
      if (card) void this.copyCard(card.text, b);
    });
    this.bind(s, '[data-act="dare"]', (b) => {
      if (card?.dare) void this.sendDare(card.dare, b);
    });
    this.bind(s, '[data-act="captains"]', () => this.showCaptains(save));
    this.bind(s, '[data-act="menu"]', () => this.cb.toTitle());
    this.bind(s, '[data-log]', (b) => this.showLog(save, { entry: b.dataset.log }));
    this.bind(s, '[data-act="registry"]', () => this.showLog(save, { tab: 'names' }));
    this.renderTopbar(save);
    this.show('results');

    this.focusFirst('results', '[data-act="again"]');

    // Count-up animations.
    const scoreEl = $(s, '#res-score');
    const totalEl = $(s, '#res-total');
    const dur = 1100;
    const start = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - start) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      if (!r.row) scoreEl.textContent = formatNumber(r.score * e);
      totalEl.textContent = formatNumber(sum.totalCores * Math.min(1, k * 1.2));
      if (k < 1) {
        this.cb.sfx.countUp(e);
        requestAnimationFrame(step);
      } else if (sum.row ? sum.row.best : sum.newBest.score) {
        this.cb.sfx.fanfare();
      }
    };
    requestAnimationFrame(step);
    const rankBar = s.querySelector<HTMLElement>('#res-rank');
    this.resultTimers.push(
      window.setTimeout(() => {
        if (rankBar) rankBar.style.width = `${((save.rankXp / need) * 100).toFixed(1)}%`;
        if (sum.rankUps.length) this.cb.sfx.rankUp();
      }, 900),
    );
  }

  /** Which screen the highlights belong to: the results of a run, or the end of a Trial or a dare. */
  private bindReel(home: 'results' | 'trialend'): void {
    const s = this.screen(home);
    this.reelHome = home;
    this.bind(s, '[data-act="reel"]', () => { if (!this.inGrace()) this.cb.watchReel(false); });
    this.bind(s, '[data-act="postcard"]', () => { if (!this.inGrace()) this.cb.photograph(0); });
    this.bind(s, '[data-act="clip"]', (b) => {
      const saved = this.cb.saveClip();
      if (!saved && !this.inGrace()) this.cb.watchReel(true);
      else void saved?.then((how) => { if (how === 'saved') b.textContent = 'Saved. Save again'; });
    });
  }

  /** The results screen's box: how far the highlights are, then the button to watch them. */
  reelProgress(reel: Reel): void {
    const box = this.screen(this.reelHome).querySelector<HTMLElement>('.res-reel');
    if (box) paintReelBox(box, reel);
  }

  showReel(moments: readonly Moment[], i: number, time: number, recording: boolean): void {
    const s = this.screen('reel');
    const first = this.current !== 'reel';
    if (first) {
      s.className = 'screen reel';
      s.innerHTML = reelHtml(moments, recording);
      this.bind(s, '[data-act="reel-close"]', () => this.cb.closeReel());
      // The rest of the picture is one big "next".
      s.onclick = (e) => { if (!(e.target as HTMLElement).closest('button')) this.cb.cutReel(1); };
      this.show('reel');
      (document.activeElement as HTMLElement | null)?.blur?.();
    }
    paintReel(s, moments, i, time);
  }

  reelAt(k: number): void {
    this.screen('reel').style.setProperty('--k', k.toFixed(3));
  }

  backToResults(button = '[data-act="reel"]'): void {
    this.show(this.reelHome);
    this.focusFirst(this.reelHome, button);
  }

  /** For the ships on a stamp. */
  get art(): VesselArt {
    return this.vessels;
  }

  /** The camera is out: the moment plays underneath. */
  showPhoto(m: Moment, touch: boolean): void {
    const s = this.screen('photo');
    s.className = 'screen reel photo';
    s.innerHTML = photoHtml(m, touch);
    this.bind(s, '[data-act="photo-close"]', () => this.cb.closePhoto());
    s.onclick = (e) => { if (!(e.target as HTMLElement).closest('[data-act="photo-close"]')) this.cb.snap(); };
    this.show('photo');
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.announce(m.title);
  }

  showPostcard(card: Postcard, more: boolean, touch: boolean): void {
    const s = this.screen('postcard');
    const own = window.top === window;
    s.className = 'screen modal scrim-heavy postcard';
    s.innerHTML = postcardHtml(more, touch, own);
    const img = s.querySelector('img')!;
    const develop = (): void => {
      paintPin();
      img.src = card.data;
      img.alt = card.text;
    };
    const pinBtn = s.querySelector<HTMLButtonElement>('[data-act="pin"]')!;
    const paintPin = (): void => {
      const full = fridge().length >= FRIDGE_ROOM;
      pinBtn.disabled = full;
      pinBtn.textContent = full ? 'The fridge is full' : 'Put it on the fridge';
      pinBtn.title = full ? "Take a card down in the Ship's Log to make room" : '';
    };
    paintPin();
    this.leaveCard = () => this.backToResults('[data-act="postcard"]');
    img.width = card.canvas.width;
    img.height = card.canvas.height;
    develop();
    this.bind(s, '[data-act="pin"]', () => {
      if (this.inGrace()) return;
      const hung = pin({ img: card.print(), text: card.text });
      pinBtn.disabled = true;
      pinBtn.textContent = hung ? "On the fridge, in the Ship's Log" : 'The magnet would not hold';
      if (hung) this.announce(pinBtn.textContent);
      this.focusFirst('postcard', '[data-act="back"]');
    });
    this.bind(s, '[data-act="save"]', (b) => {
      if (this.inGrace()) return;
      void saveFile(pictureOf(img.src), `shardstorm-postcard-${formatTime(card.info.time).replace(':', '-')}`).then((how) => { if (how === 'saved') b.textContent = 'Saved. Save again'; });
    });
    this.bind(s, '[data-act="line"]', () => {
      card.turn();
      develop();
      this.announce(card.line.text);
    });
    this.bind(s, '[data-act="retake"]', () => { if (!this.inGrace()) this.cb.photograph(0); });
    this.bind(s, '[data-act="next"]', () => { if (!this.inGrace()) this.cb.photograph(1); });
    this.bind(s, '[data-act="back"]', () => { if (!this.inGrace()) this.leaveCard(); });
    this.show('postcard');
    this.focusFirst('postcard');
  }

  /** The video is done: the button that made it now saves it. */
  clipReady(bytes: number): void {
    const b = this.screen(this.reelHome).querySelector<HTMLButtonElement>('[data-act="clip"]');
    if (!b) return;
    b.textContent = `Save video · ${(bytes / 1e6).toFixed(1)} MB`;
    b.classList.add('btn-gold');
    if (this.current === this.reelHome) b.focus({ preventScroll: true });
  }

  /** Phones have a share sheet; everywhere else the message goes on the clipboard. */
  private async sendDare(text: string, button: HTMLElement): Promise<void> {
    if (window.matchMedia('(pointer: coarse)').matches && navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch (e) {
        if ((e as DOMException).name === 'AbortError') return;
      }
    }
    await this.copyCard(text, button, 'Copied. Now send it!', 'Dare copied');
  }

  private async copyCard(text: string, button: HTMLElement, done = 'Copied', said = 'Run card copied'): Promise<void> {
    if (await copyText(text)) {
      button.textContent = done;
      this.announce(said);
      return;
    }
    // No clipboard here: show the card so it can be selected by hand.
    const pre = el(`<pre class="run-text" tabindex="0">${esc(text)}</pre>`);
    button.replaceWith(pre);
    window.getSelection()?.selectAllChildren(pre);
  }

  /** Co-op results: an award each, then one row per pilot. */
  private coopTable(r: RunSummary['result']): string {
    const team = r.team ?? [];
    const awards = (r.awards ?? []).map((a, i) => awardHtml(a, i, this.pilotTag(i, team[i]!.ship), pilotColor(i))).join('');
    const rows = team
      .map(
        (t, i) => `<tr style="--pc:${pilotColor(i)}">
          <td><span class="pilot-ship" aria-hidden="true" data-pilot-ship="${i}"></span>${this.pilotTag(i, t.ship)}${r.names?.[i] ? `<span class="hull-name">${esc(shipName(r.names[i]!))}</span>` : ''}</td>
          <td class="num">${formatNumber(t.kills)}</td>
          <td class="num">${formatNumber(t.damage)}</td>
          <td class="num">${t.perfects}</td>
          <td class="num">${t.downs}</td>
          <td class="num">${t.revivesGiven}</td>
        </tr>`,
      )
      .join('');
    return `<div class="panel coop-panel">
      <div class="rank-row"><h3>Squadron report</h3><span class="eyebrow">${team.length} captains</span></div>
      ${awards ? `<ol class="award-row">${awards}</ol>` : ''}
      <div class="coop-scroll"><table class="coop-table">
        <thead><tr><th>Captain</th><th><span class="th-long">Destroyed</span><span class="th-short">Kills</span></th><th>Damage</th><th>Perfect</th><th>Downs</th><th>Revives</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
    </div>`;
  }

  setCoresTopbar(save: SaveData): void {
    this.renderTopbar(save);
  }

  // ───────────────────────── Opening crawl ─────────────────────────

  /** What the briefing leads to. Changed while it plays when there is another save by now. */
  afterCrawl: () => void = () => undefined;

  /** Plays the opening briefing over the attract mode; `then` runs once it closes. */
  showCrawl(then: () => void): void {
    this.crawl?.close();
    this.afterCrawl = then;
    const s = this.screen('crawl');
    s.className = 'screen crawl-screen';
    s.innerHTML = '';
    this.show('crawl');
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.crawl = new OpeningCrawl(s, {
      title: STORY.intro.title,
      paragraphs: STORY.intro.paragraphs,
      tick: () => this.cb.sfx.tick(0.25),
      onDone: () => {
        this.crawl = null;
        this.afterCrawl();
      },
    });
  }

  get crawlOpen(): boolean {
    return !!this.crawl?.isOpen;
  }

  // ───────────────────────── Ship's Log ─────────────────────────

  private narrow(): boolean {
    return typeof matchMedia !== 'undefined' && matchMedia('(max-width: 860px)').matches;
  }

  /** Closes the phone-width log reader sheet; returns true if one was open (never on wide layouts). */
  private closeLogReader(): boolean {
    const split = this.screen('log').querySelector('.log-split.reading');
    if (!split || !this.narrow()) return false;
    split.classList.remove('reading');
    this.screen('log').querySelector<HTMLElement>(`[data-entry="${this.logEntry ?? ''}"]`)?.focus({ preventScroll: true });
    return true;
  }

  showLog(save: SaveData, opts: { tab?: LogTab; entry?: string; read?: boolean; focus?: string } = {}): void {
    if (opts.tab) this.logTab = opts.tab;
    // Something to read comes before a look around.
    else if (this.current !== 'log' && unseenLogCount(save) > 0) this.logTab = 'entries';
    if (opts.entry) {
      this.logTab = 'entries';
      this.logEntry = opts.entry;
    }
    const s = this.screen('log');
    s.className = 'screen scrim-heavy';
    const rows = logbookView(save);
    const unlockedCount = rows.filter((r) => r.unlocked).length;
    if (!this.logEntry || !rows.some((r) => r.entry.id === this.logEntry)) {
      this.logEntry = (rows.find((r) => r.unlocked && !r.seen) ?? rows.find((r) => r.unlocked) ?? rows[0])?.entry.id ?? null;
    }
    // The reader is on screen on wide layouts, or when explicitly opened on narrow ones
    // (only there is it a sheet that Esc/back closes first).
    const reading = (!!opts.read || !!opts.entry) && this.narrow();
    const readerVisible = this.logTab === 'entries' && (reading || !this.narrow());
    const sel = rows.find((r) => r.entry.id === this.logEntry);
    if (readerVisible && sel?.unlocked && !sel.seen) {
      markLogSeen(save, sel.entry.id);
      sel.seen = true;
      this.cb.storyChanged();
    }

    const cards = fridge();
    if ((this.logTab === 'fridge' && cards.length === 0) || (this.logTab === 'names' && registered(save) === 0)) this.logTab = 'entries';
    const tabs: [LogTab, string, string][] = [
      ['bridge', 'The bridge', `${trophiesWon(save)}/${TROPHY_KINDS.length}`],
      ['entries', 'Entries', `${unlockedCount}/${rows.length}`],
      ['heard', 'Overheard', String(heardCount(save))],
      ['guide', 'Field Guide', `${guideFound(save)}/${GUIDE.length}`],
      ...(registered(save) > 0 ? [['names', 'Registry', `${registered(save)}/${REGISTRY_SIZE}`] as [LogTab, string, string]] : []),
      ['board', 'Fleet Board', save.board.best > 0 ? ordinal(boardPlace(save.board.best)) : '–'],
      ['paws', 'Paw prints', `${pawsFound(save)}/${PAWS.length}`],
      // The door is only worth opening once something hangs on it.
      ...(cards.length > 0 ? [['fridge', 'Fridge', String(cards.length)] as [LogTab, string, string]] : []),
      ['cast', 'Crew & cast', String(STORY.characters.length - SHIP_IDS.length + knownShips(save).length)],
      ['fleet', 'Vessels', String(knownShips(save).length)],
    ];
    const tabHtml = tabs
      .map(
        ([id, label, meta]) =>
          `<button class="tab${this.logTab === id ? ' on' : ''}" role="tab" aria-selected="${this.logTab === id}" data-tab="${id}"><span>${label}</span><span class="tab-meta">${
            id === 'entries' && unseenLogCount(save) > 0 ? `<span class="badge badge-ice">${unseenLogCount(save)} NEW</span>` : `<span class="count">${meta}</span>`
          }</span></button>`,
      )
      .join('');

    let body = '';
    if (this.logTab === 'bridge') body = bridgeHtml(save, cards, this.visits++);
    else if (this.logTab === 'entries') body = this.logEntriesHtml(rows, reading);
    else if (this.logTab === 'heard') body = heardHtml(save);
    else if (this.logTab === 'guide') body = guideHtml(save);
    else if (this.logTab === 'names') body = registryHtml(save);
    else if (this.logTab === 'board') body = boardHtml(save);
    else if (this.logTab === 'paws') body = pawsHtml(save);
    else if (this.logTab === 'fridge') body = fridgeHtml(cards);
    else if (this.logTab === 'cast') body = this.castHtml(save);
    else body = this.fleetHtml(save);

    s.innerHTML = `<div class="sub log-screen">
      <div class="sub-head"><div><div class="eyebrow">Allied Beacon Fleet · Archives</div><h2>Ship's Log</h2></div>
        <div class="head-actions"><button class="btn btn-sm btn-violet" data-act="intro"><span>Replay briefing</span><span aria-hidden="true">▶</span></button><button class="btn btn-sm" data-act="back">Back <span class="key">ESC</span></button></div></div>
      <div class="tabs" role="tablist">${tabHtml}</div>
      ${body}
    </div>`;

    this.bind(s, '[data-act="back"]', () => this.cb.toTitle());
    this.bind(s, '[data-act="intro"]', () => this.showCrawl(() => this.showLog(save)));
    this.bind(s, '[data-tab]', (b) => {
      this.logTab = b.dataset.tab as LogTab;
      this.showLog(save);
      this.focusFirst('log', `[data-tab="${this.logTab}"]`);
    });
    this.bind(s, '[data-entry]', (b) => {
      this.logEntry = b.dataset.entry!;
      this.showLog(save, { read: true });
      const reader = this.narrow() ? s.querySelector<HTMLElement>('[data-act="close-reader"]') : s.querySelector<HTMLElement>(`[data-entry="${this.logEntry}"]`);
      reader?.focus({ preventScroll: true });
    });
    if (this.logTab === 'bridge') this.bindBridge(s, save, cards.length);
    this.bind(s, '[data-pinned]', (b) => this.showPinned(save, Number(b.dataset.pinned)));
    this.bind(s, '[data-act="close-reader"]', () => this.closeLogReader());
    this.bind(s, '[data-act="pet"]', (b) => {
      this.cb.pet();
      b.classList.remove('purr');
      void b.offsetWidth;
      b.classList.add('purr');
    });
    s.querySelectorAll<HTMLElement>('[data-art]').forEach((n) => {
      const id = n.dataset.art as ShipId;
      n.appendChild(this.shipArt(id, isShipUnlocked(save, id) ? SHIPS[id].color : '#4a4a66', !isShipUnlocked(save, id)));
    });
    this.renderTopbar(save);
    const wasLog = this.current === 'log';
    this.show('log');
    // Phones show only some of the tabs at a time.
    const strip = $(s, '.tabs'), on = $(s, '.tab.on');
    strip.scrollLeft = on.offsetLeft - strip.offsetLeft - (strip.clientWidth - on.offsetWidth) / 2;
    if (!wasLog) this.focusFirst('log', opts.focus ?? (opts.entry ? `[data-entry="${opts.entry}"]` : `[data-tab="${this.logTab}"]`));
  }

  /** One card off the fridge. */
  private showPinned(save: SaveData, i: number): void {
    const card = fridge()[i];
    if (!card) return;
    const s = this.screen('postcard');
    s.className = 'screen modal scrim-heavy postcard';
    s.innerHTML = pinnedHtml(card, window.matchMedia('(pointer: coarse)').matches, window.top === window);
    const back = (): void => this.showLog(save, { tab: 'fridge', focus: `[data-pinned="${i}"]` });
    this.leaveCard = back;
    this.bind(s, '[data-act="save"]', (b) => {
      void saveFile(pictureOf(card.img), 'shardstorm-postcard').then((how) => { if (how === 'saved') b.textContent = 'Saved. Save again'; });
    });
    this.bind(s, '[data-act="unpin"]', (b) => {
      if (!b.classList.contains('sure')) {
        b.classList.add('sure');
        b.textContent = 'Take it down for good?';
        return;
      }
      unpin(i);
      this.showLog(save, { tab: 'fridge' });
    });
    this.bind(s, '[data-act="back"]', back);
    this.show('postcard');
    this.focusFirst('postcard', '[data-act="back"]');
  }

  private logEntriesHtml(rows: ReturnType<typeof logbookView>, reading: boolean): string {
    const list = rows
      .map((r, i) => {
        const id = r.entry.id;
        const [cur, goal] = r.progress;
        const status = r.unlocked
          ? r.seen
            ? ''
            : '<span class="badge badge-ice">NEW</span>'
          : `<span class="log-lock" aria-label="Locked">🔒</span>`;
        return `<button class="log-row${r.unlocked ? '' : ' locked'}${id === this.logEntry ? ' sel' : ''}" data-entry="${esc(id)}">
          <span class="log-num">${String(i + 1).padStart(2, '0')}</span>
          <span class="log-row-main"><span class="log-row-title">${esc(r.entry.title)}</span>${
            r.unlocked ? '' : `<span class="log-hint">${esc(logbookHint(r.entry))}</span><span class="meter"><i style="width:${(logbookFraction(r.entry, cur, goal) * 100).toFixed(1)}%"></i></span>`
          }</span>${status}
        </button>`;
      })
      .join('');
    const idx = rows.findIndex((r) => r.entry.id === this.logEntry);
    const sel = rows[idx];
    let reader = '';
    if (sel) {
      const num = String(idx + 1).padStart(2, '0');
      if (sel.unlocked) {
        reader = `<div class="eyebrow">Entry ${num} · Ship's log</div>
          <h3 class="log-title">${esc(sel.entry.title)}</h3>
          <p class="log-text">${esc(sel.entry.text)}</p>
          <div class="log-sign">End of entry. Allied Beacon Fleet archives.</div>`;
      } else {
        const [cur, goal] = sel.progress;
        reader = `<div class="eyebrow">Entry ${num} · Encrypted</div>
          <h3 class="log-title">${esc(sel.entry.title)}</h3>
          <div class="log-cipher" aria-hidden="true">${cipher(sel.entry.text)}</div>
          <p class="log-unlock-hint"><b>To decrypt:</b> ${esc(logbookHint(sel.entry))}</p>
          ${progressLabel(sel.entry, cur, goal) ? `<div class="rank-row"><span class="eyebrow">Progress</span><span class="dim num">${progressLabel(sel.entry, cur, goal)}</span></div>` : ''}
          <div class="meter"><i style="width:${(logbookFraction(sel.entry, cur, goal) * 100).toFixed(1)}%"></i></div>`;
      }
    }
    return `<div class="log-split${reading ? ' reading' : ''}">
      <div class="log-list">${list}</div>
      <article class="panel log-reader" tabindex="0">
        <button class="btn btn-sm log-close" data-act="close-reader">Close</button>
        ${reader}
      </article>
    </div>`;
  }

  /** Everything on the bridge answers to a touch. */
  private bindBridge(s: HTMLElement, save: SaveData, cards: number): void {
    const says = $(s, '.bridge-says');
    paintMates(s, save);
    const turn = new Map<string, number>();
    const next = <T>(what: string, pool: readonly T[]): T => {
      const n = turn.get(what) ?? 0;
      turn.set(what, n + 1);
      return pool[n % pool.length]!;
    };
    const again = (e: HTMLElement, cls: string): void => {
      e.classList.remove(cls);
      void e.offsetWidth;
      e.classList.add(cls);
    };
    this.bind(s, '[data-act="stroke"]', (b) => {
      this.cb.pet();
      again(b, 'purr');
      says.innerHTML = lineHtml(next('cat', CAT_PETTED), save);
    });
    this.bind(s, '[data-act="ring"]', (b) => {
      if (save.bell.by) says.innerHTML = awayHtml(save);
      else {
        this.cb.ring();
        again(b, 'rung');
        says.innerHTML = lineHtml(next('bell', BELL_RUNG), save);
      }
    });
    this.bind(s, '[data-act="fridge"]', () => {
      if (cards > 0) this.showLog(save, { tab: 'fridge', focus: '[data-pinned="0"]' });
      else says.innerHTML = lineHtml(FRIDGE_EMPTY, save);
    });
    this.bind(s, '[data-act="catalogue"]', () => this.showWorkshop(save, '.pages .btn'));
    this.bind(s, '[data-thing]', (b) => {
      const id = b.dataset.thing as ThingId;
      const song = this.cb.thing(id);
      again(b, 'picked');
      if (id === 'disco') $(s, '.bridge').classList.toggle('dancing');
      if (id === 'cannon') burst(b, ['#ff5a72', '#ffc93c', '#7dffb2', '#7ff9ff', '#ff8fb8'], 40);
      if (id === 'popcorn') burst(b, ['#fff6d8', '#ffe08a'], 14);
      says.innerHTML = lineHtml(next(id, WISHES[id].lines), save, THINGS.find((t) => t.id === id)!.name, song ? `Now playing: ${song}.` : '');
    });
    this.bind(s, '[data-trophy]', (b) => {
      const kind = b.dataset.trophy as BossId;
      if (b.classList.contains('empty')) says.innerHTML = emptySpotHtml(kind);
      else says.innerHTML = lineHtml(next(kind, TROPHIES[kind].lines), save, TROPHIES[kind].name, trophyNote(save, kind));
      again(b, 'picked');
    });
  }

  private castHtml(save: SaveData): string {
    const group = (title: string, ids: string[]) => {
      const cards = ids
        .map((id) => characterById(id))
        .filter((c): c is CharacterDef => !!c)
        .map(
          (c) => {
            const quote = signatureLine(c.id);
            // Focusable so keyboard/gamepad navigation can scroll through the cast.
            const inner = `${portrait(c, 'md')}
            <div><h3>${esc(c.name)}</h3><div class="cast-role">${esc(castRole(c))}</div>${quote ? `<q class="cast-quote">${esc(quote)}</q>` : ''}</div>`;
            // The cat may be petted.
            return c.id === 'biscuit'
              ? `<button class="panel cast-card pet" data-act="pet" style="--cc:${c.color}">${inner}</button>`
              : `<div class="panel cast-card" tabindex="0" style="--cc:${c.color}">${inner}</div>`;
          },
        )
        .join('');
      return `<section class="cast-group"><div class="eyebrow">${esc(title)}</div><div class="grid-cards">${cards}</div></section>`;
    };
    const captains = knownShips(save).map((s) => STORY.pilots[s]);
    const unknown = SHIP_IDS.map((s) => STORY.pilots[s]).filter((id) => !captains.includes(id));
    const lattice: string[] = ['facetius', ...BOSS_IDS.filter((id) => id !== 'facetius')];
    const crew = STORY.characters.map((c) => c.id).filter((id) => !captains.includes(id) && !lattice.includes(id) && !unknown.includes(id));
    return `<div class="cast">
      ${group('Bridge crew', crew)}
      ${group('Captains of the fleet', captains)}
      ${group(STORY.enemyName, lattice)}
    </div>`;
  }

  private fleetHtml(save: SaveData): string {
    const cards = knownShips(save).map((id) => {
      const def = SHIPS[id];
      const v = STORY.vessels[id];
      const cap = characterById(STORY.pilots[id]);
      const unlocked = isShipUnlocked(save, id);
      return `<div class="panel card ship-card vessel${unlocked ? '' : ' locked'}" tabindex="0" style="--sc:${def.color}">
        <div class="ship-art" data-art="${id}"></div>
        <div class="ship-class">${esc(v.className)}</div>
        <h3 style="color:${def.color}">${esc(def.name)}</h3>
        ${cap ? `<div class="ship-captain">${portrait(cap, 'sm')}<span>${esc(cap.name)}</span></div>` : ''}
        <p class="ship-blurb">${esc(v.blurb)}</p>
        <div class="vessel-status">${unlocked ? 'In service' : `🔒 ${esc(def.unlockText)}`}</div>
      </div>`;
    }).join('');
    return `<p class="dim log-fleet-intro">${esc(STORY.fleetName)}: six small ships${knownShips(save).includes('carton') ? ' and a box' : ''} against ${esc(STORY.enemyName.replace(/^The /, 'the '))}. Choose yours in the Hangar.</p>
      <div class="grid-cards fleet">${cards}</div>`;
  }
}

/** A character's glyph in a chamfered portrait chip tinted with their colour. */
/** Progress text for a locked log entry ('' for yes/no unlocks). */
function progressLabel(entry: LogbookEntry, cur: number, goal: number): string {
  const k = entry.unlock.kind;
  if (k === 'boss' || k === 'ship') return '';
  if (k === 'time') return `${formatTime(cur)} / ${formatTime(goal)}`;
  return `${formatNumber(cur)} / ${formatNumber(goal)}`;
}

/** Scrambled stand-in text for an encrypted entry (stable per entry, keeps word shapes). */
function cipher(text: string): string {
  const glyphs = '▚▞▙▟▛▜░▒▓◇◈⌧';
  let h = 7;
  const words = text.split(/\s+/).slice(0, 34);
  return words
    .map((w) =>
      [...w]
        .map((ch) => {
          h = (h * 31 + ch.charCodeAt(0)) % 9973;
          return glyphs[h % glyphs.length];
        })
        .join(''),
    )
    .join(' ');
}
