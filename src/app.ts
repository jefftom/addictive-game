import { AudioEngine } from './audio/audio';
import { INPUT_SLOTS, deviceLabels, isPadSlot, padIndex, type InputSlot, type MenuAction } from './core/bindings';
import { Haptics } from './core/haptics';
import { Input } from './core/input';
import { hintKey, hintSteer, readLayout } from './core/keys';
import { onDash, seatAt } from './core/table';
import { clamp, formatNumber, formatTime } from './core/math';
import { Awake, BackGuard } from './core/phone';
import { Rng, dateKey, randomSeed } from './core/rng';
import { Between } from './game/between';
import { botInput, botPick, botResolvePending } from './game/bot';
import { MAX_PLAYERS } from './game/content/coop';
import { VICTORY_TIME } from './game/content/enemies';
import { DAWN, untilDawn } from './game/dawn';
import { LUNCHES, lunchText } from './game/content/lunch';
import { MATES } from './game/content/mates';
import { ULTS } from './game/content/ults';
import { RunLog } from './game/replay';
import { makeTrialConfig, makeRunConfig } from './game/runconfig';
import { shipName } from './game/content/names';
import { RULES, SHAPES } from './game/content/rules';
import { SHIPS, SHIP_IDS } from './game/content/ships';
import { MEDAL_NAMES, TRIALS, TRIAL_IDS } from './game/content/trials';
import type { Trial } from './game/trials';
import { PARTY_IDS } from './game/content/party';
import type { ControlInput, GameEvent, ModuleId, PartyCue, PartyId, Player, RuleId, ShipId, TrialId } from './game/types';
import { applyOffer, canJettison, christen, generateOffers, jettison, offerColor, offerRarity, offerText, offerTitle, type Offer } from './game/upgrades';
import { ultReady } from './game/ultimates';
import { World, type PickRequest } from './game/world';
import { checkAchievements } from './meta/achievements';
import { dailyInfo } from './meta/daily';
import { doorOpen } from './meta/doors';
import { isFound, mateAboard, setMate, strandedMate } from './meta/mates';
import { missionReward, missionText, missionsSatisfiedLive, refillMissions } from './meta/missions';
import { buyThing } from './meta/catalogue';
import { buyModule, toggleModule } from './meta/modules';
import { applyRun, buyUpgrade, coopBest, isShipUnlocked, unlockedShips, type RunSummary } from './meta/progression';
import { fittedUlt, paintOf, wornPaint } from './meta/mastery';
import { TRAILS } from './meta/rank';
import { LESSON, Lessons } from './meta/lessons';
import { Chase, RIVALS, type PaceLine } from './meta/board';
import { nameSquad, pilotName } from './meta/names';
import { CALL_SIGNS, cleanName, everyone, freeName, freeSeat, isMate, ladder, nameOf, newId, overtakenBy, settleIn, swapChairs } from './meta/captains';
import { applyHouse, houseBest, isBreak, surprise, tidyRules, toggleRule } from './meta/house';
import { isRow, rowClock } from './meta/row';
import { applyDare, dareConfig, dareFrom, dareLink, dareRival, dareText, keepDare } from './meta/dare';
import { decodeDare, encodeDare, type Dare } from './meta/darecode';
import { MomentTape, type Moment } from './meta/moments';
import { GhostRace, GhostTape, dailyPace, ghostFlies, trialGhost } from './meta/ghosts';
import { PAW, PAWS, PawTracker, findPaw, pawsFound, type PawId } from './meta/paws';
import { PLAYER_COLORS } from './game/content/coop';
import { Reel, ReelPlayer } from './meta/reel';
import { packCaptain, type Captain } from './meta/copy';
import { clearFridge, fillFridge, fridge } from './meta/fridge';
import { atSeat, takeSeat } from './meta/seat';
import { Comeback, KEEP_EVERY, KEEP_FROM, dropRun, finishRun, isFinished, keepRun, keptRun } from './meta/keep';
import { pictureOrder, postcardLines } from './meta/postcard';
import { nameState } from './meta/registry';
import { SquadTape, squadAwards } from './meta/awards';
import { RunTape, markStrip, runCard, type MinuteMark } from './meta/runcard';
import { applyTrial, trialOpen } from './meta/trials';
import { bookNight, bookRound, gamesOn, toggleGame } from './meta/party';
import { PASS_TALK, passLine } from './story/pass';
import { PASS, PASS_COLORS, PassGame, seatNames, type Turn } from './meta/pass';
import { PartyNight } from './meta/partynight';
import { resultFromWorld, type RunResult } from './meta/result';
import { clearSave, defaultSave, loadSave, saveKept, savedElsewhere, writeSave, type SaveData, type Settings } from './meta/save';
import { PlatformLink, type PresenceSnapshot } from './platform/link';
import { HomeScreen } from './platform/home';
import { platform as currentPlatform, type Platform } from './platform/platform';
import type { GalaxyEvent } from './render/galaxy';
import type { TurnHud } from './render/arenahud';
import { Renderer } from './render/renderer';
import { passedMate } from './story/crewmates';
import { StoryDirector, bossIdFromName, pickBossVictoryTaunt, pickGameOverQuip, sectorInfo } from './story/director';
import { checkLogbook, markIntroSeen, recordQuip } from './story/logbook';
import { endingOf, headToHead, markTold, recall, rememberRun } from './story/memory';
import { StoryRunLink } from './story/runlink';
import { hullLine } from './story/hull';
import { lunchLine } from './story/lunch';
import { MATE_STORY } from './story/mates';
import type { BossId } from './story/script';
import { CommsPanel, chatterAllows, gameplayUnder } from './ui/comms';
import { ruleNames } from './ui/house';
import { CoopLobby, type RosterDevice, type RosterEntry } from './ui/lobby';
import { reviewRun } from './ui/runreview';
import { earnTransmission } from './meta/transmission';
import { isWinter } from './meta/winter';
import { ClipRecorder, clipType, saveFile } from './ui/clip';
import { Postcard, takePicture } from './ui/postcard';
import { UI, type DesktopUi, type LobbyMouseAction, type ResultsStory, type ScreenId } from './ui/ui';

export const DT = 1 / 60;
const MAX_STEPS = 5;
const unveiled = (ev: GameEvent): boolean => ev.t === 'evolve' || ev.t === 'fusion';
/** On a screen exactly as fast as the simulation: how much of a tick is left over after each picture (the more, the fresher it is), and how fast it settles there. */
const FRESH = { left: 0.85, settle: 0.01, near: 0.001 } as const;
/** Milliseconds a frame can spare for putting a run together again while a menu is read: more where frames are long anyway. */
const aside = (realDt: number): number => clamp(realDt * 350, 6, 20);
/** Seconds a bot pilot "thinks" on a co-op level-up before picking. */
const BOT_PICK_DELAY = 0.6;
/** Seconds between a ship's first evolution and its name, and how much longer that waits for a quiet moment. */
const NAME_AFTER = 3.4;
const NAME_PATIENCE = 6;
/** Seconds between two rounds of party games. */
const BOARD_TIME = 6;
/** Seconds the picture stands still when something lands. */
const PARTY_STOP: Partial<Record<PartyCue, number>> = { hit: 0.035, clash: 0.06, out: 0.07, pass: 0.03, boom: 0.1, burn: 0.05, splat: 0.05, return: 0.05 };
/** Screens on which nobody may touch the phone for a while. */
const AWAKE: ReadonlySet<ScreenId> = new Set(['hud', 'levelup', 'board', 'reel']);
/** Set once this device has been told that the game can go on its home screen. */
const HOME_KEY = 'shardstorm.home';

type State = 'title' | 'lobby' | 'playing' | 'levelup' | 'paused' | 'victory' | 'dying' | 'results' | 'board';

const isRosterDevice = (d: string): d is RosterDevice => d === 'bot' || (INPUT_SLOTS as readonly string[]).includes(d);

export class App {
  private readonly renderer: Renderer;
  private readonly audio = new AudioEngine();
  private readonly input = new Input();
  private readonly haptics = new Haptics((pid) => this.input.outlet(pid));
  private readonly ui: UI;
  private save: SaveData;
  private state: State = 'title';
  private world: World | null = null;
  private attract: World;
  private attractRng = new Rng(randomSeed());
  private metaRng = new Rng(randomSeed());
  private last = 0;
  private acc = 0;
  private readonly between = new Between();
  private dyingT = 0;
  private offers: Offer[] = [];
  /** The pick on screen (whose, and whether it is a cache). */
  private currentPick: PickRequest | null = null;
  /** Live co-op run: devices and ships in pid order (null = solo). */
  private coop: { roster: RosterEntry[] } | null = null;
  /** The party games being played, and what goes with them: how long the picture holds its breath, and when the next round starts. */
  private night: PartyNight | null = null;
  /** Pass It On: the table, and whether whoever is flying has already been told that they lead. */
  private pass: PassGame | null = null;
  private led = false;
  private partyStop = 0;
  private boardT = 0;
  /** Co-op lobby while state === 'lobby'. */
  private lobby: CoopLobby | null = null;
  /** Roster of the last co-op run (results "Play again"). */
  private lastCoopRoster: RosterEntry[] | null = null;
  /** Per-pilot bot streams (bot pilots, autoplay, warp). */
  private botRngs: Rng[] = [];
  private botPickT = 0;
  /** Level-up: the next card picked is thrown out instead (see `toss`). */
  private tossing = false;
  /**
   * Pilots whose controller dropped and who have not been shown the
   * disconnect pause yet (a pad can drop on a level-up, victory or dying
   * screen; the pause then comes as soon as the run is back in play).
   */
  private lossPending = new Set<number>();
  /** Pilots named in the pause note on screen (so a reconnect can update it). */
  private pauseLost: number[] = [];
  private victoryShown = false;
  /** Seconds until the light holds, as of the last picture. */
  private left: number | null = null;
  private announced = new Set<string>();
  private missionCheckT = 0;
  private tutorialT = -1;
  private tutorialStage = 0;
  /** First-encounter advice (solo runs only), and how long the current line has been up (-1 = none). */
  private lessons: Lessons | null = null;
  private lessonT = -1;
  private sessionPlay = 0;
  private nextBreak = 3600;
  private fps = 60;
  private tape = new RunTape();
  /** Pilots whose ship is about to be told its name, and the seconds until then. */
  private unnamed: { pid: number; wait: number }[] = [];
  /** A trial's flight, and the race with the best one so far. */
  private ghostTape: GhostTape | null = null;
  private race: GhostRace | null = null;
  /** The run being flown, as what was done in it, and its best moments: the highlights are made from both. */
  private log: RunLog | null = null;
  private moments = new MomentTape();
  private paws = new PawTracker();
  /** The solo run being flown (src/meta/keep.ts). */
  private runId = '';
  /** The run that was left open, being put back together behind the title screen, with the climb and the lessons that go with it. */
  private back: { run: Comeback; chase: Chase | null; lessons: Lessons | null } | null = null;
  /** Its captain is waiting for it. */
  private returning = false;
  /** When the run being flown was last copied to the device. */
  private keptAt = 0;
  private pets = 0;
  /** Said that nothing is being kept. */
  private warned = false;
  private reel: Reel | null = null;
  private reelPaint: string | null = null;
  /** The highlights are on screen. */
  private showing: ReelPlayer | null = null;
  /** Recording them, and the video that came out of it. */
  private recorder: ClipRecorder | null = null;
  private clip: Blob | null = null;
  /** The moments worth a picture, best first, and which of them the camera is on. */
  private pictures: number[] = [];
  private pictureAt = 0;
  /** What the postcard may boast about. */
  private proud = '';
  /** The picture at the beat, kept in case nobody presses the button, and the press itself. */
  private atBeat: HTMLCanvasElement | null = null;
  private snap = false;
  private squadTape = new SquadTape();
  /** The climb up the Fleet Board; none in a Trial. */
  private chase: Chase | null = null;
  /** What the next launch is flown under. */
  private house: readonly RuleId[] = [];
  private dailyRun = false;
  /** The dare being flown. */
  private dare: Dare | null = null;
  private dailyDate = '';
  /**
   * Debug/testing: `?autoplay` lets the bot play; `?warp=N` fast-forwards N seconds of a run;
   * `?coop=N` starts an N-pilot run at once (kbA, kbB, then bots); `?bots` adds "Add bot" to the lobby;
   * `?storm=N` flies at that Storm Level whatever the save has open; `?trial=id` starts that trial at once.
   */
  private readonly debug = readDebugParams();
  private botRng = new Rng(1234);
  private autoPickT = 0;
  /** Story: one director per session on its own cosmetic stream; the link feeds it each frame. */
  private readonly storyRng = new Rng(randomSeed());
  private readonly story = new StoryDirector(this.storyRng);
  private readonly storyLink = new StoryRunLink(this.story);
  private readonly comms = new CommsPanel();
  /** Capital ship on the field when the run was lost (for the results taunt). */
  private killedBy: BossId | null = null;

  /** Web or desktop (Electron/Steam); the link reports achievements and rich presence to it. */
  private readonly platform: Platform;
  private readonly link: PlatformLink;
  /** Pilots of the last finished run (results-screen rich presence). */
  private lastRunPlayers = 1;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement, platform: Platform = currentPlatform(), fxCanvas: HTMLCanvasElement | null = null) {
    this.platform = platform;
    this.link = new PlatformLink(platform);
    this.renderer = new Renderer(canvas, fxCanvas);
    if (this.renderer.postfx) this.renderer.postfx.settings.quality = this.debug.fxq;
    this.renderer.onGalaxy = (e) => this.onGalaxy(e);
    this.renderer.duel = (kind, w) => {
      // Not in the highlights: that round is in the books by then.
      if (w !== this.world) return '';
      const [won, lost] = headToHead(this.save, kind, w);
      return won + lost === 0 ? 'FIRST MEETING' : `HEAD TO HEAD ${won} : ${lost}`;
    };
    this.save = loadSave();
    takeSeat(this.save.captain.seat);
    const nobody = !this.save.captain.id;
    if (nobody) this.save.captain.id = newId(this.metaRng);
    if (this.save.missions.length < 3) refillMissions(this.save, this.metaRng);
    if (!isShipUnlocked(this.save, this.save.ship)) this.save.ship = 'spark';
    this.applySettings(this.save.settings);
    // Saves from before the Ship's Log (or progress made outside a run) unlock their entries quietly.
    if (checkLogbook(this.save).length > 0 || nobody) writeSave(this.save);
    // Steam: re-sync what this save has already earned (offline play, pre-Steam saves).
    this.link.syncAchievements(Object.keys(this.save.achievements));

    this.input.attach(canvas);
    void readLayout();
    this.input.dashButtonHit = (x, y) => {
      const b = this.renderer.hud.dashButton;
      return this.renderer.hud.touch && Math.hypot(x - b.x, y - b.y) <= b.r * 1.25;
    };
    this.input.seatHit = (x, y) => {
      const t = this.renderer.seats, seat = t ? seatAt(t, y) : 0;
      return { seat, dash: !!t && onDash(t, seat, x, y) };
    };
    this.renderer.sticks = this.input.sticks;
    this.input.ultButtonHit = (x, y) => {
      const b = this.renderer.arena.ultButton;
      return this.renderer.hud.touch && !this.world?.trial && Math.hypot(x - b.x, y - b.y) <= b.r * 1.25;
    };
    this.input.onPadNav = (nav) => this.ui.padNav(nav);
    this.input.onMenu = (slot, action) => this.onMenu(slot, action);
    this.input.onSlotLost = (slot) => this.onSlotLost(slot);
    this.input.onPadsChanged = () => this.onPadsChanged();
    // Desktop (Electron) build: RightCtrl can be a kbB dash key (in a browser RightCtrl+W closes the tab).
    this.input.allowCtrlDash = platform.kind === 'desktop';

    this.ui = new UI(uiRoot, {
      play: (daily) => {
        if (this.state !== 'title' && this.state !== 'results') return;
        this.house = [];
        this.startRun(daily);
      },
      again: () => this.again(),
      openCoop: () => {
        this.house = [];
        this.openCoop();
      },
      setHouse: (change) => {
        if (change === 'surprise') surprise(this.save, this.metaRng);
        else if (change) toggleRule(this.save, change);
        else this.save.house.on = [];
        writeSave(this.save);
      },
      flyHouse: (coop) => {
        if (this.state !== 'title' && this.state !== 'results') return;
        this.house = this.save.house.on;
        if (coop) this.openCoop();
        else this.startRun(false);
      },
      flyShape: (id) => {
        if (this.state !== 'title' && this.state !== 'results') return;
        this.house = [id];
        this.startRun(false);
      },
      regroup: () => this.openCoop(this.present()),
      lobbyMouse: (slot, action) => this.lobbyMouse(slot, action),
      lobbyName: (slot, name) => {
        if (this.state !== 'lobby') return;
        if (cleanName(name)) this.lobby?.callThem(slot, cleanName(name));
        this.renderLobby();
      },
      lobbyShape: (id) => {
        if (this.state === 'lobby' && this.lobby?.setShape(id)) this.renderLobby();
      },
      lobbyCrew: (on) => {
        if (this.state === 'lobby' && this.lobby?.setCrew(on)) this.renderLobby();
      },
      openParty: () => this.openParty(),
      setParty: (change) => {
        if (typeof change === 'number') this.save.party.level = change;
        else toggleGame(this.save.party, change);
        writeSave(this.save);
      },
      flyParty: (gather) => {
        if (this.state !== 'title') return;
        if (gather) this.openCoop([], true);
        else this.startNight([{ device: 'kbA', ship: this.save.ship, assist: this.save.settings.assist }], true);
      },
      flyAcross: (crew) => {
        if (this.state !== 'title') return;
        const { ship } = this.save, other = SHIP_IDS.find((id) => id !== ship)!;
        this.startNight([{ device: 'kbA', ship }, { device: 'kbB', ship: other }], crew, true);
      },
      nextRound: () => this.nextRound(),
      openPass: () => this.openPass(),
      startPass: (names, rounds) => {
        this.save.party.crowd = names;
        writeSave(this.save);
        this.passOn(new PassGame(names, rounds, new Rng(this.debug.seed ?? randomSeed())));
      },
      flyTurn: () => {
        if (this.state === 'results' && this.pass) this.startRun(false, undefined, this.pass.game);
      },
      pickTurn: (id) => {
        this.pass?.pick(id);
        if (this.pass) this.passOn(this.pass);
      },
      passAgain: () => {
        if (this.pass) this.passOn(this.pass.again());
      },
      addBot: () => {
        if (this.lobby?.join('bot')) this.renderLobby();
      },
      pick: (i, slot) => this.pick(i, slot),
      reroll: (slot) => this.reroll(slot),
      toss: (slot) => this.toss(slot),
      resume: () => this.resume(),
      quitRun: () => (this.night || this.pass ? this.openParty() : this.world?.trial ? this.openTrials() : this.endRun()),
      openTrials: () => this.openTrials(),
      startTrial: (id) => this.startTrial(id),
      openDare: (dare) => this.openDare(dare),
      flyDare: (dare) => {
        const over = this.state === 'paused' && !!this.dare;
        // Starting over is not an attempt.
        if (over) this.dropMine();
        if (over || this.state === 'title' || this.state === 'results') this.startRun(false, undefined, null, dare);
      },
      continueOvertime: () => this.continueOvertime(),
      watchReel: (record) => this.watchReel(record),
      saveClip: () => (this.clip ? saveFile(this.clip, `shardstorm-${formatTime(this.world?.time ?? 0).replace(':', '-')}`) : null),
      photograph: (by) => this.photograph(by),
      snap: () => { this.snap = true; },
      closePhoto: () => this.closePhoto(),
      // A video is made in one go.
      cutReel: (by) => { if (!this.recorder) this.cutReel((this.showing?.index ?? 0) + by); },
      closeReel: () => this.closeReel(),
      cashOut: () => this.endRun(),
      buy: (id) => this.buy(id),
      module: (id) => this.module(id),
      selectShip: (id) => {
        this.save.ship = id;
        writeSave(this.save);
      },
      setStorm: (level) => {
        this.save.storm.level = Math.max(0, Math.min(this.save.storm.unlocked, level));
        writeSave(this.save);
      },
      fitUlt: (ship, ult) => {
        this.save.loadout.ult[ship] = ult;
        writeSave(this.save);
      },
      setMate: (id) => {
        if (setMate(this.save, id)) writeSave(this.save);
      },
      setPaint: (ship, paint) => {
        this.save.loadout.paint[ship] = paint;
        writeSave(this.save);
      },
      settingsChanged: (s) => {
        const felt = s.vibration !== this.save.settings.vibration;
        this.save.settings = s;
        this.applySettings(s);
        // The slider shows what it does.
        if (felt) this.haptics.feel({ deep: 0.7, fine: 0.7, ms: 90 });
        writeSave(this.save);
      },
      resetSave: () => {
        // The others on this device keep theirs, and this captain keeps the name on the chair.
        const { captain, crew } = this.save;
        clearSave();
        clearFridge();
        dropRun();
        this.back = null;
        this.save = { ...defaultSave(), captain, crew };
        refillMissions(this.save, this.metaRng);
        writeSave(this.save);
        this.applySettings(this.save.settings);
        this.toTitle();
      },
      captainOut: (seat) => {
        const save = everyone(this.save).find((c) => c.captain.seat === seat)!;
        return saveFile(new Blob([packCaptain({ save, cards: atSeat(seat, () => fridge()) })], { type: 'text/plain' }), `shardstorm-captain-rank-${save.rank}`);
      },
      today: () => dailyInfo().date,
      comeAboard: (captain) => this.comeAboard(captain),
      newCaptain: (name) => this.newCaptain(name),
      sitDown: (seat) => this.sitDown(seat),
      farewell: (seat) => {
        this.save.crew = this.save.crew.filter((c) => c.captain.seat !== seat);
        atSeat(seat, () => {
          clearFridge();
          dropRun();
        });
        // Nor are they on the list of who there is to pass in the run that is still open.
        this.back = null;
        writeSave(this.save);
      },
      openRun: (seat) => atSeat(seat, () => keptRun()?.at.time ?? null),
      callMe: (name) => {
        this.save.captain.name = cleanName(name);
        writeSave(this.save);
      },
      callSign: (not) => freeName(this.save, this.metaRng, not),
      toTitle: () => this.toTitle(),
      finishLater: () => this.finishLater(),
      carryOn: (go) => this.carryOn(go),
      pause: () => this.pause(),
      storyChanged: () => writeSave(this.save),
      pet: () => this.pet(),
      ring: () => {
        this.audio.toll(523, 0.17);
        this.haptics.feel({ deep: 0.2, fine: 0.8, ms: 160 });
      },
      order: (id) => this.settle(buyThing(this.save, id)),
      thing: (id) => (id === 'jukebox' ? this.audio.nextRecord() : this.audio.thing(id)),
      quiet: () => this.audio.stopRecord(),
      sfx: {
        hover: () => this.audio.uiHover(),
        click: () => this.audio.uiClick(),
        buy: () => this.audio.uiBuy(),
        deny: () => this.audio.uiDeny(),
        tick: (p) => this.audio.tick(p),
        countUp: (p) => this.audio.countUp(p),
        fanfare: () => this.audio.fanfare(),
        rankUp: () => this.audio.rankUp(),
        reveal: (r) => this.audio.reveal(r),
        flip: (r) => this.audio.flip(r),
      },
    }, this.desktopUi());
    platform.onFullscreenChange((on) => this.ui.fullscreenChanged(on));
    if (platform.kind === 'web') this.settleInBrowser();

    this.attract = this.newAttractWorld();
    this.onResize();
    window.addEventListener('resize', () => this.onResize());
    window.addEventListener('orientationchange', () => this.onResize());

    // Audio can only start after a user gesture.
    const unlock = () => {
      const fresh = !this.audio.ctx;
      this.audio.unlock();
      this.applySettings(this.save.settings);
      if (fresh) this.audio.music?.start(this.state === 'playing' ? 'game' : 'menu');
    };
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('keydown', unlock, { capture: true });

    window.addEventListener('storage', () => this.catchUp());
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this.catchUp();
      if (document.hidden) {
        if (this.state === 'playing') this.pause();
        else this.keep();
        this.audio.suspend();
      } else {
        this.audio.resume();
      }
    });
    // The last word a phone lets a page have before it closes it.
    window.addEventListener('pagehide', () => this.keep());
    window.addEventListener('blur', () => {
      if (this.state === 'playing') this.pause();
    });

    this.title();
    if (this.debug.party) this.startNight([{ device: 'kbA', ship: this.save.ship }], true, false, [this.debug.party]);
    else if (this.debug.coop >= 2) this.startDebugCoop(this.debug.coop);
    else if (this.debug.trial) this.startRun(false, undefined, this.debug.trial);
    else this.briefing(() => this.linkedDare());
  }

  /** What a browser needs to be told to leave a game in peace: Back is Escape, the screen stays on, and the files are kept. */
  private settleInBrowser(): void {
    const home = (this.ui.home = new HomeScreen(window, () => this.ui.homeChanged()));
    home.keepFiles();
    const awake = new Awake(navigator);
    // Inside somebody else's page, Back is theirs.
    const back = window.top === window ? new BackGuard(window, () => {
      const stays = this.ui.goBack();
      if (stays) back?.guard(this.ui.holdsBack);
      return stays;
    }) : null;
    this.ui.onShow = () => {
      back?.guard(this.ui.holdsBack);
      awake.set(AWAKE.has(this.ui.current));
    };
  }

  /** Once, when somebody has come back for more: the game can have an icon of its own. */
  private offerHome(): void {
    if (!this.ui.home?.way || this.save.stats.runs < 3) return;
    const { storage } = this.platform;
    if (storage.getItem(HOME_KEY)) return;
    storage.setItem(HOME_KEY, '1');
    this.ui.toast('Shardstorm can have its own icon, and start without a connection. Settings has the button', '⌂');
  }

  /** A captain's first launch: the opening briefing plays over the attract mode (replayable from the Ship's Log). */
  private briefing(then: () => void): void {
    if (this.save.story?.introSeen || this.debug.autoplay || this.debug.warp > 0) return then();
    this.ui.showCrawl(() => this.briefed(then));
  }

  private briefed(then: () => void): void {
    markIntroSeen(this.save);
    writeSave(this.save);
    if (this.state !== 'title') return;
    this.title();
    then();
  }

  start(): void {
    requestAnimationFrame((t) => {
      this.last = t;
      requestAnimationFrame(this.frame);
    });
  }

  // ───────────────────────── helpers ─────────────────────────

  /** Desktop-only UI (Quit to desktop, the fullscreen setting); null on the web. */
  private desktopUi(): DesktopUi | null {
    const p = this.platform;
    if (!p.canQuit) return null;
    return {
      steamDeck: p.info().steamDeck,
      fullscreen: () => p.info().fullscreen,
      setFullscreen: (on) => p.setFullscreen(on),
      // Writes any pending save to the file first, then asks the shell to quit.
      quit: () => p.quit(),
    };
  }

  /** What rich presence needs to know right now (read-only view of the app and the run). */
  private presenceSnapshot(): PresenceSnapshot {
    const w = this.world;
    const inRun = w !== null && this.state !== 'title' && this.state !== 'lobby' && this.state !== 'results';
    return {
      state: this.state,
      screen: this.ui.current,
      ship: inRun ? w.players[0]?.ship ?? this.save.ship : this.save.ship,
      run: inRun
        ? {
            time: w.time,
            sector: w.sector,
            players: w.players.length,
            overtime: w.victory && !w.director.row,
            boss: w.boss && !w.boss.dead ? bossIdFromName(w.boss.kind) : null,
            special: this.night ? 'party' : w.trial ? 'trial' : this.dare ? 'dare' : null,
          }
        : null,
      lastPlayers: this.lastRunPlayers,
    };
  }

  private isTouch(): boolean {
    return this.input.isTouch() || (typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches);
  }

  /** What fires each pilot's ultimate, for the HUD and callouts. */
  private ultKeys(): string[] {
    if (!this.coop) return [this.renderer.hud.touch ? 'TAP' : this.input.lastDevice === 'gamepad' ? 'Ⓨ' : hintKey(this.save.settings.keys, 'ult')];
    return this.coop.roster.map((r) => (r.device === 'bot' ? 'BOT' : deviceLabels(r.device, this.input.allowCtrlDash).ult));
  }

  /** Co-op needs keyboards or gamepads: hidden on touch-only devices unless a pad is connected. */
  private coopAvailable(): boolean {
    return !this.isTouch() || this.input.anyGamepad();
  }

  /** A pilot's on-screen position in device px (mouse steering). */
  private screenPos(p: Player): [number, number] {
    const [x, y] = this.renderer.worldToScreen(p.x, p.y);
    return [x * this.renderer.dpr, y * this.renderer.dpr];
  }

  /**
   * Galaxy warp cues: the audio riser on the spool, then the boom and the
   * sector title card on the punch. (The story's arrival comms come from the
   * sim's 'sector' event through the run link.)
   */
  private onGalaxy(e: GalaxyEvent): void {
    if (e.t === 'warp-spool') {
      this.audio.warpRiser(e.punchIn);
    } else if (e.t === 'warp-punch') {
      this.audio.warpBoom();
      const info = sectorInfo(e.to);
      this.renderer.showSectorCard(e.to, info.name, info.subtitle);
    }
  }

  private onResize(): void {
    this.renderer.table.across = !!this.world?.party && !!this.night?.across;
    const { halfW, halfH } = this.renderer.resize();
    for (const w of [this.world, this.attract]) {
      if (!w) continue;
      w.viewHalfW = halfW;
      w.viewHalfH = halfH;
    }
    this.log?.act({ t: 'view', halfW, halfH });
    this.input.stickRadius = this.renderer.hud.stickRadius ?? 56 * this.renderer.ui;
    const at = this.renderer.seats?.pause, { dpr } = this.renderer;
    this.ui.placePause(at ? { x: at.x / dpr, y: at.y / dpr } : null);
    this.input.releaseAll();
  }

  private applySettings(s: Settings): void {
    this.input.setKeys(s.keys);
    this.renderer.setLefty(s.lefty);
    this.renderer.hud.dashKey = hintKey(s.keys, 'dash');
    this.audio.setVolumes(s.master, s.music, s.sfx);
    this.haptics.level = s.vibration;
    this.renderer.settings = {
      shake: s.shake,
      gridMotion: s.gridMotion,
      flashes: s.flashes,
      damageNumbers: s.damageNumbers,
      showFps: s.showFps,
      trail: TRAILS[s.trail]?.color ?? TRAILS.default.color,
      crown: s.crown && !!this.save.achievements.facetius,
      winter: isWinter(s, new Date()),
      marks: s.marks,
    };
    document.body.classList.toggle('winter', this.renderer.settings.winter);
    document.body.classList.toggle('calm', !s.flashes);
    this.renderer.particles.density = s.flashes ? 1 : 0.6;
    this.renderer.setPostFx(s.postfx && !this.debug.noFx);
  }

  private newAttractWorld(): World {
    // Attract mode stays solo until the co-op renderer can show every pilot.
    const w = new World(makeRunConfig({ seed: randomSeed(), rank: 6, workshop: { might: 3, hull: 3 } }));
    const { halfW, halfH } = { halfW: this.renderer.cssW / 2 / this.renderer.scale, halfH: this.renderer.cssH / 2 / this.renderer.scale };
    w.viewHalfW = halfW;
    w.viewHalfH = halfH;
    this.renderer.setPaint(null);
    this.renderer.reset(w);
    return w;
  }

  // ───────────────────────── run lifecycle ─────────────────────────

  /**
   * Starts a run. Solo: exactly as before co-op. Co-op (`roster` with 2+
   * pilots): one ship per roster entry, every device reads only its own pilot,
   * no Daily (solo-only) and no tutorial.
   */
  private startRun(daily: boolean, roster?: RosterEntry[], trial: TrialId | null = null, dare: Dare | null = null, back: App['back'] = null): void {
    this.audio.unlock();
    const info = dailyInfo(back?.run.run.daily ?? undefined);
    const squad = roster && roster.length > 1 ? roster.slice(0, MAX_PLAYERS) : null;
    if (squad) daily = false;
    // The next solo run takes the place of the one that was left open.
    if (!back && !squad && !trial) this.bookKept();
    this.runId = squad || trial ? '' : newId(this.metaRng);
    const debugSeed = daily ? null : this.debug.seed;
    const seed = daily ? info.seed : debugSeed ?? randomSeed();
    const pass = trial ? this.pass : null;
    const cfg = back ? back.run.log.cfg : pass ? pass.config() : trial ? makeTrialConfig(trial) : dare ? dareConfig(dare) : makeRunConfig({
      seed,
      ship: squad ? squad[0]!.ship : this.save.ship,
      players: squad ? squad.map((r) => ({ ship: r.ship, ult: fittedUlt(this.save, r.ship), assist: r.assist })) : undefined,
      ult: fittedUlt(this.save, this.save.ship),
      assist: this.save.settings.assist,
      workshop: this.save.workshop,
      modules: this.save.modules.fitted,
      mate: mateAboard(this.save),
      rescue: strandedMate(this.save, seed),
      bell: this.save.bell.by,
      rank: this.save.rank,
      daily: daily ? info.modifier.id : null,
      house: this.debug.house ?? (daily ? [] : [...this.house]),
      storm: this.debug.storm ?? this.save.storm.level,
      lunch: doorOpen(this.save, 'lunch'),
    });
    this.dailyRun = daily;
    const house = daily ? [] : cfg.rules;
    this.dare = this.ui.dare = dare;
    this.dailyDate = info.date;
    this.coop = squad ? { roster: squad } : null;
    nameSquad(squad?.map((r) => r.name) ?? []);
    document.body.classList.toggle('coop-run', !!squad);
    this.lobby = null;
    this.currentPick = null;
    this.clearLoss();
    this.killedBy = null;
    this.ui.runGoal = null;
    this.botRngs = cfg.players.map((_, pid) => new Rng(debugSeed === null ? randomSeed() : cfg.seed ^ 0xabcdef ^ Math.imul(pid + 1, 0x9e3779b1)));
    if (debugSeed !== null) this.botRng = new Rng(cfg.seed ^ 0xabcdef);
    const best = trial || dare ? 0 : house.length > 0 ? houseBest(this.save, house, cfg.players.length)?.score ?? 0 : squad ? coopBest(this.save, squad.length) : daily ? this.save.daily.best[info.date] ?? 0 : this.save.stats.bestScore;
    const opts = { bestScore: best };
    this.world = back?.run.world ?? new World(cfg, opts);
    this.log = back?.run.log ?? new RunLog(cfg, opts);
    this.moments = back?.run.moments ?? new MomentTape();
    this.paws = back?.run.paws ?? new PawTracker();
    this.dropReel();
    this.unnamed = [];
    this.tape = back?.run.tape ?? new RunTape();
    this.keptAt = performance.now();
    this.squadTape = new SquadTape();
    const ghost = pass ? pass.ghost() : trial && this.save.settings.ghost ? trialGhost(this.save, trial) : null;
    this.ghostTape = trial ? new GhostTape() : null;
    this.race = ghost && new GhostRace(ghost);
    this.chase = back ? back.chase : trial ? null : this.newChase(house, daily ? info.date : null, dare, cfg.players.length);
    this.renderer.arena.chase = this.chase?.hud ?? null;
    this.lessons = back ? back.lessons : trial || squad || house.length > 0 ? null : new Lessons(this.save);
    this.lessonT = -1;
    this.renderer.hud.bestScore = best;
    this.renderer.arena.race = this.race;
    this.renderer.arena.row = houseBest(this.save, house, cfg.players.length)?.falls ?? null;
    this.renderer.arena.trialBest = trial ? this.save.trials[trial]?.best ?? null : null;
    this.renderer.arena.turn = pass && this.turnHud(pass);
    this.led = false;
    this.onResize();
    this.renderer.setPaint(pass ? PASS_COLORS[pass.up!]! : dare ? null : paintOf(cfg.ship, wornPaint(this.save, cfg.ship)).color);
    this.renderer.reset(this.world);
    this.renderer.ghosts.set(trial && ghostFlies(trial) ? ghost : null, this.world);
    this.acc = 0;
    // In Overtime the victory has been celebrated already.
    this.victoryShown = this.world.victory && this.world.time > VICTORY_TIME / this.world.pace + DAWN.for + 0.2;
    this.announced.clear();
    this.missionCheckT = 0;
    this.state = 'playing';
    this.input.setMode(squad ? 'coop' : 'solo', squad ? squad.map((r) => r.device).filter((d): d is InputSlot => d !== 'bot') : []);
    this.input.menuMode = 'none';
    this.input.releaseAll();
    this.input.gameActive = true;
    this.ui.showHud();
    this.audio.music?.start('game');
    this.comms.clear();
    this.comms.setRun(
      this.world.players.map((p) => p.ship),
      this.world.coop,
    );
    if (!trial) {
      const now = new Date();
      const { ship, mate, storm } = this.world.cfg;
      // A borrowed ship has no history with this crew, and a run for fun does not use one up.
      const memory = dare || house.length > 0 ? undefined : recall(this.save, { ship, mate: mate?.id ?? null, storm, coop: !!squad, daily, bell: cfg.bell, hour: now.getHours(), today: dateKey(now) });
      this.storyLink.startRun(this.world, {
        daily,
        short: isBreak(house),
        row: cfg.rules.includes('row') || undefined,
        back: !!back,
        overtime: this.victoryShown,
        winter: isWinter(this.save.settings, now),
        // The scene was for the launch. What the captains remember is still to come.
        memory: memory && back ? { ...memory, scene: null } : memory,
      });
    }
    if (back) {
      const { world: w } = this;
      w.slowmoScale = 1;
      for (const m of missionsSatisfiedLive(this.save, this.resultOf(w))) this.announced.add(`${m.def}:${m.tier}`);
      this.ui.runGoal = back.run.run.goal as typeof this.ui.runGoal;
      // A first run may still be owed its last lesson, the ultimate.
      this.tutorialStage = this.save.tutorialDone || w.players[0]!.run.ults > 0 ? 0 : 3;
      this.ui.tutorial(null);
      // It goes on here and nowhere else: a tab that still holds it as it was before is told so.
      finishRun(this.save, back.run.run.id);
      dropRun();
      this.pause();
      this.ui.settle();
      writeSave(this.save);
      return;
    }
    if (trial) {
      const def = TRIALS[trial];
      this.tutorialStage = 0;
      this.tutorialT = 0;
      this.ui.tutorial(def.text.toUpperCase(), def.tip);
    } else if (squad) {
      this.tutorialStage = 0;
      this.ui.tutorial(null);
      this.ui.toast(`Squad of ${squad.length} launched. Stick together: fly over a downed captain to revive them.`, '✦');
    } else if (!this.save.tutorialDone) {
      this.tutorialStage = 1;
      this.tutorialT = 0;
      this.ui.tutorial(this.isTouch() ? 'DRAG ANYWHERE TO MOVE' : `${hintSteer(this.save.settings.keys).join(' OR ').toUpperCase()} TO MOVE`, "Your ship's guns fire on their own");
    } else {
      this.tutorialStage = 0;
      this.ui.tutorial(null);
    }
    if (isBreak(house)) this.ui.toast(`${RULES.coffee.name}: ${squad ? 'The whole storm in four minutes. Every upgrade counts three times' : RULES.coffee.text}`, RULES.coffee.icon, true);
    else if (isRow(house)) this.ui.toast(`${RULES.row.name}: ${RULES.row.text}. Every upgrade counts twice`, RULES.row.icon, true);
    else if (house.length > 0) this.ui.toast(`House rules: ${ruleNames(house)}`, '⚄', true);
    if (daily) this.ui.toast(`Daily Run: ${info.modifier.name}, ${info.modifier.text}`, '☀', true);
    if (trial && ghost && !pass) {
      const { met } = this.save.ghosts, kind = ghostFlies(trial) ? 'ship' : 'gap';
      if (!met[kind]) this.ui.toast(kind === 'ship' ? 'The pale ship is you, on your best attempt so far' : '▲ is ahead of your best attempt so far, ▼ is behind it', '◌', true);
      met[kind] = true;
    }
    if (this.debug.warp > 0) {
      const w = this.world;
      while (w.time < this.debug.warp && !w.gameOver) {
        this.log.tick(w, w.coop ? w.players.map((_, i) => botInput(w, this.botRngs[i]!, { skill: 1 }, i)) : botInput(w, this.botRng, { skill: 1 }, 0));
        while (w.hasPendingPicks()) {
          const r = this.deal(w);
          if (!r) break;
          this.take(w, r.pid, this.offers.indexOf(botPick(w, this.offers, this.botRng, r.pid)));
        }
        this.tape.frame(w);
        this.moments.frame(w, this.log.ticks);
        this.ghostTape?.frame(w);
        if (w.coop) this.squadTape.frame(w, DT);
        w.events.length = 0;
      }
      w.hitstop = 0;
      w.slowmoT = 0;
      this.renderer.reset(w);
    }
  }

  private newChase(house: readonly RuleId[], daily: string | null, dare: Dare | null, pilots: number): Chase | null {
    if (house.length > 0) return null;
    if (dare) return new Chase(dare.line, [dareRival(dare)], 'THEM');
    // The Daily's best was flown under other rules than the best run on file, so it races its own.
    return new Chase(daily ? (this.save.settings.ghost ? dailyPace(this.save, daily) : null) : this.save.pace[String(pilots)] ?? null, pilots === 1 ? ladder(this.save, daily) : RIVALS);
  }

  // ───────────────────────── a run left open ─────────────────────────

  /** The title screen, with the run that was left open if there is one. */
  private title(): void {
    const by = keptRun()?.by;
    if (by && by !== this.save.captain.id) dropRun();
    if (isFinished(this.save, keptRun()?.id)) dropRun();
    if (keptRun()?.over) this.bookKept();
    const run = keptRun();
    if (!saveKept() && !this.warned && this.save.stats.runs > 0) {
      this.warned = true;
      this.ui.toast('This browser is not keeping your progress. Save a copy of your captain before you close the game', '⚠', false, true);
    }
    this.offerHome();
    this.returning = false;
    if (!run) this.back = null;
    else if (this.back?.run.run.log !== run.log) {
      const dare = run.dare ? decodeDare(run.dare) : null;
      const house = run.result.house ?? [];
      const chase = this.newChase(house, run.daily, dare, 1);
      // Advice that was given is not given again.
      const lessons = house.length > 0 ? null : new Lessons(this.save);
      const watch = (w: World): void => {
        chase?.frame(w.time, w.score, DT);
        lessons?.next(w, DT);
      };
      this.back = { run: new Comeback(run, watch), chase, lessons };
    }
    this.ui.showTitle(this.save, dailyInfo(), this.isTouch(), this.coopAvailable(), run);
  }

  /** Everything from here on is `who`'s. */
  private takeOver(who: SaveData): void {
    this.adopt(who);
    refillMissions(who, this.metaRng);
    // Written once the title has been drawn from it: a captain whom the game cannot show must not be there on the next start.
    this.toTitle();
    writeSave(who);
  }

  private adopt(who: SaveData): void {
    takeSeat(who.captain.seat);
    this.save = who;
    this.back = null;
    this.pets = 0;
    this.applySettings(who.settings);
  }

  /** The game is open in another tab as well, and has written the save there: from here on that is the one that counts. */
  private catchUp(): void {
    if (!savedElsewhere()) return;
    const id = this.save.captain.id, now = loadSave(), mine = everyone(now).find((c) => c.captain.id === id);
    // Everybody's points are only here, and the briefing is over by itself.
    if (this.ui.crawlOpen || (this.pass && this.state === 'results')) {
      this.adopt(!mine || mine === now ? now : swapChairs(now, mine));
      if (this.ui.crawlOpen) this.ui.afterCrawl = () => this.briefed(() => {});
      return;
    }
    const over = !!this.world && !!mine && isFinished(mine, this.runId);
    if (!mine || over || this.state === 'title' || this.state === 'results' || this.state === 'lobby') {
      const flying = over && this.state !== 'title' && this.state !== 'results';
      this.adopt(now);
      this.toTitle();
      if (flying) this.ui.toast('That run went on in another window, or was booked there', '✓', true);
      return;
    }
    // A run goes on under whoever set out on it.
    this.adopt(mine === now ? now : swapChairs(now, mine));
    if (this.state === 'paused' && this.world) this.ui.showPause(this.world, this.save);
  }

  /** Another captain on this device takes the chair, and hears who has been at their score. */
  private sitDown(seat: number): void {
    const who = this.save.crew.find((c) => c.captain.seat === seat);
    if (!who) return;
    this.takeOver(swapChairs(this.save, who));
    const [first, ...more] = overtakenBy(who).reverse();
    this.audio.fanfare();
    if (first) this.ui.toast(`${first.name}${more.length > 1 ? ` and ${more.length} others` : more[0] ? ` and ${more[0].name}` : ''} went past your best: ${formatNumber(first.score)}. Your move`, '▲');
    else this.ui.toast(`Welcome back, ${nameOf(who)}`, '★', true);
    this.briefing(() => {});
  }

  private newCaptain(name: string): void {
    const seat = freeSeat(this.save);
    if (seat === null) return;
    const who = defaultSave();
    who.captain = { id: newId(this.metaRng), name: cleanName(name), seat, saw: {} };
    who.settings = settleIn(who.settings, this.save.settings);
    // Whatever somebody before them may have left there.
    atSeat(seat, () => {
      clearFridge();
      dropRun();
    });
    this.takeOver(swapChairs(this.save, who));
    this.audio.fanfare();
    this.ui.toast(`Welcome aboard, ${nameOf(who)}`, '★', true);
    this.briefing(() => {});
  }

  /** Somebody out of a file: a copy of a captain who is here already takes the place of what they had, anybody else gets a chair of their own. */
  private comeAboard({ save: who, cards }: Captain): void {
    const here = everyone(this.save).find((c) => c.captain.id === who.captain.id), seat = here?.captain.seat ?? freeSeat(this.save);
    if (seat === null) return;
    who.captain.seat = seat;
    who.captain.id ||= newId(this.metaRng);
    who.settings = settleIn(who.settings, this.save.settings);
    const room = atSeat(seat, () => {
      // A run they left open here is theirs in either version.
      if (!here) dropRun();
      return fillFridge(cards);
    });
    if (here === this.save) who.crew = this.save.crew;
    else {
      this.save.crew = this.save.crew.filter((c) => c !== here);
      swapChairs(this.save, who);
    }
    this.takeOver(who);
    // On a desktop these are Steam's as well, and it skips the ones it has.
    this.link.unlocked(Object.keys(who.achievements).map((id) => ({ id })));
    this.audio.fanfare();
    this.ui.toast(room ? `Welcome aboard, ${nameOf(who)}` : `Welcome aboard, ${nameOf(who)}. There was no room for the postcards`, '★', true);
  }

  /** Copies the run being flown to the device. False when it is not one to keep, or there is no room for it. */
  private keep(): boolean {
    const w = this.world, log = this.log;
    if (!w || !log || w.coop || w.trial) return false;
    // From the moment the ship is lost there is no way back, not even by closing the page before the results.
    const over = w.gameOver || !!w.director.row?.done;
    if (!over && w.time < KEEP_FROM) return false;
    if (this.state !== 'playing' && this.state !== 'paused' && this.state !== 'levelup' && this.state !== 'victory' && this.state !== 'dying') return false;
    this.keptAt = performance.now();
    // One that was flown in another tab meanwhile is not lost to this one.
    const there = keptRun();
    if (there && there.id !== this.runId) this.bookKept();
    return keepRun({
      id: this.runId,
      by: this.save.captain.id,
      log: over ? '' : log.pack(w),
      at: { time: w.time, level: w.level, score: w.score, ship: w.cfg.ship },
      daily: this.dailyRun ? this.dailyDate : null,
      dare: this.dare ? encodeDare(this.dare) : null,
      goal: this.ui.runGoal,
      result: this.resultOf(w),
      ending: endingOf(w, !over && !w.victory),
      over: over || undefined,
    });
  }

  /** Drops the copy of the run being flown, and no other. */
  private dropMine(): void {
    if (keptRun()?.id === this.runId) dropRun();
  }

  /** The run being flown is about to be booked. */
  private finishMine(): void {
    this.dropMine();
    finishRun(this.save, this.runId);
  }

  private finishLater(): void {
    if (this.state !== 'paused') return;
    if (this.keep()) this.toTitle();
    else this.ui.toast(keptRun()?.over ? 'This run has grown too long to pick up again later.' : 'There is no room on this device to keep the run.', '✕');
  }

  /** The captain is back and wants their run, or has thought better of it. */
  private carryOn(go: boolean): void {
    if (this.state !== 'title' || !this.back) return;
    this.audio.unlock();
    this.returning = go;
    if (!go) this.title();
    else if (this.back.run.state === 'building') this.ui.showReturn(this.back.run.progress);
  }

  private stepReturn(realDt: number): void {
    const { back } = this;
    if (!back) return;
    back.run.build(this.returning ? 30 : aside(realDt));
    if (!this.returning) return;
    const { state, run } = back.run;
    if (state === 'building') {
      this.ui.showReturn(back.run.progress);
      return;
    }
    this.returning = false;
    if (state === 'failed') {
      this.bookKept('This version of the game cannot pick that run up again, so it counts as it stood');
      this.title();
      return;
    }
    this.back = null;
    this.house = run.daily ? [] : [...(run.result.house ?? [])];
    this.startRun(!!run.daily, undefined, null, run.dare ? decodeDare(run.dare) : null, back);
  }

  /** Nobody came back to the run that was left open, or it cannot be put back together: it counts as it stood. */
  private bookKept(why = ''): void {
    const run = keptRun();
    this.back = null;
    dropRun();
    if (!run || isFinished(this.save, run.id)) return;
    finishRun(this.save, run.id);
    const { result: r } = run, dare = run.dare ? decodeDare(run.dare) : null;
    if (run.dare && !dare) return;
    let cores: number, ships: ShipId[] = [];
    if (dare) cores = applyDare(this.save, dare, { at: r.pace ?? [], time: r.time, score: r.score }).cores;
    else {
      const sum = this.book(r, r.victory || !!run.over);
      if (!r.house) rememberRun(this.save, run.ending);
      checkLogbook(this.save);
      this.link.unlocked(sum.achievements);
      cores = sum.totalCores;
      ships = sum.unlockedShips;
    }
    writeSave(this.save);
    this.ui.toast(`${why || `The run ${run.over ? 'that ended' : 'you left'} at ${formatTime(r.time)} is in the books`}: +${cores.toLocaleString('en-US')} ◈`, '✓', true);
    for (const id of ships) this.ui.toast(`New ship: ${SHIPS[id].name}. It is waiting in the Hangar`, '✦', true);
  }

  /** A trial can start from the list, right after another one, or as a restart from its pause menu. */
  private startTrial(id: TrialId): void {
    if (this.state !== 'title' && this.state !== 'results' && !(this.state === 'paused' && this.world?.trial)) return;
    if (!trialOpen(this.save, id)) return;
    this.startRun(false, undefined, id);
  }

  /** Keeps a dare that has just come in and shows what it asks. */
  private openDare(dare: Dare): void {
    if (this.state !== 'title') return;
    const rec = keepDare(this.save, dare);
    writeSave(this.save);
    this.ui.showDare(dare, rec, this.isTouch());
  }

  /** The page's own `?dare=` link. It is taken off the address, because the Trials screen remembers it from here. */
  private linkedDare(): void {
    try {
      const url = new URL(window.location.href);
      const code = url.searchParams.get('dare');
      if (code === null) return;
      url.searchParams.delete('dare');
      window.history.replaceState(null, '', url);
      const dare = decodeDare(code);
      if (dare) this.openDare(dare);
      else this.ui.toast('That dare did not survive the trip. Ask for the message again.', '✕');
    } catch {
      // A page without an address of its own has no links either.
    }
  }

  /** The message that sends this run to a friend, or null when it is not one to send. */
  private dareMessage(w: World, line: PaceLine, marks: readonly MinuteMark[]): string | null {
    const mine = dareFrom(w.cfg, line);
    if (!mine) return null;
    // Inside somebody else's page the address leads to that page's frame, not to the game.
    const link = this.platform.kind === 'web' && window.top === window ? dareLink(window.location, encodeDare(mine)) : null;
    return dareText(mine, markStrip(marks), link, !!this.dare);
  }

  /** Books the attempt at a dare. Like a trial, it leaves everything but the cores alone. */
  private endDare(dare: Dare, w: World): void {
    this.finishMine();
    const line = { at: this.chase!.tape.at, time: w.time, score: w.score };
    const summary = applyDare(this.save, dare, line);
    writeSave(this.save);
    this.link.runEnded();
    this.storyLink.endRun();
    this.comms.clear();
    this.currentPick = null;
    this.clearLoss();
    this.applySettings(this.save.settings);
    this.state = 'results';
    this.input.menuMode = 'none';
    this.input.gameActive = false;
    this.input.releaseAll();
    this.ui.tutorial(null);
    this.audio.music?.start('menu');
    this.attract = this.newAttractWorld();
    const answer = summary.beaten ? this.dareMessage(w, line, this.tape.marks(w.time, w.gameOver && !w.victory)) : null;
    this.proud = summary.beaten ? 'DARE BEATEN' : '';
    this.ui.showDareEnd(summary, answer, this.cutHighlights(w), this.isTouch());
  }

  private openTrials(): void {
    this.toTitle();
    this.ui.showTrials(this.save);
  }

  /** Books the attempt and offers the next one. Nothing else in the save moves. */
  private endTrial(trial: Trial): void {
    const summary = applyTrial(this.save, trial.def.id, trial.value, trial.done);
    if (summary.newBest) this.save.ghosts.trials[trial.def.id] = this.ghostTape!.path();
    writeSave(this.save);
    this.link.unlocked(summary.achievements);
    this.state = 'results';
    this.input.gameActive = false;
    this.input.releaseAll();
    this.ui.tutorial(null);
    this.audio.music?.start('menu');
    this.attract = this.newAttractWorld();
    this.proud = summary.medal > 0 ? `${TRIALS[summary.id].name} · ${MEDAL_NAMES[summary.medal]}`.toUpperCase() : '';
    this.ui.showTrialEnd(summary, this.save, this.cutHighlights(this.world!), this.isTouch());
  }

  // ───────────────────────── Pass It On ─────────────────────────

  private openPass(): void {
    this.toTitle();
    const { crowd } = this.save.party, here = everyone(this.save).map((c) => c.captain.name).filter(Boolean);
    this.ui.showPass(crowd.length >= PASS.min ? crowd : seatNames([...here, '', ''].slice(0, Math.max(PASS.min, here.length))), 3);
  }

  /** Shows whose turn it is, after `fresh` if somebody has just flown. */
  private passOn(pass: PassGame, fresh: Turn | null = null): void {
    this.audio.unlock();
    this.pass = pass;
    this.state = 'results';
    let talk: { crew: string; text: string } | null = null;
    if (fresh) {
      const cup = pass.over, leads = pass.lead === fresh;
      const who = pass.names[cup ? pass.champions[0]! : fresh.who]!;
      const { crew, text } = this.storyRng.pick(PASS_TALK[cup ? 'cup' : pass.turns.length === 1 ? 'first' : leads ? 'lead' : 'behind']);
      // A shared cup is nobody's in particular.
      if (!cup || pass.champions.length === 1) talk = { crew, text: passLine(text, who, crew) };
      if (cup) this.audio.fanfare();
    }
    this.ui.showTurn(pass, fresh, talk, this.isTouch());
  }

  private endTurn(pass: PassGame, w: World): void {
    const turn = pass.book(w, this.ghostTape!.path());
    this.input.gameActive = false;
    this.input.releaseAll();
    this.ui.tutorial(null);
    this.audio.music?.start('menu');
    this.attract = this.newAttractWorld();
    this.passOn(pass, turn);
  }

  /** Who is flying, and the one to beat. */
  private turnHud(pass: PassGame): TurnHud {
    const { lead } = pass, up = pass.up!;
    return {
      name: pass.names[up]!.toUpperCase(), color: PASS_COLORS[up]!,
      lead: lead && { name: pass.names[lead.who]!.toUpperCase(), color: PASS_COLORS[lead.who]!, value: lead.value, done: lead.done },
    };
  }

  /** Says so when whoever is flying goes past the one to beat. */
  private takeLead(w: World): void {
    const { turn } = this.renderer.arena, trial = w.trial;
    if (this.led || !turn?.lead || turn.lead.done || !trial) return;
    if ((trial.def.goal === 'fastest' ? trial.passed : trial.value) <= turn.lead.value) return;
    this.led = true;
    this.audio.overtake(true);
    this.renderer.takeLead(turn.name, turn.lead.name, turn.color, w.players[0]!.x, w.players[0]!.y);
  }

  // ───────────────────────── party games ─────────────────────────

  private openParty(): void {
    this.toTitle();
    this.ui.showParty(this.save, this.isTouch());
  }

  /** Seats everybody, and the crew if asked to, for a match of `games`. */
  private startNight(people: RosterEntry[], crew: boolean, across = false, games: readonly PartyId[] = gamesOn(this.save.party)): void {
    this.audio.unlock();
    this.night = new PartyNight({ people: people.map(({ ship, assist, name }) => ({ ship, assist, name })), games, crew, level: this.save.party.level, seed: this.debug.seed ?? randomSeed(), autoplay: this.debug.autoplay, across });
    this.coop = people.length > 1 && !across ? { roster: people } : null;
    nameSquad(people.map((r) => r.name));
    this.lobby = null;
    this.log = null;
    this.dare = this.ui.dare = null;
    this.dropReel();
    this.clearLoss();
    this.comms.clear();
    this.ui.tutorial(null);
    this.audio.music?.start('game');
    this.input.setMode(across ? 'table' : this.coop ? 'coop' : 'solo', people.map((r) => r.device).filter((d): d is InputSlot => d !== 'bot'));
    this.openRound();
  }

  private openRound(): void {
    const night = this.night!;
    this.world = night.open();
    this.renderer.table = { names: night.names, stars: night.match.stars, people: night.people, across: night.across };
    this.onResize();
    this.renderer.setPaint(null);
    this.renderer.reset(this.world);
    this.acc = this.partyStop = 0;
    this.state = 'playing';
    this.input.menuMode = 'none';
    this.input.gameActive = true;
    this.input.consumePause();
    this.ui.showHud();
    const { name, rule } = this.world.party!.def;
    this.ui.announce(`${name}. ${rule}.`);
  }

  private closeRound(): void {
    const night = this.night!, { match } = night;
    const played = night.close();
    const achievements = bookRound(this.save, played, match);
    if (match.over) achievements.push(...bookNight(this.save, match));
    writeSave(this.save);
    this.link.unlocked(achievements);
    this.state = 'board';
    this.boardT = BOARD_TIME;
    this.input.gameActive = false;
    this.input.releaseAll();
    if (match.over) this.audio.fanfare();
    this.ui.showBoard({ night, played, line: night.talk(), achievements }, this.isTouch());
  }

  /** On to the next game; after the cup, the same table starts over. */
  private nextRound(): void {
    if (this.state !== 'board' || !this.night) return;
    if (this.night.match.over) this.night = this.night.again();
    this.openRound();
  }

  private stepBoard(realDt: number): void {
    this.input.consumePause();
    this.renderer.draw(this.world!, realDt, { attract: false, realDt, modal: true });
    // A podium stays up; between rounds the next one comes by itself.
    if (this.night!.match.over) return;
    this.boardT -= realDt;
    this.ui.boardTick(Math.max(0, this.boardT / BOARD_TIME));
    if (this.boardT <= 0) this.nextRound();
  }

  private stepParty(night: PartyNight, realDt: number): void {
    const w = this.world!, party = w.party!;
    let flow = 0;
    if (this.state === 'playing' && this.lossPending.size > 0) this.pauseForLoss();
    if (this.state === 'playing') {
      this.sessionPlay += realDt;
      if (this.input.consumePause()) this.pause();
      else if (this.partyStop > 0) this.partyStop -= realDt;
      else {
        // The winning blow gets a moment of its own.
        flow = realDt * (party.phase === 'over' && party.t < 0.25 ? 0.35 : 1);
        const roster = this.coop?.roster;
        const mousePid = roster ? roster.findIndex((r) => r.device === 'kbA') : 0;
        const [psx, psy] = mousePid >= 0 ? this.screenPos(w.players[mousePid]!) : [0, 0];
        this.advance(w, flow, () => {
          night.tick(DT, (pid) => {
            if (night.across) return this.input.readSeat(pid === 1 ? 1 : 0);
            const d = roster?.[pid]?.device;
            if (!roster) return this.input.read(psx, psy);
            return d && d !== 'bot' ? this.input.readSlot(d, pid === mousePid ? psx : 0, pid === mousePid ? psy : 0) : { mx: 0, my: 0, dash: false };
          });
          return !party.done;
        });
      }
    } else if (this.state === 'paused' && this.input.consumePause()) this.resume();

    for (const ev of w.events) if (ev.t === 'party') this.partyStop = Math.max(this.partyStop, PARTY_STOP[ev.e] ?? 0);
    const won = w.events.find((ev) => ev.t === 'party' && ev.e === 'win');
    if (won) this.ui.announce(party.winners.map((pid) => night.names[pid]).join(' and ') + ' wins');
    this.renderer.consume(w.events, w);
    this.audio.consume(w.events);
    this.haptics.consume(w.events, w.players.length);
    w.events.length = 0;
    this.renderer.callouts.floor = 0;
    this.renderer.intensity = party.heat * 0.6;
    this.audio.follow(w, party.heat);
    this.paint(w, flow, { attract: false, realDt, modal: this.state === 'paused' });
    if (this.state === 'playing' && party.done) this.closeRound();
  }

  private pause(note = ''): void {
    if (this.state !== 'playing' || !this.world) return;
    if (!note) this.pauseLost = [];
    this.state = 'paused';
    this.input.gameActive = false;
    this.input.releaseAll();
    this.ui.showPause(this.world, this.save, note);
    this.keep();
  }

  private resume(): void {
    if (!this.world) return;
    if (this.state === 'paused' || this.state === 'victory' || this.state === 'levelup') {
      this.state = 'playing';
      this.currentPick = null;
      this.input.menuMode = 'none';
      this.input.releaseAll();
      this.input.gameActive = true;
      this.ui.showHud();
      this.last = performance.now();
    }
  }

  private continueOvertime(): void {
    if (this.state !== 'victory') return;
    this.storyLink.overtime();
    this.resume();
  }

  /**
   * Opens the next pick: caches first (P1→P4), then the team level round
   * (every pilot once, P1→P4). Solo: one level-up or cache, as before.
   */
  private openLevelUp(): void {
    const w = this.world;
    if (!w) return;
    // The run stands still here, so nobody notices the work.
    if (performance.now() - this.keptAt > KEEP_EVERY * 1000) this.keep();
    const r = this.deal(w);
    if (!r) {
      this.resume();
      return;
    }
    this.currentPick = r;
    this.state = 'levelup';
    this.botPickT = 0;
    this.tossing = false;
    this.input.gameActive = false;
    this.input.menuMode = this.coop ? 'pick' : 'none';
    this.input.releaseAll();
    this.showPick(false);
  }

  // Everything that reaches the world between two ticks goes into the run's recording as well.

  private deal(w: World): PickRequest | null {
    this.log?.act({ t: 'open' });
    const r = w.beginPick();
    if (r) this.offers = generateOffers(w, 3, r.cache, r.pid);
    return r;
  }

  private take(w: World, pid: number, i: number): void {
    this.log?.act({ t: 'take', i });
    applyOffer(w, this.offers[i]!, pid);
  }

  private showPick(reroll: boolean): void {
    const w = this.world;
    const r = this.currentPick;
    if (!w || !r) return;
    const p = w.players[r.pid]!;
    const n = w.players.length;
    const device = this.coop?.roster[r.pid]?.device ?? 'bot';
    this.ui.showLevelUp(this.offers, {
      cache: r.cache,
      rerolls: p.rerolls,
      jettisons: p.jettisons,
      tossing: this.tossing,
      level: w.level,
      world: w,
      reroll,
      hull: (id) => {
        const name = p.run.name ? null : christen(p.build, id);
        return name && { name, fresh: this.registers(w) && !nameState(this.save, name) };
      },
      pilot: this.coop
        ? {
            pid: r.pid,
            device,
            lost: this.padLost(device),
            allowed: this.pickSlots(r.pid),
            ship: p.ship,
            players: n,
            ships: w.players.map((q) => q.ship),
            round: r.cache ? null : { index: n - w.levelRound.length, total: n },
            allowCtrl: this.input.allowCtrlDash,
          }
        : undefined,
    });
  }

  /** True if `device` is a roster controller that is currently unplugged. */
  private padLost(device: RosterDevice): boolean {
    return isPadSlot(device) && !this.input.padConnected(padIndex(device));
  }

  /**
   * Devices that may pick for `pid`: their own, or, when their controller is
   * unplugged, any other captain's connected device (a pads-only couch must
   * never get stuck on a level-up nobody can answer).
   */
  private pickSlots(pid: number): InputSlot[] {
    const roster = this.coop?.roster ?? [];
    const own = roster[pid]?.device ?? 'bot';
    if (own === 'bot') return [];
    if (!this.padLost(own)) return [own];
    return roster.map((r) => r.device).filter((d): d is InputSlot => d !== 'bot' && !this.padLost(d));
  }

  /** True if `slot` may act for the current picker (mouse/touch/autoplay pass no slot). */
  private isPicker(slot: InputSlot | undefined): boolean {
    if (slot === undefined || !this.coop || !this.currentPick) return true;
    return this.pickSlots(this.currentPick.pid).includes(slot);
  }

  private pick(i: number, slot?: InputSlot): void {
    const w = this.world;
    const r = this.currentPick;
    if (this.state !== 'levelup' || !w || !r || !this.isPicker(slot)) return;
    const offer = this.offers[i];
    if (!offer) return;
    if (this.tossing) {
      const hand = jettison(w, this.offers, i, r.cache, r.pid);
      if (!hand) {
        this.audio.uiDeny();
        return;
      }
      this.log?.act({ t: 'toss', i });
      this.tossing = false;
      this.offers = hand;
      this.audio.airlock();
      // A new card under the same key or finger: the anti-mash grace starts again.
      this.showPick(false);
      return;
    }
    this.take(w, r.pid, i);
    // The first evolution names the ship, and that is what the crew will be talking about.
    if (offer.kind !== 'evolve' || w.players[r.pid]!.run.name?.weapon !== offer.id) this.storyLink.pick(offer.kind, r.cache, r.pid);
    this.audio.pick(offerRarity(offer));
    if (offer.kind === 'refit') this.renderer.callouts.add(offerTitle(offer).toUpperCase(), offerColor(offer), 0.75, offerText(offer), 1.8);
    if (this.tutorialStage > 0 && this.tutorialStage < 3) {
      this.tutorialStage = 3;
      this.ui.tutorial(null);
    }
    if (w.hasPendingPicks()) this.openLevelUp();
    else this.resume();
  }

  /** Arms or disarms the airlock: while armed, the next card picked leaves the run instead. */
  private toss(slot?: InputSlot): void {
    const w = this.world;
    const r = this.currentPick;
    if (this.state !== 'levelup' || !w || !r || !this.isPicker(slot)) return;
    if (!this.tossing && (w.players[r.pid]!.jettisons <= 0 || !this.offers.some(canJettison))) {
      this.audio.uiDeny();
      return;
    }
    this.tossing = !this.tossing;
    this.audio.uiClick();
    this.showPick(true);
  }

  /** Rerolls the current pilot's offers (their own reroll count). */
  private reroll(slot?: InputSlot): void {
    const w = this.world;
    const r = this.currentPick;
    if (this.state !== 'levelup' || !w || !r || !this.isPicker(slot)) return;
    const p = w.players[r.pid]!;
    if (p.rerolls <= 0) {
      this.audio.uiDeny();
      return;
    }
    this.log?.act({ t: 'reroll' });
    p.rerolls--;
    this.tossing = false;
    this.offers = generateOffers(w, 3, r.cache, r.pid);
    this.audio.uiClick();
    this.showPick(true);
  }

  /** Puts a run into the save. `finished`: flown to its end, one way or the other. */
  private book(r: RunResult, finished: boolean): RunSummary {
    const sum = r.house ? applyHouse(this.save, r) : applyRun(this.save, r, this.metaRng);
    if (!r.house) earnTransmission(this.save, r, finished);
    if (sum.daily?.best) this.save.ghosts.daily = { date: r.dailyDate!, pace: { at: r.pace ?? [], time: Math.round(r.time), score: r.score } };
    return sum;
  }

  /** What the run comes to so far. */
  private resultOf(w: World): RunResult {
    const r = resultFromWorld(w);
    if (!w.coop) {
      r.daily = this.dailyRun;
      if (this.dailyRun) r.dailyDate = this.dailyDate;
    }
    if (this.chase) r.pace = this.chase.tape.at;
    return r;
  }

  private endRun(): void {
    // Booked in another tab a moment ago, it is over here as well.
    this.catchUp();
    const w = this.world;
    if (!w || this.state === 'results' || this.state === 'title' || this.state === 'lobby') return;
    if (w.trial) {
      if (this.pass) this.endTurn(this.pass, w);
      else this.endTrial(w.trial);
      return;
    }
    if (this.dare) {
      this.endDare(this.dare, w);
      return;
    }
    document.body.classList.remove('coop-run');
    const result = this.resultOf(w);
    if (!this.coop) this.finishMine();
    // A squad that never got going has nothing to hand out prizes for.
    if (this.coop && w.time >= 30) result.awards = squadAwards(w.players.map((p) => ({ ...p.run, ...this.squadTape.facts(p.pid) })));
    const summary = this.book(result, w.gameOver || result.victory);
    this.applySettings(this.save.settings);
    const marks = this.tape.marks(result.time, w.gameOver && !result.victory);
    const left = !w.gameOver && !result.victory;
    const story = this.resultsStory(w, result.victory, left);
    if (!result.house) rememberRun(this.save, endingOf(w, left));
    writeSave(this.save);
    this.link.unlocked(summary.achievements);
    this.link.runEnded();
    this.lastRunPlayers = w.players.length;
    this.storyLink.endRun();
    this.comms.clear();
    this.lastCoopRoster = this.coop ? this.coop.roster.map((r) => ({ ...r })) : null;
    this.coop = null;
    this.currentPick = null;
    this.clearLoss();
    this.state = 'results';
    this.input.setMode('solo');
    this.input.menuMode = 'none';
    this.input.gameActive = false;
    this.input.releaseAll();
    this.ui.tutorial(null);
    this.audio.music?.start('menu');
    this.attract = this.newAttractWorld();
    const review = reviewRun(w, this.save, this.ui.runGoal);
    const moments = this.cutHighlights(w, review.cause ?? '');
    this.proud = result.victory ? (w.director.row ? `ALL SEVEN IN ${rowClock(result.time)}` : `${w.pace > 1 ? '4:00' : '10:00'} SURVIVED`) : summary.newBest.score && !result.house ? (w.coop ? 'NEW SQUAD BEST' : 'NEW BEST SCORE') : '';
    this.ui.showResults(summary, this.save, this.isTouch(), story, review, { marks, moments, text: runCard(result, marks), dare: this.chase ? this.dareMessage(w, { at: this.chase.tape.at, time: w.time, score: w.score }, marks) : null });
    if (this.save.settings.breakReminder && this.sessionPlay >= this.nextBreak) {
      this.nextBreak = this.sessionPlay + 3600;
      this.ui.toast("You've played for over an hour. A short stretch keeps your reflexes sharp.", '☕');
    }
  }

  /** Results-screen story: boss taunt or game-over quip (persisted rotation), and new log entries. */
  private resultsStory(w: World, victory: boolean, retreat: boolean): ResultsStory {
    const ship = w.players[0]?.ship ?? this.save.ship;
    const out: ResultsStory = { newLog: checkLogbook(this.save, { coopRun: w.coop }) };
    // A won run (cashed out, or lost later in Overtime) never gets the "you lost" lines,
    // and neither does a run the player quit from the pause menu. The Overlord only comes after a victory,
    // and has views on how it ended.
    if (victory && this.killedBy !== 'facetius') return out;
    if (retreat) {
      out.retreat = true;
    } else if (this.killedBy) {
      out.taunt = pickBossVictoryTaunt(this.storyRng, this.killedBy, ship);
    } else {
      const history = this.save.story?.quipHistory ?? [];
      const quip = pickGameOverQuip(this.storyRng, ship, history);
      recordQuip(this.save, quip.key);
      out.quip = quip;
    }
    return out;
  }

  /** Follows the score up the Fleet Board. A place never held before gets the full treatment. */
  private climb(w: World, dt: number): void {
    const rival = this.chase?.frame(w.time, w.score, dt);
    if (!rival) return;
    if (this.dare) {
      this.audio.overtake(true);
      this.renderer.dareBeaten();
      this.story.signal({ kind: 'rival', speaker: 'hotwire', text: 'Dare BEATEN! Now make it embarrassing! For THEM!' });
      return;
    }
    if (isMate(rival)) {
      const first = (this.dailyRun ? this.save.daily.best[this.dailyDate] ?? 0 : this.save.stats.bestScore) <= rival.score;
      this.audio.overtake(first);
      if (!first) return;
      this.renderer.overtake(rival, null);
      this.story.signal({ kind: 'rival', ...passedMate(this.storyRng, rival.name) });
      return;
    }
    const i = RIVALS.indexOf(rival);
    const first = i >= this.save.board.paid;
    this.audio.overtake(first);
    if (!first) return;
    this.renderer.overtake(rival, RIVALS.length - i);
    this.story.signal({ kind: 'rival', speaker: rival.id, text: rival.passed });
  }

  /** Mirrors the director's current line into the comms panel (filtered by the chatter setting). */
  private presentComms(): void {
    const d = this.story;
    const mode = this.save.settings.chatter;
    // Filtered lines are skipped at once so the queue keeps moving.
    for (let guard = 0; d.current && !chatterAllows(mode, d.current) && guard < 16; guard++) d.skipCurrent();
    // A scene has been told once its last line is on screen.
    for (const m of d.consumeShown()) if (m.tells && chatterAllows(mode, m)) markTold(this.save, m.tells);
    const cur = d.current;
    const live = this.state === 'playing' || this.state === 'dying';
    if (cur && live) this.comms.show(cur, d.currentElapsed);
    else this.comms.hide();
  }

  private toTitle(): void {
    document.body.classList.remove('coop-run');
    this.storyLink.endRun();
    this.comms.clear();
    this.state = 'title';
    this.house = [];
    this.world = this.log = null;
    this.night = null;
    this.pass = null;
    this.dropReel();
    this.renderer.setPaint(null);
    this.coop = null;
    this.lobby = null;
    this.currentPick = null;
    this.clearLoss();
    this.input.setMode('solo');
    this.input.menuMode = 'none';
    this.input.gameActive = false;
    this.ui.tutorial(null);
    this.audio.music?.start('menu');
    this.title();
  }

  // ───────────────────────── co-op lobby ─────────────────────────

  /** Opens the co-op lobby (optionally with devices already joined, e.g. after "Play again"). */
  private openCoop(prejoin: RosterEntry[] = [], party = false): void {
    if (this.state !== 'title' && this.state !== 'results') return;
    this.audio.unlock();
    const remembered = this.save.coop.lastRoster.filter((r): r is RosterEntry => isRosterDevice(r.device));
    const shape = this.house.find((id) => SHAPES.includes(id)) ?? null;
    const shapes = party ? [] : SHAPES.filter((id) => id === shape || doorOpen(this.save, id === 'coffee' ? 'break' : 'row'));
    // On the ring every ship flies the same, so any of them may be borrowed for the evening.
    const ships = party ? SHIP_IDS.filter((id) => !SHIPS[id].secret || isShipUnlocked(this.save, id)) : unlockedShips(this.save);
    const names = [...everyone(this.save).map((c) => c.captain.name), ...remembered.map((r) => r.name ?? ''), ...CALL_SIGNS];
    const lobby = new CoopLobby(ships, this.save.ship, remembered, shapes, party, [...new Set([this.save.captain.name, ...names])].filter(Boolean), !!this.save.captain.name);
    lobby.shape = shape;
    for (const r of prejoin) lobby.join(r.device, r.ship);
    this.lobby = lobby;
    this.world = this.log = null;
    this.dropReel();
    this.state = 'lobby';
    this.input.setMode('solo');
    this.input.gameActive = false;
    this.input.menuMode = 'lobby';
    this.renderLobby();
  }

  private renderLobby(): void {
    if (!this.lobby) return;
    this.ui.showLobby({ lobby: this.lobby, pads: this.input.connectedPads(), allowCtrl: this.input.allowCtrlDash, bots: this.debug.bots, storm: this.save.storm.level, house: this.house, ult: (ship) => fittedUlt(this.save, ship) });
  }

  private lobbyMouse(slot: number, action: LobbyMouseAction): void {
    const l = this.lobby;
    if (!l || this.state !== 'lobby') return;
    const changed =
      action === 'left' ? l.cycle(slot, -1) : action === 'right' ? l.cycle(slot, 1) : action === 'ready' ? l.toggleReady(slot) : action === 'help' ? l.help(slot) : l.leave(slot);
    if (changed) this.renderLobby();
  }

  /** Per-device menu actions (Input routes them while `menuMode` is set). */
  private onMenu(slot: InputSlot, action: MenuAction): void {
    if (this.state === 'lobby' && this.lobby) {
      const l = this.lobby;
      if (l.action(slot, action)) {
        if (action === 'confirm') this.audio.uiBuy();
        else this.audio.uiClick();
        this.renderLobby();
      } else if (action === 'back' && l.indexOf(slot) < 0 && l.joined().length === 0) {
        if (l.party) this.openParty();
        else this.toTitle();
      }
      return;
    }
    if (this.state === 'levelup' && this.coop) this.ui.menuAction(slot, action);
  }

  /** Lobby countdown finished: remember the roster and launch. */
  private launchCoop(): void {
    const roster = this.lobby?.roster() ?? [];
    if (roster.length < 2) return;
    this.save.coop.lastRoster = roster.filter((r) => r.device !== 'bot').map((r) => ({ device: r.device, ship: r.ship, assist: r.assist, name: r.name }));
    writeSave(this.save);
    if (this.lobby!.party) {
      this.startNight(roster, this.lobby!.crew);
      return;
    }
    const { shape } = this.lobby!;
    this.house = tidyRules([...this.house.filter((id) => !SHAPES.includes(id)), ...(shape ? [shape] : [])]);
    this.startRun(false, roster);
  }

  /** The last squad, less whoever unplugged their controller. */
  private present(): RosterEntry[] {
    return (this.lastCoopRoster ?? []).filter((r) => !isPadSlot(r.device) || this.input.padConnected(padIndex(r.device)));
  }

  /** Results "Play again": the same squad if every controller is still there, else the lobby. */
  private again(): void {
    if (this.state !== 'results') return;
    const roster = this.lastCoopRoster;
    if (!roster) {
      this.startRun(this.dailyRun);
      return;
    }
    const present = this.present();
    if (present.length === roster.length) this.startRun(false, roster);
    else this.openCoop(present);
  }

  /**
   * A roster controller dropped. In play: pause at once with a note. On a
   * level-up, victory or dying screen: remember it and pause as soon as the
   * run is back in play; a level-up on screen re-renders so another captain
   * can pick for them.
   */
  private onSlotLost(slot: InputSlot): void {
    const pid = this.coop?.roster.findIndex((r) => r.device === slot) ?? -1;
    if (pid < 0) return;
    if (this.state === 'paused') {
      this.refreshLossNote();
      return;
    }
    this.lossPending.add(pid);
    if (this.state === 'playing') {
      this.pauseForLoss();
      return;
    }
    this.ui.toast(`${pilotName(pid)}'s controller disconnected`, '⚠', false, true);
    if (this.state === 'levelup' && this.currentPick) this.showPick(true);
  }

  /** Pilots of the live run whose controller is unplugged right now. */
  private lostPilots(): number[] {
    const roster = this.coop?.roster ?? [];
    return roster.flatMap((r, pid) => (this.padLost(r.device) ? [pid] : []));
  }

  private lossNote(lost: readonly number[], back: readonly number[]): string {
    const names = (ps: readonly number[]) => ps.map(pilotName).join(' and ');
    if (lost.length) {
      const who = names(lost);
      const one = lost.length === 1;
      return `${who}'s controller${one ? '' : 's'} disconnected. Reconnect ${one ? 'it' : 'them'} to keep flying; until then ${who}'s ship${one ? '' : 's'} hold${one ? 's' : ''} position${this.night ? '' : ` and keep${one ? 's' : ''} firing`}.`;
    }
    return back.length ? `${names(back)}'s controller ${back.length === 1 ? 'is' : 'are'} back. Resume when ready.` : '';
  }

  /** Shows the disconnect pause for every pending loss whose pad is still missing. */
  private pauseForLoss(): void {
    const lost = this.lostPilots().filter((pid) => this.lossPending.has(pid));
    this.lossPending.clear();
    if (!lost.length) return;
    this.pauseLost = this.lostPilots();
    this.pause(this.lossNote(this.pauseLost, []));
  }

  /** Keeps the pause note in step with controllers dropping or coming back. */
  private refreshLossNote(): void {
    if (this.state !== 'paused' || !this.world || !this.coop) return;
    const lost = this.lostPilots();
    const back = this.pauseLost.filter((pid) => !lost.includes(pid));
    if (!lost.length && !back.length) return;
    this.pauseLost = [...new Set([...this.pauseLost, ...lost])].sort((a, b) => a - b);
    this.ui.showPause(this.world, this.save, this.lossNote(lost, back), lost.length === 0);
  }

  private clearLoss(): void {
    this.lossPending.clear();
    this.pauseLost = [];
  }

  private onPadsChanged(): void {
    if (this.coop) {
      for (const pid of [...this.lossPending]) if (!this.padLost(this.coop.roster[pid]!.device)) this.lossPending.delete(pid);
      if (this.state === 'paused') this.refreshLossNote();
      else if (this.state === 'levelup' && this.currentPick) this.showPick(true);
    }
    if (this.state === 'lobby' && this.lobby) {
      // A controller that disconnects in the lobby gives up its slot.
      for (const s of this.lobby.joined()) {
        if (isPadSlot(s.device) && !this.input.padConnected(padIndex(s.device))) this.lobby.drop(s.device);
      }
      this.renderLobby();
    }
    else if (this.state === 'title' && this.ui.current === 'title') this.title();
  }

  /** `?coop=N`: start an N-pilot run at once (kbA, kbB, then bots). */
  private startDebugCoop(n: number): void {
    const ships = unlockedShips(this.save);
    const devices: RosterDevice[] = ['kbA', 'kbB', 'bot', 'bot'];
    const roster = devices.slice(0, Math.min(MAX_PLAYERS, n)).map((device, i) => ({ device, ship: ships[i % ships.length]! }));
    this.startRun(false, roster);
  }

  /** Someone climbed out of a pod: the crew has something to say about it. */
  private hailMates(events: readonly GameEvent[]): void {
    for (const ev of events) {
      if (ev.t !== 'mate') continue;
      const { hail, again } = MATE_STORY[ev.id];
      this.story.signal({ kind: 'mate', ...(isFound(this.save, ev.id) ? again : hail) });
      this.ui.announce(`${MATES[ev.id].name} joins you. ${MATES[ev.id].text}.`);
    }
  }

  /** The lid comes off, and whoever packed it has something to say. */
  private lunchtime(events: readonly GameEvent[]): void {
    for (const ev of events) {
      if (ev.t === 'lunches') this.ui.announce(`Packed lunch. Fly into one: ${ev.ids.map((id) => `${LUNCHES[id].name}, ${lunchText(id)}`).join(' ')}`);
      if (ev.t !== 'lunch') continue;
      this.story.signal({ kind: 'lunch', ...lunchLine(ev.id, this.storyRng) });
      this.ui.announce(`${this.world!.coop ? `${pilotName(ev.pid)}: ` : ''}${LUNCHES[ev.id].name}. ${lunchText(ev.id)}`);
    }
  }

  /** Whether this run's names go into the registry. */
  private registers(w: World): boolean {
    return !w.trial && !this.dare && (!forFun(w) || isBreak(w.cfg.rules));
  }

  /** The first weapon that evolves gives a ship its name. The crew says so once the new weapon has had its moment. */
  private nameShips(w: World, dt: number): void {
    if (w.trial || w.party) return;
    for (const ev of w.events) if (ev.t === 'evolve' && w.players[ev.pid]!.run.name?.weapon === ev.id) this.unnamed.push({ pid: ev.pid, wait: NAME_AFTER });
    const next = this.unnamed[0];
    if (!next || this.renderer.entrance.showing || (next.wait -= dt) > 0 || (!this.renderer.callouts.quiet && next.wait > -NAME_PATIENCE)) return;
    this.unnamed.shift();
    const name = w.players[next.pid]!.run.name!, title = shipName(name);
    const fresh = this.registers(w) && !nameState(this.save, name);
    this.renderer.christen(w, next.pid, title, `${w.coop ? `${pilotName(next.pid)}'s ship has a name` : 'Your ship has a name'}${fresh ? ' · New in the registry' : ''}`);
    this.audio.christen();
    this.story.signal({ kind: 'named', ...hullLine(name, this.storyRng) });
    this.ui.announce(`${w.coop ? `${pilotName(next.pid)}'s ship` : 'Your ship'} has a name: ${title}.`);
  }

  /** Visible feedback is in-world; keep every cue available to screen readers. */
  private announceCoop(events: readonly GameEvent[]): void {
    for (const ev of events) {
      if (ev.t === 'downed') this.ui.announce(`${pilotName(ev.pid)} is down. Fly over ${pilotName(ev.pid)} to revive.`);
      else if (ev.t === 'revived') this.ui.announce(`${pilotName(ev.pid)} is back in the fight, thanks to ${pilotName(ev.by)}.`);
      else if (ev.t === 'laststand') this.ui.announce(`Last captain standing: ${pilotName(ev.pid)}.`);
    }
  }

  private buy(id: string): boolean {
    return this.settle(buyUpgrade(this.save, id));
  }

  /** The one button on a module: buys it, fits it or takes it off. */
  private module(id: ModuleId): 'bought' | 'moved' | null {
    if (!this.save.modules.owned.includes(id)) return this.settle(buyModule(this.save, id)) ? 'bought' : null;
    if (!toggleModule(this.save, id)) return null;
    writeSave(this.save);
    return 'moved';
  }

  /** Biscuit's card in the crew list. */
  private pet(): void {
    this.audio.purr();
    if (++this.pets >= PAW.pets) this.foundPaw('lap');
  }

  /** A new print, if it is one. The ninth lets the cat out. */
  private foundPaw(id: PawId): boolean {
    if (!findPaw(this.save, id)) return false;
    writeSave(this.save);
    this.audio.purr();
    this.ui.toast(`Paw print ${pawsFound(this.save)} of ${PAWS.length}: ${PAWS.find((p) => p.id === id)!.title}`, 'ω', true);
    if (pawsFound(this.save) === PAWS.length) {
      this.ui.toast('Something has got out of its box. It is in the Hangar.', '⚑', true);
      this.settle(true);
    }
    return true;
  }

  /** What follows a purchase. */
  private settle(ok: boolean): boolean {
    if (ok) {
      const unlocked = checkAchievements(this.save, null);
      for (const a of unlocked) this.ui.toast(`Achievement: ${a.name}`, '★', true);
      this.link.unlocked(unlocked);
      // A Workshop purchase can unlock a ship, and with it that ship's log entry.
      for (const e of checkLogbook(this.save)) this.ui.toast(`New log entry: ${e.title}`, '✦', true);
      writeSave(this.save);
    }
    return ok;
  }

  // ───────────────────────── frame loop ─────────────────────────

  private frame = (now: number): void => {
    if (this.renderer.postFxActive) this.renderer.postfx?.reportFrameTime(now - this.last);
    const realDt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (realDt > 0) this.fps += (1 / realDt - this.fps) * 0.05;
    this.input.pollGamepad();
    this.renderer.hud.touch = this.isTouch() && !this.coop;
    this.renderer.hud.fps = this.fps;
    this.renderer.arena.ultKeys = this.ultKeys();
    this.renderer.beat = this.audio.music?.beatPulse() ?? 0;
    this.ui.chase(!!this.world?.engine && this.state !== 'title' && this.state !== 'results');
    // Whenever the run waits for the player, so does the band.
    this.audio.music?.muffle(this.state === 'levelup' || this.state === 'paused' || this.state === 'board' || this.state === 'dying' || this.state === 'victory' || (this.state === 'playing' && !!this.world?.engine));

    try {
      if (this.link.presenceDue(realDt)) this.link.setPresence(this.presenceSnapshot());
      if (this.state === 'title' || this.state === 'results' || this.state === 'lobby') {
        this.input.consumePause();
        if (this.showing) this.stepReel(this.showing, realDt);
        else if (!this.returning) this.stepAttract(realDt);
        this.buildReel(realDt);
        if (this.state === 'title') this.stepReturn(realDt);
        if (this.state === 'lobby' && this.lobby) {
          if (this.lobby.update(realDt) === 'start') this.launchCoop();
          else if (this.lobby.countdown >= 0) this.ui.lobbyTick();
        }
      } else if (this.state === 'board') this.stepBoard(realDt);
      else if (this.night) this.stepParty(this.night, realDt);
      else if (this.world) {
        this.stepGame(realDt);
      }
    } catch (err) {
      console.error(err);
    }
    requestAnimationFrame(this.frame);
  };

  private stepAttract(realDt: number): void {
    this.renderer.intensity = 0;
    const w = this.attract;
    this.advance(w, realDt, () => {
      w.update(DT, botInput(w, this.attractRng, { skill: 0.75 }, 0));
      botResolvePending(w, this.attractRng, (o, pid) => applyOffer(w, o, pid));
      return true;
    });
    this.renderer.consume(w.events, w);
    w.events.length = 0;
    w.hitstop = 0;
    w.slowmoT = 0;
    this.paint(w, realDt, { attract: true, realDt });
    if (w.gameOver || w.time > 150) this.attract = this.newAttractWorld();
  }

  /** Picks the best moments of the run just flown and starts on its reel. `cause`: what took the hull, if known. */
  private cutHighlights(w: World, cause = ''): Moment[] {
    const log = this.log!;
    log.close(w);
    this.log = null;
    // A Trial out of time and a finished Row are over too, with the ship in one piece.
    const moments = this.moments.reel(log.ticks, w.players.some((p) => p.alive) ? null : cause);
    this.reel = moments.length > 0 ? new Reel(log, moments) : null;
    this.clip = null;
    this.pictures = pictureOrder(moments);
    this.pictureAt = 0;
    // A dare is flown in the ship as it left the yard.
    this.reelPaint = w.coop || this.dare ? null : paintOf(w.cfg.ship, wornPaint(this.save, w.cfg.ship)).color;
    return moments;
  }

  /** The run just flown is put together again while the results are read. */
  private buildReel(realDt: number): void {
    const { reel } = this;
    if (!reel || reel.state !== 'building') return;
    reel.build(aside(realDt));
    this.ui.reelProgress(reel);
  }

  private watchReel(record: boolean): void {
    if (this.state !== 'results' || this.showing || this.reel?.state !== 'ready') return;
    this.showing = new ReelPlayer(this.reel);
    const type = record ? clipType() : null;
    if (type) {
      const { width, height } = this.renderer.canvas;
      this.recorder = new ClipRecorder(type, width >= height, this.audio.tap());
    }
    this.audio.music?.start('game');
    this.cutReel(0);
  }

  /** Shows a moment of the reel; past the last one, the results are back. */
  private cutReel(i: number): void {
    const s = this.showing;
    if (!s) return;
    if (!s.cut(Math.max(0, i))) {
      this.closeReel(true);
      return;
    }
    this.renderer.setPaint(this.reelPaint);
    this.renderer.reset(s.world);
    this.ui.showReel(s.reel.moments, s.index, s.time, !!this.recorder);
  }

  /** `whole`: it played to its end. A video that was cut short is thrown away. */
  private closeReel(whole = false): void {
    const { showing, recorder } = this;
    if (!showing) return;
    this.showing = this.recorder = null;
    if (recorder) {
      const reel = this.reel;
      void recorder.finish().then((clip) => {
        this.audio.untap();
        // By now the next run may have started.
        if (!whole || !clip || this.reel !== reel) return;
        this.clip = clip;
        if (!this.showing) this.ui.clipReady(clip.size);
      });
    }
    this.audio.music?.start('menu');
    this.attract = this.newAttractWorld();
    this.ui.backToResults();
  }

  /** Takes the camera out: 0 stays with the moment it was on, 1 goes to the next. */
  private photograph(by: number): void {
    if (this.state !== 'results' || this.showing || this.reel?.state !== 'ready') return;
    this.pictureAt = (this.pictureAt + by) % this.pictures.length;
    const s = new ReelPlayer(this.reel, true);
    s.cut(this.pictures[this.pictureAt]!);
    this.showing = s;
    this.atBeat = null;
    this.snap = false;
    this.audio.music?.start('game');
    this.renderer.setPaint(this.reelPaint);
    this.renderer.reset(s.world);
    this.ui.showPhoto(s.moment, this.isTouch());
  }

  private closePhoto(): void {
    this.showing = this.atBeat = null;
    this.audio.music?.start('menu');
    this.attract = this.newAttractWorld();
    this.ui.backToResults('[data-act="postcard"]');
  }

  /** After a frame with the camera out: takes the picture when somebody presses, or keeps the one at the beat. */
  private stepPhoto(s: ReelPlayer): void {
    const w = s.world;
    const take = (): HTMLCanvasElement => {
      const up = w.players.filter((p) => w.isUp(p));
      const seen = up.length > 0 ? up : w.players;
      let x = seen.reduce((n, p) => n + p.x, 0) / seen.length, y = seen.reduce((n, p) => n + p.y, 0) / seen.length;
      // Not only who did it: some of what was done, too.
      const { spot } = s.moment;
      if (spot) [x, y] = [x + (spot.x - x) * 0.55, y + (spot.y - y) * 0.55];
      const [cx, cy] = this.renderer.worldToScreen(x, y);
      const k = this.renderer.layers[0]!.width / window.innerWidth;
      return takePicture(this.renderer.layers, { x: cx * k, y: cy * k });
    };
    if (s.ripe) this.atBeat ??= take();
    if (!this.snap && !s.over) return;
    const shot = this.snap || !this.atBeat ? take() : this.atBeat;
    const pilots = w.players.map((p) => ({ ship: p.ship, color: w.coop ? PLAYER_COLORS[p.pid]! : this.reelPaint ?? PLAYER_COLORS[0]! }));
    this.showing = this.atBeat = null;
    this.audio.shutter();
    this.audio.music?.start('menu');
    this.attract = this.newAttractWorld();
    const day = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase();
    this.ui.showPostcard(new Postcard(shot, { moment: s.moment, sector: w.sector, time: s.time, pilots, lines: postcardLines(s.moment, w.players[0]!.ship), proud: this.proud, ...(!w.coop && w.players[0]!.run.name ? { hull: shipName(w.players[0]!.run.name) } : {}) }, this.ui.art, day), this.pictures.length > 1, this.isTouch());
  }

  /** The last run's highlights are of no more use. */
  private dropReel(): void {
    if (this.recorder) void this.recorder.finish().then(() => this.audio.untap());
    this.reel = this.showing = this.recorder = this.clip = this.atBeat = null;
  }

  /** Runs the ticks that `seconds` of game time are worth, as long as `tick` says to go on. Returns the seconds simulated. */
  private advance(w: World, seconds: number, tick: () => boolean): number {
    this.acc += seconds;
    let steps = 0;
    for (let on = true; on && this.acc >= DT && steps < MAX_STEPS; steps++) {
      this.between.mark(w);
      on = tick();
      this.acc -= DT;
    }
    if (steps === MAX_STEPS) this.acc = 0;
    // One tick a picture: with most of one left over, the picture is as fresh as it can be, and never gets two or none.
    if (Math.abs(seconds - DT) < FRESH.near && this.acc < DT) this.acc += clamp(FRESH.left * DT - this.acc, -FRESH.settle * DT, FRESH.settle * DT);
    return steps * DT;
  }

  /** Draws a world as it is between its last two ticks. `dt`: seconds that went by in it. */
  private paint(w: World, dt: number, opts: Parameters<Renderer['draw']>[2]): void {
    this.between.show(w, this.acc / DT, () => this.renderer.draw(w, dt, opts));
  }

  private stepReel(s: ReelPlayer, realDt: number): void {
    const w = s.world;
    const dt = s.frame(realDt, this.between);
    this.renderer.intensity = clamp(w.enemies.length / 220 + w.combo / 250 + (w.boss ? 0.3 : 0), 0, 1);
    this.renderer.consume(w.events, w);
    this.audio.follow(w, this.renderer.intensity);
    this.audio.consume(w.events);
    w.events.length = 0;
    this.between.show(w, s.part, () => this.renderer.draw(w, dt, { attract: true, realDt }));
    if (s.photo) {
      this.stepPhoto(s);
      return;
    }
    this.recorder?.frame(this.renderer.layers, s.moment, s.time, s.age);
    this.ui.reelAt(s.progress);
    if (s.over) this.cutReel(s.index + 1);
  }

  private stepGame(realDt: number): void {
    const w = this.world!;
    const log = this.log!;
    // Seconds simulated, and seconds that went by in the picture: it moves between ticks too.
    let simDt = 0, flow = 0;

    // A controller that dropped on a level-up, victory or dying screen pauses as soon as play is back.
    if (this.state === 'playing' && this.lossPending.size > 0) this.pauseForLoss();

    if (this.state === 'playing') {
      this.sessionPlay += realDt;
      if (this.input.consumePause()) {
        this.pause();
      } else if (w.hitstop > 0) {
        w.hitstop = this.renderer.entrance.readable && this.input.dashWaiting ? 0 : w.hitstop - realDt;
      } else {
        let scale = 1;
        if (w.slowmoT > 0) {
          scale = w.slowmoScale;
          w.slowmoT -= realDt;
          if (w.slowmoT <= 0) w.slowmoScale = 1;
        }
        flow = realDt * scale;
        const co = this.coop;
        // Mouse steering: P1 in solo; in co-op the kbA pilot (the mouse belongs to kbA).
        const mousePid = co ? co.roster.findIndex((r) => r.device === 'kbA') : 0;
        const [psx, psy] = mousePid >= 0 ? this.screenPos(w.players[mousePid]!) : [0, 0];
        simDt = this.advance(w, flow, () => {
          if (co) {
            log.tick(w, this.coopInputs(w, co.roster, mousePid, psx, psy));
          } else {
            const input = this.debug.autoplay ? botInput(w, this.botRng, { skill: 0.9 }, 0) : this.input.read(psx, psy);
            if (input.dash && this.tutorialStage === 2) {
              this.tutorialStage = 3;
              this.ui.tutorial(null);
            }
            if (input.ult && this.tutorialStage === 4) {
              this.tutorialStage = 5;
              this.ui.tutorial(null);
            }
            if (this.tutorialStage === 1 && (input.mx !== 0 || input.my !== 0) && this.tutorialT > 1.5) this.advanceTutorial();
            log.tick(w, input);
          }
          // Once the Row is flown, nobody deals the cards that are left.
          // The light has the stage until it is all the way out, and then the victory screen has.
          if (w.dawn > 0) return !w.gameOver;
          return !w.gameOver && !this.outlasted(w) && (!w.hasPendingPicks() || !!w.director.row?.done);
        });
      }
      this.updateTutorial(realDt);
      this.liveMissions(realDt);
    } else if (this.state === 'paused' && this.input.consumePause()) {
      this.resume();
    } else if (this.state === 'dying') {
      this.dyingT -= realDt;
      simDt = flow = realDt * 0.3;
      if (this.dyingT <= 0) {
        this.endRun();
        return;
      }
    }

    // Feedback. What a weapon has turned into is shown once the last card is off the screen.
    const later = this.state === 'playing' ? [] : w.events.filter(unveiled);
    if (later.length > 0) w.events = w.events.filter((ev) => !unveiled(ev));
    if (this.coop) this.announceCoop(w.events);
    else if (w.events.some((ev) => ev.t === 'overboard')) this.ui.announce('Your engine is overboard. Follow the arrows and catch it.');
    this.hailMates(w.events);
    this.lunchtime(w.events);
    this.nameShips(w, simDt);
    if (w.events.some((ev) => ev.t === 'bell')) this.ui.announce('The bell is home.');
    const left = untilDawn(w);
    if (left === DAWN.soon && this.left !== left) {
      this.story.signal({ kind: 'lastCall' });
      this.ui.announce('Thirty seconds until the light holds.');
    }
    this.left = left;
    // The Overlord leaves his crown to whoever beat him in Overtime, there and then.
    if (!w.director.row && w.events.some((ev) => ev.t === 'kill' && ev.kind === 'facetius')) this.renderer.settings.crown = this.save.settings.crown;
    this.renderer.consume(w.events, w);
    this.audio.consume(w.events);
    this.haptics.consume(w.events, w.players.length);
    if (!w.trial) this.storyLink.frame(w, w.events);
    else if (this.pass) this.takeLead(w);
    this.tape.frame(w);
    this.moments.frame(w, log.ticks);
    this.ghostTape?.frame(w);
    this.race?.frame(w, simDt);
    for (const id of this.paws.frame(w, simDt)) if (!forFun(w) && this.foundPaw(id)) this.story.signal({ kind: 'paw' });
    if (this.coop) this.squadTape.frame(w, simDt);
    this.climb(w, simDt);
    w.events = later;
    // While a captain comes in, tips and the crew wait.
    const stage = this.state === 'playing' && this.renderer.entrance.showing;
    document.body.classList.toggle('entrance', stage);
    if ((this.state === 'playing' && !stage) || this.state === 'dying') this.story.update(realDt);
    this.presentComms();
    this.comms.updateFade(realDt, (r) => {
      const [minX, minY] = this.renderer.screenToWorld(r.left, r.top);
      const [maxX, maxY] = this.renderer.screenToWorld(r.right, r.bottom);
      return gameplayUnder(w, minX, minY, maxX, maxY);
    });
    this.renderer.callouts.floor = stage ? 0 : this.comms.dockedBottom * this.renderer.dpr;
    const intensity = clamp(w.enemies.length / 220 + w.combo / 250 + (w.boss ? 0.3 : 0), 0, 1);
    this.renderer.intensity = intensity;
    this.audio.follow(w, intensity);

    this.paint(w, flow, {
      attract: false, realDt,
      modal: this.state === 'paused' || this.state === 'levelup' || this.state === 'victory',
    });

    if (this.debug.autoplay && this.state === 'levelup') {
      this.autoPickT += realDt;
      if (this.autoPickT > 0.6) {
        this.autoPickT = 0;
        this.pick(0);
      }
    } else if (this.state === 'levelup' && this.coop && this.currentPick && this.coop.roster[this.currentPick.pid]?.device === 'bot') {
      // Bot pilots pick for themselves after a short beat, so humans can see what they took.
      this.botPickT += realDt;
      if (this.botPickT > BOT_PICK_DELAY) {
        this.botPickT = 0;
        const pid = this.currentPick.pid;
        const choice = botPick(w, this.offers, this.botRngs[pid] ?? this.botRng, pid);
        this.pick(Math.max(0, this.offers.indexOf(choice)));
      }
    }
    if (this.debug.autoplay && this.state === 'victory') this.continueOvertime();
    if (this.state !== 'playing') return;
    if (w.gameOver) {
      this.killedBy = w.boss && !w.boss.dead ? bossIdFromName(w.boss.kind) : null;
      this.state = 'dying';
      this.keep();

      this.dyingT = w.director.row?.done ? 0 : w.trial ? 1 : 1.3;
      this.input.gameActive = false;
      this.ui.tutorial(null);
      return;
    }
    if (this.outlasted(w)) {
      this.victoryShown = true;
      this.state = 'victory';
      this.input.gameActive = false;
      this.input.releaseAll();
      this.ui.showVictory(w);
      return;
    }
    // Nothing is left to build for once the last captain of the row is down.
    if (w.hasPendingPicks() && !w.director.row?.done && w.dawn <= 0) this.openLevelUp();
  }

  /** The storm is over, the light has settled, and nobody has said so yet. */
  private outlasted(w: World): boolean {
    return w.victory && !w.director.row && !this.victoryShown && w.dawn <= 0;
  }

  /** One tick of co-op input, in pid order: each device drives only its own pilot. */
  private coopInputs(w: World, roster: readonly RosterEntry[], mousePid: number, psx: number, psy: number): ControlInput[] {
    return w.players.map((_, i) => {
      const d = roster[i]?.device ?? 'bot';
      if (this.debug.autoplay || d === 'bot') return botInput(w, this.botRngs[i] ?? this.botRng, { skill: 0.9 }, i);
      return i === mousePid ? this.input.readSlot(d, psx, psy) : this.input.readSlot(d, 0, 0);
    });
  }

  private advanceTutorial(): void {
    this.tutorialStage = 2;
    this.tutorialT = 0;
    const touch = this.isTouch();
    this.ui.tutorial(touch ? 'TAP DASH TO DASH' : `PRESS ${hintKey(this.save.settings.keys, 'dash')} TO DASH`, `${touch ? 'Or lift your thumb and flick. ' : ''}Your hull is invulnerable mid-dash. Dash through enemy crystals to damage them.`);
  }

  private updateTutorial(realDt: number): void {
    if (this.world?.trial && this.tutorialT >= 0) {
      this.tutorialT += realDt;
      if (this.tutorialT > 4.5) {
        this.tutorialT = -1;
        this.ui.tutorial(null);
      }
      return;
    }
    // The last lesson waits for the first full ultimate meter.
    const p = this.world?.players[0];
    if (this.tutorialStage === 3 && p && ultReady(p)) {
      this.tutorialStage = 4;
      this.tutorialT = 0;
      this.lessonT = -1;
      const ult = ULTS[p.ult];
      this.ui.tutorial(this.isTouch() ? 'TAP THE GOLD RING' : `PRESS ${this.renderer.arena.ultKeys[0] ?? 'Q'} FOR YOUR ULTIMATE`, `${ult.name}: ${ult.text}`);
      return;
    }
    if (this.tutorialStage === 0 || this.tutorialStage === 3 || this.tutorialStage >= 5) {
      this.updateLessons(realDt);
      return;
    }
    this.tutorialT += realDt;
    if (this.tutorialStage === 1 && this.tutorialT > 4) this.advanceTutorial();
    else if (this.tutorialStage === 2 && this.tutorialT > 9) {
      this.tutorialStage = 3;
      this.ui.tutorial(null);
    } else if (this.tutorialStage === 4 && this.tutorialT > 9) {
      this.tutorialStage = 5;
      this.ui.tutorial(null);
    }
  }

  private updateLessons(realDt: number): void {
    const w = this.world;
    if (!this.lessons || !w || this.state !== 'playing' || this.renderer.entrance.showing) return;
    if (this.lessonT >= 0) {
      this.lessonT += realDt;
      if (this.lessonT > LESSON.show || this.lessons.over(w)) {
        this.lessonT = -1;
        this.ui.tutorial(null);
      }
    }
    const lesson = this.lessons.next(w, realDt);
    if (!lesson) return;
    this.lessonT = 0;
    this.ui.tutorial(lesson.title, lesson.text);
  }

  private liveMissions(realDt: number): void {
    const w = this.world;
    if (!w || w.trial || this.dare || forFun(w)) return;
    this.missionCheckT -= realDt;
    if (this.missionCheckT > 0) return;
    this.missionCheckT = 0.5;
    const r = resultFromWorld(w);
    if (!this.coop) r.daily = this.dailyRun;
    for (const m of missionsSatisfiedLive(this.save, r)) {
      const key = `${m.def}:${m.tier}`;
      if (this.announced.has(key)) continue;
      this.announced.add(key);
      this.ui.toast(`Mission complete: ${missionText(m)}  +${missionReward(m.tier)} ◈`, '✓', true);
      this.audio.uiBuy();
    }
  }
}

/** Under house rules a run counts for nothing but itself. */
const forFun = (w: World): boolean => w.cfg.rules.length > 0 && !w.cfg.daily;

function readDebugParams(): { autoplay: boolean; warp: number; coop: number; bots: boolean; trial: TrialId | null; party: PartyId | null; noFx: boolean; seed: number | null; fxq: 0 | 1 | 2 | 3 | 'auto'; storm: number | null; house: RuleId[] | null } {
  try {
    const q = new URLSearchParams(window.location.search);
    const seed = q.has('seed') && /^\d+$/.test(q.get('seed')!) ? Number(q.get('seed')) : NaN;
    return {
      seed: Number.isSafeInteger(seed) && seed <= 0xffffffff ? seed : null,
      autoplay: q.has('autoplay'),
      warp: Math.max(0, Number(q.get('warp') ?? 0) || 0),
      coop: Math.min(MAX_PLAYERS, Math.max(0, Math.floor(Number(q.get('coop') ?? 0) || 0))),
      bots: q.has('bots'),
      trial: TRIAL_IDS.find((id) => id === q.get('trial')) ?? null,
      party: PARTY_IDS.find((id) => id === q.get('party')) ?? null,
      noFx: q.get('fx') === '0',
      fxq: /^[0-3]$/.test(q.get('fxq') ?? '') ? Number(q.get('fxq')) as 0 | 1 | 2 | 3 : 'auto',
      storm: /^\d+$/.test(q.get('storm') ?? '') ? Number(q.get('storm')) : null,
      house: q.has('house') ? tidyRules(q.get('house')!.split(',')) : null,
    };
  } catch {
    return { autoplay: false, warp: 0, coop: 0, bots: false, trial: null, party: null, noFx: false, seed: null, fxq: 'auto', storm: null, house: null };
  }
}
