import { TAU, clamp, formatNumber, lerp, formatTime } from '../core/math';
import type { StickState } from '../core/input';
import { tableLayout, type TableLayout } from '../core/table';
import { dashLayout, TOUCH_RADIUS, ultLayout } from '../core/touch';
import { COMBO_TIERS } from '../game/combo';
import { MAX_PLAYERS, PLAYER_COLORS, PLAYER_MARKS, ZOOM_MAX } from '../game/content/coop';
import { PARTY, POTATO } from '../game/content/party';
import { BALL, SHIPS, livesLeft } from '../game/content/ships';
import { ULTS } from '../game/content/ults';
import { WEAPONS } from '../game/content/weapons';
import type { EnemyKind, GameEvent, ShapeId } from '../game/types';
import { PAW_BLAST, ultReady } from '../game/ultimates';
import { UNVEIL } from '../game/unveil';
import type { World } from '../game/world';
import { Background, hexAlpha } from './background';
import { AFFIXES } from '../game/content/affixes';
import { ENEMIES } from '../game/content/enemies';
import { RESONANCES } from '../game/content/resonances';
import { MEDAL_NAMES } from '../game/content/trials';
import { rowClock } from '../meta/row';
import { STRIKE } from '../game/content/comets';
import { FLASHOVER, WEATHER } from '../game/content/weather';
import { MATES } from '../game/content/mates';
import { LUNCH, LUNCHES } from '../game/content/lunch';
import { ROUTES } from '../game/content/routes';
import { GATES, SIGNALS } from '../game/content/signals';
import { ULT_COLOR, drawArenaHud, type ArenaHudState } from './arenahud';
import { Arcs, Callouts, FloatTexts, type FloatText, SectorCard, Shake } from './effects';
import { followCamera, partyView, viewOf } from './camera';
import { PilotOverlay } from './pilots';
import { EntityFx, DOWNED_ACCENT, pilotColors } from './entityfx';
import { ArsenalFx } from './arsenalfx';
import { COMET_COLORS, CometFx, cometColor } from './cometfx';
import { FieldFx } from './fieldfx';
import { MateFx } from './matefx';
import { LatticeFx } from './latticefx';
import { MarksFx } from './marksfx';
import { SECTORS, type GalaxyEvent } from './galaxy';
import { gridEvent, gridFrame } from './gridfx';
import { WARP_LEAD, anticipatedSector } from './sectorwarp';
import { DARE_COLOR, rivalColor, type Rival } from '../meta/board';
import { coopHudBand, drawHud, touchControls, type HudState } from './hud';
import { PAL, gemTier } from './palette';
import { FusionFx } from './fusionfx';
import { UnveilFx, type Unveiling } from './unveilfx';
import { Entrance, type Arrival } from './entrance';
import { DawnFx } from './dawnfx';
import { DAWN, untilDawn } from '../game/dawn';
import { DarkFx } from './dark';
import { PawFx } from './pawfx';
import { TagFx } from './tagfx';
import { BallFx } from './ballfx';
import { ballRadius } from '../game/ball';
import { Particles } from './particles';
import { PostFx, flashBudget, lowHpPressure, type FxQuality } from './postfx';
import { SpriteCache, makeGlowDot, type SpriteShape } from './sprites';
import { GRID_TINTS, WarpGrid, gridSpacingFor } from './warpgrid';
import { WeatherFx } from './weatherfx';
import { drawSnow, paintBow } from './winterfx';
import { GHOST_COLOR, GhostFx } from './ghostfx';
import { ENGINE_COLOR, OverboardFx } from './overboardfx';
import { HAZARD, PartyFx, type PartyEvent } from './partyfx';
import { drawPartyHud, drawTableHud, forBoth, partyLayout, type PartyTable } from './partyhud';
import { pilotName, shoutName } from '../meta/names';

/** What to say when a whole parade is gone. */
const PARADED: Record<ShapeId, string> = { arrow: 'POINT TAKEN', line: 'END OF THE LINE', smile: 'WIPED THAT SMILE OFF', heart: 'HEARTBREAKER', ring: 'RING CLEANING' };
const PARADE_COLOR = '#ffd98a';

/** What to call a wrecking ball at each of its sizes (`BALL.steps`). */
const GERALD = ['GERALD IS GROWING', 'BIG GERALD', 'HUGE GERALD', 'COLOSSAL GERALD'];
const MEDAL_TINTS = ['', '#e0935a', '#cfd8ea', '#ffd23f'];

export interface RenderSettings {
  shake: number;
  /** 0..1; 0 = the grid never moves, events still glow. */
  gridMotion: number;
  flashes: boolean;
  damageNumbers: boolean;
  showFps: boolean;
  trail: string;
  /** Every pilot wears the Overlord's crown. */
  crown: boolean;
  /** Snow, a hat for everybody, and a bow on every cache. */
  winter: boolean;
  /** A ring on every alien shot and tape along whatever is about to hurt (marksfx.ts). */
  marks: boolean;
}

interface Blast {
  x: number;
  y: number;
  r: number;
  life: number;
  max: number;
  color: string;
}

const FX_GLOW = 0.15;
const FX_PUNCH = 0.6;
/** Seconds between two near misses that still count as a row. */
const SHAVE_ROW = 1.6;

const TARGET_AREA_DESKTOP = 1366 * 768;
const TARGET_AREA_MOBILE = 470 * 980;

export class Renderer {
  readonly canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  readonly hudCtx: CanvasRenderingContext2D;
  readonly worldCanvas: HTMLCanvasElement;
  private readonly worldCtx: CanvasRenderingContext2D;
  readonly postfx: PostFx | null;
  private fxWanted = true;
  private fxOn = false;
  private worldScale = 1;
  costTier = 4;
  private hurtCaT = 0;
  private camZoom = 1;
  dpr = 1;
  /** Small coarse-pointer displays use a lighter world, with a native-resolution HUD. */
  phone = false;
  /** CSS px size. */
  cssW = 0;
  cssH = 0;
  /** Device px size. */
  w = 0;
  h = 0;
  /** CSS px per world unit. */
  scale = 1;
  /** UI scale in device px. */
  ui = 1;
  camX = 0;
  camY = 0;

  readonly sprites = new SpriteCache();
  readonly particles = new Particles();
  readonly texts = new FloatTexts();
  readonly callouts = new Callouts();
  readonly arcs = new Arcs();
  readonly shake = new Shake();
  readonly sectorCard = new SectorCard();
  /** Starships, crystal enemies, shatter, explosions and trails. */
  readonly fx = new EntityFx();
  private readonly pilots = new PilotOverlay();
  /** Ultimates (fields, shells, frozen time). */
  private readonly field = new FieldFx();
  private readonly mates = new MateFx();
  private readonly lattice = new LatticeFx();
  private readonly marks = new MarksFx();
  private readonly arsenal = new ArsenalFx();
  private readonly fusions = new FusionFx();
  private readonly unveils = new UnveilFx();
  readonly entrance = new Entrance();
  private readonly dawn = new DawnFx();
  /** What there is between you and a captain (the app asks the save). */
  duel: (kind: EnemyKind, world: World) => string = () => '';
  private readonly comets = new CometFx();
  private readonly tags = new TagFx();
  private readonly balls = new BallFx();
  private readonly weather = new WeatherFx();
  /** Set by the app after `reset`, for the one world it belongs to. */
  readonly ghosts = new GhostFx();
  private readonly overboard = new OverboardFx();
  private readonly party = new PartyFx();
  /** Names and stars for a party game. */
  table: PartyTable = { names: [], stars: [], people: 0, across: false };
  /** Two captains face to face at one touch screen: whose hands go where. */
  seats: TableLayout | null = null;
  /** Their thumbs (the app points this at the input's own). */
  sticks: readonly StickState[] = [];
  /** HUD additions beside the classic HUD (ultimate meters). */
  readonly arena: ArenaHudState = { ultButton: { x: 0, y: 0, r: 0 }, ultKeys: ['Q'], trialBest: null, turn: null, race: null, row: null, chase: null };
  /** Galaxy events (warp phases, sector ready), forwarded for audio and the sector card. */
  onGalaxy: ((e: GalaxyEvent) => void) | null = null;
  readonly grid = new WarpGrid();
  /** Last frame's grid forces, update and draw, excluding the backdrop (ms). */
  gridMs = 0;
  private readonly gridPrev = new Float32Array(MAX_PLAYERS * 2);
  private gridZoom = 1;
  private gridHit = 0;
  private gridSlow = 0;
  readonly bg = new Background((e) => this.onGalaxyEvent(e));
  private blasts: Blast[] = [];
  private readonly paws = new PawFx();
  private readonly dark = new DarkFx();
  /** How often this run has explained tag teams. */
  private tagHints = 0;
  private flash = { color: '#ffffff', a: 0 };
  /** Close shaves in a row, per pilot, and when the row ends (sim time). */
  private shaves = Array.from({ length: MAX_PLAYERS }, () => ({ n: 0, until: 0, text: null as FloatText | null }));
  private bulletDot: HTMLCanvasElement;
  private time = 0;
  beat = 0;
  intensity = 0;
  hud: HudState;
  /** The touch buttons are on the left. */
  private lefty = false;
  settings: RenderSettings = { shake: 1, gridMotion: 1, flashes: true, damageNumbers: true, showFps: false, trail: '#7ff9ff', crown: false, winter: false, marks: false };

  constructor(canvas: HTMLCanvasElement, fxCanvas: HTMLCanvasElement | null = null) {
    this.canvas = canvas;
    this.postfx = fxCanvas ? PostFx.create(fxCanvas) : null;
    const ctx = canvas.getContext('2d', { alpha: this.postfx !== null });
    if (!ctx) throw new Error('Canvas 2D not supported');
    this.ctx = this.hudCtx = ctx;
    this.worldCanvas = document.createElement('canvas');
    const worldCtx = this.worldCanvas.getContext('2d', { alpha: false });
    if (!worldCtx) throw new Error('Canvas 2D not supported');
    this.worldCtx = worldCtx;
    if (this.postfx) {
      this.postfx.onActiveChange = () => this.applyFxMode();
      this.postfx.onQualityChange = (q, rs) => this.onFxQuality(q, rs);
    }
    this.bulletDot = makeGlowDot('rgba(255,79,122,0.9)', '#fff0f4', 64);
    this.hud = {
      bestScore: 0,
      touch: false,
      fps: 60,
      showFps: false,
      fxLabel: '2D',
      xpFlash: 0,
      hpFlash: Array<number>(MAX_PLAYERS).fill(0),
      comboBreak: null,
      dashButton: { x: 0, y: 0, r: 0 },
      stick: { active: false, ox: 0, oy: 0, x: 0, y: 0 },
      pauseInset: 0,
    };
    this.resize();
    this.applyFxMode();
  }

  /** Recomputes sizes; returns the visible half extents in world units. */
  resize(): { halfW: number; halfH: number } {
    const cssW = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const cssH = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cssW = cssW;
    this.cssH = cssH;
    this.phone = Math.min(cssW, cssH) <= 600 && window.matchMedia('(pointer: coarse)').matches;
    if (this.postfx) this.postfx.resolutionLimit = this.phone ? Math.min(1, 1.25 / this.dpr) : 1;
    this.worldScale = this.fxOn && this.postfx ? this.postfx.renderScale : 1;
    this.w = Math.round(cssW * this.dpr);
    this.h = Math.round(cssH * this.dpr);
    if (this.canvas.width !== this.w || this.canvas.height !== this.h) {
      this.canvas.width = this.w;
      this.canvas.height = this.h;
    }
    this.postfx?.resize(this.w, this.h);
    this.sizeWorldCanvas();
    const short = Math.min(cssW, cssH);
    const t = clamp((short - 420) / (900 - 420), 0, 1);
    const targetArea = lerp(TARGET_AREA_MOBILE, TARGET_AREA_DESKTOP, t);
    this.scale = Math.sqrt((cssW * cssH) / targetArea);
    this.ui = clamp(short / 760, 0.72, 1.35) * this.dpr;
    this.sprites.setResolution(this.scale * this.dpr * this.worldScale);
    this.fx.setResolution(this.scale * this.dpr * this.worldScale);
    this.placeButtons();
    this.hud.stickRadius = this.phone ? TOUCH_RADIUS * this.dpr : undefined;
    const safe = getComputedStyle(document.documentElement), inset = (side: string): number => parseFloat(safe.getPropertyValue(`--safe-${side}`)) || 0;
    this.seats = this.table.across ? tableLayout(this.w, this.h, this.dpr, [inset('bottom'), inset('top')]) : null;
    this.party.across = !!this.seats;
    this.applyEffectBudget();
    this.applyGridTier();
    // The DOM pause button is 40px + 10px margin (CSS px).
    this.hud.pauseInset = 50 * this.dpr;
    this.resizeGrid();
    return { halfW: cssW / 2 / this.scale, halfH: cssH / 2 / this.scale };
  }

  /** The dash button and the gold ring, under the thumb that does not steer. */
  private placeButtons(): void {
    const { ui, lefty } = this;
    this.hud.dashButton = { x: lefty ? 74 * ui : this.w - 74 * ui, y: this.h - 96 * ui, r: 44 * ui };
    if (this.phone) {
      const safe = getComputedStyle(document.documentElement);
      this.hud.dashButton = dashLayout(this.cssW, this.cssH, this.dpr,
        parseFloat(safe.getPropertyValue(lefty ? '--safe-left' : '--safe-right')) || 0, parseFloat(safe.getPropertyValue('--safe-bottom')) || 0, lefty);
    }
    this.arena.ultButton = ultLayout(this.hud.dashButton, lefty);
  }

  setLefty(on: boolean): void {
    if (on === this.lefty) return;
    this.lefty = on;
    this.placeButtons();
  }

  private resizeGrid(): void {
    const vw = this.cssW / this.scale * this.gridZoom + 60;
    const vh = this.cssH / this.scale * this.gridZoom + 60;
    this.grid.resize(vw, vh, gridSpacingFor(vw, vh));
  }

  private applyGridTier(): void {
    this.grid.quality = this.postFxActive || (this.fxWanted && this.postfx?.autoOff) ? 0 : 1;
    this.grid.setRate(this.phone || this.costTier <= 1 ? 30 : 60);
  }

  private sizeWorldCanvas(): void {
    const w = this.fxOn ? Math.max(1, Math.round(this.w * this.worldScale)) : 1;
    const h = this.fxOn ? Math.max(1, Math.round(this.h * this.worldScale)) : 1;
    if (this.worldCanvas.width !== w || this.worldCanvas.height !== h) {
      this.worldCanvas.width = w;
      this.worldCanvas.height = h;
    }
  }

  private view(tw: number, th: number, s: number): { k: number; ox: number; oy: number } {
    return viewOf(this.camX, this.camY, this.camZoom, this.scale, this.dpr, tw, th, s, this.shake.x, this.shake.y);
  }

  /** Steady camera, in CSS pixels: input and DOM overlays do not shake. */
  worldToScreen(x: number, y: number): [number, number] {
    const v = viewOf(this.camX, this.camY, this.camZoom, this.scale, this.dpr, this.w, this.h, 1, 0, 0);
    return [(x * v.k + v.ox) / this.dpr, (y * v.k + v.oy) / this.dpr];
  }

  screenToWorld(cssX: number, cssY: number): [number, number] {
    const v = viewOf(this.camX, this.camY, this.camZoom, this.scale, this.dpr, this.w, this.h, 1, 0, 0);
    return [(cssX * this.dpr - v.ox) / v.k, (cssY * this.dpr - v.oy) / v.k];
  }

  /** Below the row of plates. */
  private partyCam(): { zoom: number; camY: number } {
    if (this.seats) return { zoom: (PARTY.ring * this.scale * this.dpr) / this.seats.ring, camY: 0 };
    return partyView(PARTY.ring, this.cssW, this.cssH, this.scale, partyLayout(2, this.w, this.h, this.ui, this.hud.pauseInset).top / this.dpr);
  }

  private standStill(): void {
    const { zoom, camY } = this.partyCam();
    this.camZoom = zoom;
    this.camX = 0;
    this.camY = camY;
  }

  get viewZoom(): number { return this.camZoom; }

  /** A place on the Fleet Board taken for the first time. */
  /** `place`: null for another captain on this device, who has none. */
  overtake(rival: Rival, place: number | null): void {
    this.callouts.addLater(`PASSED ${rival.short}`, rivalColor(rival), 0.75, place === null ? 'Wait until they see the Fleet Board' : `Fleet Board: place ${place}`, 1.5);
  }

  /** Pass It On: whoever is flying has gone past the one to beat. */
  takeLead(name: string, was: string, color: string, x: number, y: number): void {
    this.callouts.add(`${name} LEADS`, color, 0.85, `Past ${was}. Every one more makes it harder for the next`, 1.8);
    this.particles.confetti(x, y - 20, [color, '#ffffff'], 40);
  }

  dareBeaten(): void {
    this.callouts.add('DARE BEATEN', DARE_COLOR, 0.95, 'Every point from here makes the answer harder', 2.2);
  }

  /** Solo hull colour from the Hangar; null = the ship's own. Call before `reset`. */
  setPaint(color: string | null): void {
    this.fx.paint = color;
  }

  setPostFx(on: boolean): void {
    if (on && !this.fxWanted) this.postfx?.reenable();
    this.fxWanted = on;
    this.applyFxMode();
  }

  get postFxActive(): boolean { return this.fxOn; }

  /** The canvases that make up the picture, bottom one first. */
  get layers(): HTMLCanvasElement[] {
    return this.fxOn && this.postfx ? [this.postfx.canvas, this.canvas] : [this.canvas];
  }

  private applyFxMode(): void {
    const on = this.fxWanted && !!this.postfx && this.postfx.active;
    this.fxOn = on;
    this.ctx = on ? this.worldCtx : this.hudCtx;
    const g = on ? FX_GLOW : 1;
    this.sprites.setGlowScale(g);
    this.fx.setGlowScale(g);
    this.fx.postFx = on;
    this.bg.galaxy.punchScale = on ? FX_PUNCH : 1;
    this.onFxQuality(on ? this.postfx!.quality : 0, on ? this.postfx!.renderScale : 1);
    this.sizeWorldCanvas();
    document.body.classList.toggle('fx-on', on);
  }

  private onFxQuality(_q: FxQuality, renderScale: number): void {
    this.applyEffectBudget();
    const ws = this.fxOn ? renderScale : 1;
    if (ws !== this.worldScale) {
      this.worldScale = ws;
      this.resize();
    }
    this.applyGridTier();
  }

  private applyEffectBudget(): void {
    const px = this.postfx;
    this.costTier = this.fxOn && px ? px.costTier : this.fxWanted && px?.autoOff ? 0 : 4;
    this.fx.setCostTier(Math.min(this.costTier, this.phone ? 1 : 4));
    this.fx.readability = this.phone;
    this.particles.density = (this.settings.flashes ? 1 : 0.6) * (this.phone ? 0.45 : 1);
    this.texts.compact = this.callouts.compact = this.phone;
  }

  private wave(x: number, y: number, radius: number, strength: number, duration: number, glow: number, thickness: number, major = false): void {
    if (!this.fxOn) return;
    this.postfx?.shockwave(x, y, { radius, strength: strength / this.camZoom, duration, glow, thickness, major });
  }

  /** Good news that keeps coming: a call-out while it is new, then just a word over the ship. */
  private cheer(x: number, y: number, text: string, color: string, size: number, sub: string, life: number): void {
    if (this.callouts.news(text)) this.callouts.add(text, color, size, sub, life);
    else this.texts.add(x, y - 34, text, color, 15, 0.8, true);
  }

  private partyCue(ev: PartyEvent, world: World): void {
    const g = world.party!, P = this.particles, { names } = this.table;
    this.party.consume(ev, world);
    const color = PLAYER_COLORS[Math.max(0, ev.pid) % 4]!, by = PLAYER_COLORS[Math.max(0, ev.by) % 4]!;
    const say = (text: string, tint: string, size = 15): void => void this.texts.add(ev.x, ev.y - 38, text, tint, size, 0.9, true);
    switch (ev.e) {
      case 'count':
        if (ev.n === 0) this.wave(0, 0, 520, 20, 0.6, 0.15, 40);
        break;
      case 'nudge':
        P.burst(ev.x, ev.y, '#b9c8ff', 5, 120, 0.25, 1.8);
        break;
      case 'hit':
        P.burst(ev.x, ev.y, by, 16, 320, 0.45, 3);
        this.wave(ev.x, ev.y, 130, 14, 0.35, 0.15, 20);
        this.shake.add(0.16);
        break;
      case 'clash':
        P.burst(ev.x, ev.y, '#ffffff', 26, 420, 0.5, 3);
        P.ring(ev.x, ev.y, 30, '#ffffff', 24);
        this.wave(ev.x, ev.y, 220, 22, 0.45, 0.2, 26);
        this.shake.add(0.3);
        say('CLASH', '#ffffff', 17);
        break;
      case 'out':
        P.burst(ev.x, ev.y, color, 50, 420, 0.9, 3.5);
        this.wave(ev.x, ev.y, 260, 26, 0.6, 0.2, 34);
        this.shake.add(0.4);
        if (ev.n > 1) this.callouts.add(names[ev.pid] === 'YOU' ? 'YOU ARE OUT' : `${names[ev.pid]} OUT`, color, 0.6, ev.pid < this.table.people ? 'Now throw cushions: dash' : ev.by >= 0 ? `Thanks to ${names[ev.by]}` : '', 1.6);
        break;
      case 'pass':
        P.burst(ev.x, ev.y, '#ff9a5a', 18, 260, 0.5, 3);
        P.ring(ev.x, ev.y, 34, '#ff9a5a', 20);
        say(`${names[ev.pid]}!`, '#ff9a5a', 17);
        break;
      case 'boom':
        P.burst(ev.x, ev.y, '#ffe08a', 90, 620, 1, 4.5);
        P.burst(ev.x, ev.y, '#ff5a3a', 50, 380, 0.9, 4);
        this.blasts.push({ x: ev.x, y: ev.y, r: POTATO.blast, life: 0.5, max: 0.5, color: '#ffb35a' });
        this.wave(ev.x, ev.y, 560, 48, 0.9, 0.25, 60, true);
        this.shake.add(0.7);
        this.addFlash('#ffb35a', 0.4);
        break;
      case 'crown':
        P.burst(ev.x, ev.y, '#ffd76a', 14, 220, 0.6, 2.5);
        break;
      case 'loose':
        P.burst(ev.x, ev.y, '#ffd76a', 26, 340, 0.7, 3);
        break;
      case 'grab':
        P.burst(ev.x, ev.y, ev.n > 1 ? '#ffd76a' : '#b4ff6a', ev.n > 1 ? 18 : 4, 160, 0.35, 2);
        if (ev.n > 1) say(`+${ev.n}`, '#ffd76a', 18);
        break;
      case 'spill':
        say(`−${ev.n}`, '#ff9fb5', 19);
        break;
      case 'arm':
        this.wave(0, 0, 340, 16, 0.6, 0.15, 30);
        if (ev.n > 1) this.callouts.add('ANOTHER ONE', HAZARD, 0.6, ev.n % 2 ? '' : 'This one turns the other way', 1.4);
        break;
      case 'slip':
        P.ring(ev.x, ev.y, 24, '#7ff9ff', 16);
        say('CLEAN', '#7ff9ff', 13);
        break;
      case 'burn':
      case 'splat':
        P.burst(ev.x, ev.y, '#ff4d6d', 24, 340, 0.6, 3);
        this.wave(ev.x, ev.y, 180, 20, 0.45, 0.2, 24);
        this.shake.add(0.35);
        if (ev.n > 0) say(ev.n > 1 ? `${ev.n} LEFT` : 'LAST ONE', '#ff9fb5', 16);
        break;
      case 'launch':
        P.burst(ev.x, ev.y, color, 14, 260, 0.4, 2.5);
        this.shake.add(0.1);
        break;
      case 'return':
        P.burst(ev.x, ev.y, '#ffffff', 24, 380, 0.5, 3);
        P.ring(ev.x, ev.y, 34, color, 24);
        this.wave(ev.x, ev.y, 200, 20, 0.4, 0.2, 24);
        this.shake.add(0.25);
        say('RETURN!', '#ffffff', 17);
        break;
      case 'toss':
        P.burst(ev.x, ev.y, color, 5, 90, 0.3, 2);
        break;
      case 'thump':
      case 'bat':
        // Feathers.
        P.burst(ev.x, ev.y, '#ffffff', ev.e === 'thump' ? 14 : 8, 130, 0.9, 2.4);
        P.burst(ev.x, ev.y, by, 6, 180, 0.5, 2.2);
        if (ev.e === 'thump') this.shake.add(0.08);
        break;
      case 'last':
        if (g.id === 'crown') this.callouts.add('ALMOST THERE', '#ffd76a', 0.7, `${names[ev.pid]} needs ${Math.ceil(ev.n)} more seconds`, 1.6);
        else this.callouts.add('RUSH!', '#b4ff6a', 0.8, 'Twice the shards', 1.4);
        break;
      case 'win':
        P.confetti(ev.x, ev.y - 20, [color, '#ffffff', PAL.gold], 90);
        this.wave(ev.x, ev.y, 520, 30, 0.9, 0.25, 50, true);
        this.postfx?.kickBloom(0.6);
        this.callouts.clear();
        this.callouts.add(ev.n > 1 ? 'SHARED' : `${names[ev.pid]} ${names[ev.pid] === 'YOU' ? 'WIN' : 'WINS'}`, ev.n > 1 ? '#ffffff' : color, 1.15, ev.n > 1 ? g.winners.map((pid) => names[pid]).join(' and ') : g.def.name, 2.6);
        break;
      case 'tick':
        break;
    }
  }

  private hurtAberration(): void {
    if (this.hurtCaT > 0) return;
    this.postfx?.kickAberration(0.25);
    this.hurtCaT = 0.4;
  }

  reset(world: World): void {
    this.gridZoom = world.party ? Math.max(ZOOM_MAX, this.partyCam().zoom) : world.coop ? ZOOM_MAX : 1;
    this.resizeGrid();
    this.grid.reset();
    for (let i = 0; i < world.players.length && i < MAX_PLAYERS; i++) {
      this.gridPrev[i * 2] = world.players[i]!.x;
      this.gridPrev[i * 2 + 1] = world.players[i]!.y;
    }
    this.gridHit = world.hitstop;
    this.gridSlow = world.slowmoT;
    this.postfx?.clearEffects();
    this.hurtCaT = 0;
    this.particles.clear();
    this.texts.clear();
    this.callouts.clear();
    this.arcs.clear();
    this.lattice.reset();
    this.fx.reset();
    this.fx.warmPilots(world, this.settings.trail);
    this.blasts = [];
    this.paws.clear();
    this.dark.clear();
    this.tags.clear();
    this.balls.clear();
    this.overboard.clear();
    this.tagHints = 0;
    this.fusions.clear();
    this.unveils.clear();
    this.entrance.clear();
    this.dawn.clear();
    this.flash.a = 0;
    for (const s of this.shaves) { s.n = s.until = 0; s.text = null; }
    this.shake.trauma = 0;
    const c = world.teamCenter();
    this.camX = c.x; this.camY = c.y;
    this.camZoom = world.coop ? clamp(world.zoom, 1, ZOOM_MAX) : 1;
    this.party.clear();
    if (world.party) this.standStill();
    this.pilots.reset();
    this.hud.hpFlash.fill(0);
    this.hud.comboBreak = null;
    this.sectorCard.clear();
    // A new world (run start, a ?warp fast-forward, the attract mode) shows its sector without a warp.
    this.bg.galaxy.setSector(world.sector);
  }

  private onGalaxyEvent(e: GalaxyEvent): void {
    // The punch is drawn under the sprites by the backdrop; only a little shake here (scaled by the setting).
    if (e.t === 'warp-punch') {
      this.grid.reset();
      this.grid.shock(this.camX, this.camY, 1300, 3600, 1100, 4);
      this.shake.add(0.25);
    }
    this.onGalaxy?.(e);
  }

  /** Sector title card (the app supplies the story's name and subtitle). */
  showSectorCard(index: number, title: string, subtitle: string): void {
    this.sectorCard.show(title, subtitle, SECTORS[index]?.warpTint ?? PAL.text);
  }

  /** Starts the warp a little before a forced sector change (render-side only; reads the clock). */
  private anticipateSector(world: World): void {
    if (world.gameOver) return;
    const next = anticipatedSector(world.sector, world.age, WARP_LEAD * world.pace);
    // Nobody leaves the last one before the light has had its moment.
    if (next !== null && next < SECTORS.length - 1) this.bg.galaxy.setSector(next, { warp: true });
  }

  /** The two parts have met: what they have become gets the room, and the stage. */
  private unveil(world: World, u: Unveiling): void {
    const { x, y } = world.players[u.pid]!;
    this.wave(x, y, UNVEIL.reach * 2.2, 46, 1, 0.35, 70, true);
    this.postfx?.kickBloom(0.8);
    this.postfx?.kickAberration(0.3);
    this.addFlash(u.color, 0.3);
    this.shake.add(0.5);
    this.particles.burst(x, y, u.color, 70, 620, 1, 4);
    for (const part of u.parts) this.particles.burst(x, y, part.color, 30, 420, 0.9, 3);
    this.callouts.add(u.name.toUpperCase(), u.color, 1.25, u.text, 3);
  }

  /** The crew has settled on a name for this pilot's ship, and breaks a bottle over it. */
  christen(world: World, pid: number, name: string, sub: string): void {
    const { x, y } = world.players[pid]!;
    this.particles.burst(x, y, '#ffffff', 26, 420, 0.7, 2.5);
    this.particles.burst(x, y, '#ffe9c4', 34, 260, 1, 3);
    this.callouts.add(name.toUpperCase(), world.coop ? PLAYER_COLORS[pid]! : PAL.gold, 0.95, sub, 3.2);
  }

  private captainComes(world: World, ev: Extract<GameEvent, { t: 'boss' }>): void {
    const e = [...world.enemies].reverse().find((o) => o.boss && !o.dead && ENEMIES[o.kind].name === ev.name), c = world.teamCenter();
    const { kind, x, y, r, id } = e ?? { kind: null, x: c.x, y: c.y, r: 60, id: -1 };
    this.callouts.hush();
    this.entrance.add({ id, x, y, r, color: kind ? ENEMIES[kind].color : '#ff2d55', name: ev.name.toUpperCase(), title: ev.title, score: [ev.bell ? 'HAS YOUR BELL' : '', kind ? this.duel(kind, world) : ''].filter(Boolean).join(' · '), bell: !!ev.bell });
    this.addFlash('#ff2d55', 0.2);
  }

  /** It is down, and everybody felt it. */
  private captainLands(a: Arrival): void {
    this.wave(a.x, a.y, 1000, 46, 1.1, 0.3, 80, true);
    this.grid.impulse(a.x, a.y, 260, 900, 5);
    this.grid.shock(a.x, a.y, 1000, 3200, 900, 4);
    this.blasts.push({ x: a.x, y: a.y, r: 420, life: 0.7, max: 0.7, color: a.color });
    this.particles.burst(a.x, a.y, a.color, 60, 560, 0.9, 3);
    this.postfx?.kickBloom(0.6);
    this.postfx?.kickAberration(0.35);
    this.addFlash(a.color, 0.3);
    this.shake.add(0.6);
  }

  private addFlash(color: string, a: number): void {
    if (!this.settings.flashes) a *= 0.25;
    if (a > this.flash.a) {
      this.flash.color = color;
      this.flash.a = a;
    }
  }

  /** Turns simulation events into visual feedback. */
  consume(events: readonly GameEvent[], world: World): void {
    this.applyEffectBudget();
    const P = this.particles;
    const at = (pid: number) => world.players[pid] ?? world.players[0]!;
    const coop = world.coop;
    const center = world.teamCenter(), cx = center.x, cy = center.y;
    for (const ev of events) {
      gridEvent(this.grid, ev, world);
      this.fx.onEvent(ev, world, P);
      switch (ev.t) {
        case 'sector':
          this.bg.galaxy.setSector(ev.index, { warp: true });
          break;
        case 'hit':
          P.spray(ev.x, ev.y, 0, -1, ev.crit ? '#ffd23f' : '#ffffff', ev.crit ? 4 : 1, 260, Math.PI);
          if (this.settings.damageNumbers) {
            this.texts.add(ev.x, ev.y, String(Math.round(ev.dmg)), ev.ward ? AFFIXES.warded.color : ev.crit ? '#ffd23f' : '#eaf2ff', ev.crit ? 15 : 10.5, ev.crit ? 0.75 : 0.5);
          }
          break;
        case 'kill': {
          // Shards (EntityFx) carry the death; particles add sparks only.
          const n = ev.boss ? 80 : ev.elite ? 30 : 3 + ev.r * 0.2;
          P.burst(ev.x, ev.y, ev.color, n, 220 + ev.r * 5, ev.boss ? 1.2 : 0.45, ev.boss ? 4 : 2.2);
          if (ev.elite || ev.boss) {
            this.wave(ev.x, ev.y, ev.r * 6, ev.boss ? 40 : 16, ev.boss ? 1 : 0.55, 0.2, Math.max(18, ev.r * 0.7), ev.boss);
            P.burst(ev.x, ev.y, PAL.gold, n * 0.4, 260, 0.9, 3);
            this.texts.add(ev.x, ev.y - ev.r, `+${formatNumber(ev.score)}`, PAL.gold, 18, 1.1, true);
          } else if (ev.score >= 100 && world.enemies.length < 150) {
            // Per-kill score floats only while the field is readable; elites always get theirs.
            this.texts.add(ev.x, ev.y, `+${ev.score}`, '#fff4a8', 11, 0.6);
          }
          this.shake.add(ev.boss ? 1 : ev.elite ? 0.3 : 0.03);
          break;
        }
        case 'pickup':
          if (ev.kind === 'xp') this.hud.xpFlash = Math.min(1, this.hud.xpFlash + 0.12);
          else if (ev.kind === 'heart') {
            P.burst(at(ev.pid).x, at(ev.pid).y, '#6dff8a', 16, 160);
          } else if (ev.kind === 'core') {
            this.texts.add(at(ev.pid).x, at(ev.pid).y - 20, `+${ev.value} ◈`, PAL.gold, 14, 0.9, true);
          } else if (ev.kind === 'cache') {
            P.burst(at(ev.pid).x, at(ev.pid).y, PAL.gold, 40, 300, 0.8, 3);
            this.cheer(at(ev.pid).x, at(ev.pid).y, 'CACHE', PAL.gold, 0.8, coop ? `${pilotName(ev.pid)} · Bonus upgrade` : 'Bonus upgrade', 1.1);
          }
          break;
        case 'jackpot':
          this.callouts.add(ev.n > 2 ? 'BIG JACKPOT' : 'JACKPOT', PAL.gold, 1, `${coop ? `${pilotName(ev.pid)} · ` : ''}${ev.n} upgrades in one cache`, 1.6);
          P.confetti(cx, cy - 20, [PAL.gold, '#ffffff', PAL.xp], ev.n > 2 ? 90 : 50);
          this.wave(ev.x, ev.y, 380 * ev.n, 26, 0.7, 0.2, 50);
          break;
        case 'resonance':
          this.callouts.add(RESONANCES[ev.id].name.toUpperCase(), '#d9b8ff', 0.9, `Resonance · ${RESONANCES[ev.id].text}`, 2.4);
          P.ring(at(ev.pid).x, at(ev.pid).y, 40, '#d9b8ff', 40);
          break;
        case 'fusion':
          this.callouts.hush();
          this.unveils.fuse(ev.id, ev.pid);
          break;
        case 'evolve':
          this.callouts.hush();
          this.unveils.evolve(ev.id, ev.pid);
          break;
        case 'fusionfx':
          if (ev.id === 'carousel') P.ring(ev.x, ev.y, 60, WEAPONS.orbit.color, 30);
          else this.wave(ev.x, ev.y, 380, -14, 1, 0.1, 60);
          break;
        case 'loop': {
          const evolved = world.players[ev.pid]!.build.weapons.some((w) => w.id === 'wake' && w.evolved);
          this.fusions.loop(ev.points, evolved);
          if (ev.n > 0) this.texts.add(at(ev.pid).x, at(ev.pid).y - 46, `RING OF FIRE ×${ev.n}`, evolved ? '#ffc46a' : WEAPONS.wake.color, 16, 1.1, true);
          this.shake.add(Math.min(0.3, 0.05 + ev.n * 0.01));
          break;
        }
        case 'levelup':
          if (coop) { for (const p of world.players) if (p.alive) P.ring(p.x, p.y, 30, PAL.xp, 36); }
          else P.ring(at(0).x, at(0).y, 30, PAL.xp, 36);
          this.hud.xpFlash = 1;
          break;
        case 'dash':
          P.spray(ev.x, ev.y, -ev.dx, -ev.dy, '#c9b8ff', 14, 380, 0.45);
          break;
        case 'dashready':
          P.ring(at(ev.pid).x, at(ev.pid).y, 18, '#c9b8ff', 12);
          break;
        case 'perfect':
          this.wave(ev.x, ev.y, 170, 16, 0.45, 0.25, 22);
          this.postfx?.kickBloom(0.35);
          this.cheer(ev.x, ev.y, 'PERFECT', '#7ff9ff', 0.85, '+3 combo · dash refund', 0.8);
          P.ring(ev.x, ev.y, 26, '#7ff9ff', 28);
          // The perfect-dash ring is drawn by EntityFx (thin, no filled disc over the ship).
          this.shake.add(0.12);
          break;
        case 'shave': {
          const p = at(ev.pid);
          const s = this.shaves[ev.pid]!;
          s.n = world.time < s.until ? s.n + 1 : 1;
          s.until = world.time + SHAVE_ROW;
          P.burst(ev.x, ev.y, ULT_COLOR, 4, 120, 0.3, 1.8);
          // One count over the ship, not a pile of them.
          if (s.text) s.text.life = 0;
          s.text = this.texts.add(p.x, p.y - 22, s.n > 1 ? `CLOSE ×${s.n}` : 'CLOSE', ULT_COLOR, Math.min(18, 11 + s.n), 0.6, true);
          if (s.n === 5 || s.n % 10 === 0) this.callouts.add(s.n >= 10 ? `CLOSE SHAVE ×${s.n}` : 'CLOSE SHAVE', ULT_COLOR, 0.7, 'Near misses charge your ultimate and hold your combo', 1.4);
          break;
        }
        case 'comet': {
          const color = cometColor(ev.n);
          this.wave(ev.x, ev.y, 210, 14 + 3 * ev.n, 0.45, 0.2, 24);
          P.spray(ev.x, ev.y, -ev.dx, -ev.dy, color, 18 + 6 * ev.n, 420, 0.6);
          P.ring(ev.x, ev.y, 34, color, 22);
          this.shake.add(0.1 + 0.04 * ev.n);
          if (ev.n > 1) this.texts.add(ev.x, ev.y - 40, `VOLLEY ×${ev.n}`, color, 16 + 2 * ev.n, 0.8, true);
          break;
        }
        case 'cometkill':
          P.burst(ev.x, ev.y, COMET_COLORS[0], 4, 200, 0.35, 2.2);
          break;
        case 'cometback':
          this.wave(ev.x, ev.y, 170, 14, 0.4, 0.15, 20);
          P.burst(ev.x, ev.y, '#ffffff', 14, 300, 0.4, 2.6);
          this.shake.add(0.1);
          break;
        case 'cometburst':
          this.wave(ev.x, ev.y, ev.r * 1.9, 14, 0.5, 0.15, 26);
          P.burst(ev.x, ev.y, COMET_COLORS[0], 30, 340, 0.7, 3.2);
          this.blasts.push({ x: ev.x, y: ev.y, r: ev.r, life: 0.4, max: 0.4, color: COMET_COLORS[0] });
          this.shake.add(0.12);
          break;
        case 'gaslit':
          P.ring(ev.x, ev.y, 60, WEATHER.gas.color, 20);
          this.shake.add(0.08);
          break;
        case 'gasend':
          this.wave(ev.x, ev.y, ev.r * 2.2, 34, 0.7, 0.3, 50);
          this.blasts.push({ x: ev.x, y: ev.y, r: ev.r, life: 0.45, max: 0.45, color: '#ff9d6b' }, { x: ev.x, y: ev.y, r: ev.r * 0.6, life: 0.3, max: 0.3, color: '#ffe2c2' });
          P.burst(ev.x, ev.y, '#ff9d6b', 44, 620, 0.7, 3.4);
          P.burst(ev.x, ev.y, WEATHER.gas.color, 30, 380, 0.9, 3);
          this.shake.add(0.38);
          this.postfx?.kickBloom(0.35);
          if (ev.kills >= FLASHOVER) this.callouts.add(`FLASHOVER · ${ev.kills}`, '#ffb38a', 0.85, coop ? `${ev.kills} in one cloud · ${pilotName(ev.pid)}` : `${ev.kills} in one cloud`, 1.5);
          break;
        case 'swallow':
          P.burst(ev.x, ev.y, WEATHER.sinkhole.color, 3, 160, 0.35, 2);
          break;
        case 'holeend':
          this.wave(ev.x, ev.y, ev.r * 2.4, 26, 0.7, 0.2, 40);
          this.blasts.push({ x: ev.x, y: ev.y, r: ev.r, life: 0.4, max: 0.4, color: WEATHER.sinkhole.color });
          P.burst(ev.x, ev.y, WEATHER.sinkhole.color, 34, 480, 0.7, 3);
          this.shake.add(0.2);
          break;
        case 'sling':
          this.texts.add(ev.x, ev.y - 40, 'SLINGSHOT', WEATHER.sinkhole.color, 18, 0.8, true);
          P.ring(ev.x, ev.y, 30, WEATHER.sinkhole.color, 18);
          break;
        case 'thunder':
          this.arcs.add([ev.x + 90, ev.y - 640, ev.x + 20, ev.y - 300, ev.x, ev.y], true);
          this.wave(ev.x, ev.y, ev.r * 2.4, 26, 0.5, 0.25, 36);
          this.blasts.push({ x: ev.x, y: ev.y, r: ev.r, life: 0.35, max: 0.35, color: WEATHER.thunder.color });
          P.burst(ev.x, ev.y, WEATHER.thunder.color, 26, 460, 0.5, 2.6);
          this.addFlash(WEATHER.thunder.color, 0.1);
          this.shake.add(0.24);
          break;
        case 'charged':
          this.texts.add(ev.x, ev.y - 44, 'CHARGED', WEATHER.thunder.color, 20, 0.9, true);
          P.ring(ev.x, ev.y, 40, WEATHER.thunder.color, 26);
          break;
        case 'clang': {
          // A tap is a tap; a proper swing lands like one.
          this.balls.hit(ev.pid, ev.v);
          const k = clamp(ev.v / BALL.max, 0, 1);
          P.burst(ev.x, ev.y, '#eef4ff', 3 + Math.round(9 * k), 160 + 420 * k, 0.35, 2);
          if (ev.v > BALL.swat * 1.7) this.shake.add(0.05 + 0.1 * k);
          break;
        }
        case 'grown':
          P.ring(at(ev.pid).ball!.x, at(ev.pid).ball!.y, 40, SHIPS.tug.color, 26);
          this.callouts.add(GERALD[ev.step - 1]!, SHIPS.tug.color, 0.8, ev.step === 1 ? 'He grows on every alien he flattens' : '', 1.5);
          break;
        case 'thrown':
          if (ev.n >= BALL.full) {
            this.texts.add(ev.x, ev.y - ballRadius(at(ev.pid)) - 16, `FLATTENED ×${ev.n}`, SHIPS.tug.color, Math.min(24, 13 + ev.n * 0.5), 1, true);
            P.ring(at(ev.pid).x, at(ev.pid).y, 26, SHIPS.tug.color, 24);
          }
          break;
        case 'parade':
          this.callouts.add(PARADED[ev.shape], PARADE_COLOR, 0.8, coop ? `Whole parade: ${ev.n} · ${pilotName(ev.pid)}` : `Whole parade: all ${ev.n} of them`, 1.4);
          P.ring(ev.x, ev.y, 34, PARADE_COLOR, 26);
          P.burst(ev.x, ev.y, PARADE_COLOR, 22, 420, 0.6, 3);
          break;
        case 'cometend':
          if (ev.kills >= STRIKE) this.callouts.add(`${ev.kills >= STRIKE * 2.5 ? 'PERFECT GAME' : 'STRIKE'} · ${ev.kills}`, COMET_COLORS[1], 0.85, coop ? `${ev.kills} with one comet · ${pilotName(ev.pid)}` : `${ev.kills} with one comet`, 1.5);
          break;
        case 'ultready':
          P.ring(at(ev.pid).x, at(ev.pid).y, 24, ULT_COLOR, 24);
          if (coop && this.tagHints < 3 && world.players.some((q) => q.pid !== ev.pid && world.isUp(q) && ultReady(q))) {
            this.tagHints++;
            this.callouts.add('TWO ULTIMATES READY', ULT_COLOR, 0.8, 'Fire them together for a tag team', 2.4);
            break;
          }
          this.callouts.add('ULTIMATE READY', ULT_COLOR, 0.7, `${coop ? `${pilotName(ev.pid)} · ` : ''}${this.arena.ultKeys[ev.pid] ?? 'Q'} · ${ULTS[at(ev.pid).ult].name}`, 1.5);
          break;
        case 'ult':
          this.wave(ev.x, ev.y, 620, 34, 0.9, 0.3, 60, true);
          this.postfx?.kickBloom(0.7);
          this.postfx?.kickAberration(0.35);
          this.addFlash('#fff2c9', 0.28);
          this.shake.add(0.45);
          P.ring(ev.x, ev.y, 34, ULT_COLOR, 60);
          this.callouts.add(ULTS[ev.id].name.toUpperCase(), ULT_COLOR, 1.15, coop ? `${pilotName(ev.pid)}` : '', 1.5);
          break;
        case 'tagteam':
          this.callouts.add(['TAG TEAM', 'TRIPLE TEAM', 'ALL HANDS'][ev.pids.length - 2]!, ULT_COLOR, 1.3, `${ev.pids.map((i) => shoutName(i)).join(' + ')} · swing the rope through them`, 2);
          this.shake.add(0.4);
          for (const i of ev.pids) P.ring(at(i).x, at(i).y, 40, PLAYER_COLORS[i]!, 50);
          break;
        case 'tagend':
          if (ev.r <= 0) break;
          this.wave(ev.x, ev.y, ev.r * 2.4, 50, 1, 0.3, 80, true);
          this.shake.add(0.7);
          this.blasts.push({ x: ev.x, y: ev.y, r: ev.r, life: 0.5, max: 0.5, color: ULT_COLOR });
          P.burst(ev.x, ev.y, ULT_COLOR, 70, 560, 0.8, 3);
          if (ev.kills >= 5) this.callouts.add(`${ev.kills} ROPED IN`, ULT_COLOR, 0.9, '', 1.5);
          break;
        case 'ultend':
          if (ev.id === 'hug') {
            this.wave(ev.x, ev.y, 760, 48, 1, 0.3, 80, true);
            this.shake.add(0.6);
            this.blasts.push({ x: ev.x, y: ev.y, r: 330, life: 0.5, max: 0.5, color: '#6fd2ff' });
            P.burst(ev.x, ev.y, '#6fd2ff', 60, 520, 0.8, 3);
          } else if (ev.id === 'reddot') {
            const r = PAW_BLAST * at(ev.pid).stats.area;
            this.paws.slam(ev.x, ev.y, r);
            this.wave(ev.x, ev.y, r * 2.2, 46, 0.9, 0.2, 70, true);
            this.shake.add(0.7);
            P.burst(ev.x, ev.y, '#ffe9c4', 60, 520, 0.8, 3);
          } else if (ev.id === 'swing') {
            const r = BALL.blast * at(ev.pid).stats.area;
            this.wave(ev.x, ev.y, r * 2.4, 50, 1, 0.25, 70, true);
            this.shake.add(0.75);
            this.blasts.push({ x: ev.x, y: ev.y, r, life: 0.5, max: 0.5, color: SHIPS.tug.color });
            P.burst(ev.x, ev.y, SHIPS.tug.color, 60, 560, 0.8, 3);
          } else P.ring(ev.x, ev.y, 30, ULT_COLOR, 18);
          break;
        case 'downed':
          this.wave(ev.x, ev.y, 420, 27, 0.9, 0.2, 50);
          this.hurtAberration();
          P.burst(ev.x, ev.y, DOWNED_ACCENT, 40, 260, 0.8, 3);
          this.shake.add(0.4);
          this.callouts.add(`${PLAYER_MARKS[ev.pid % 4]} ${shoutName(ev.pid)} DOWN`, PLAYER_COLORS[ev.pid % 4]!, 0.9, `Fly over ${pilotName(ev.pid)} to revive`, 2);
          break;
        case 'revived':
          P.ring(ev.x, ev.y, 34, PLAYER_COLORS[ev.pid % 4]!, 30);
          this.callouts.add(`${PLAYER_MARKS[ev.pid % 4]} ${shoutName(ev.pid)} BACK IN THE FIGHT`, PLAYER_COLORS[ev.pid % 4]!, 0.8, `Revived by ${pilotName(ev.by)}`, 1.6);
          break;
        case 'laststand':
          this.callouts.add('LAST CAPTAIN STANDING', '#ff6b8a', 0.9, `${PLAYER_MARKS[ev.pid % 4]} ${pilotName(ev.pid)} · revive your squad`, 2.2);
          break;
        case 'hurt':
          this.hurtAberration();
          this.shake.add(0.45);
          this.addFlash('#ff2d55', coop ? 0.2 : 0.35);
          this.hud.hpFlash[ev.pid] = 1;
          P.burst(ev.x, ev.y, '#ff4d6d', 14, 240, 0.4);
          break;
        case 'shieldbreak':
          this.cheer(ev.x, ev.y, 'SHIELD', '#7ff9ff', 0.7, (coop ? `${pilotName(ev.pid)} · ` : '') + 'Blocked a hit', 0.8);
          P.ring(ev.x, ev.y, 24, '#7ff9ff', 30);
          this.shake.add(0.25);
          break;
        case 'heal':
          if (ev.amount >= 3) this.texts.add(at(ev.pid).x, at(ev.pid).y - 18, `+${Math.round(ev.amount)}`, '#6dff8a', 13, 0.8, true);
          break;
        case 'combo':
          this.callouts.add(`×${ev.mult}`, PAL.combo[ev.tier] ?? '#fff', 1.15, `${COMBO_TIERS[ev.tier]} COMBO`, 1);
          break;
        case 'combobreak':
          if (ev.combo >= 10) this.hud.comboBreak = { value: ev.combo, t: 1 };
          break;
        case 'milestone':
          this.cheer(cx, cy, ev.name, PAL.gold, 0.9, `${ev.combo} COMBO`, 1.3);
          P.ring(cx, cy, 40, PAL.gold, 40);
          this.shake.add(0.2);
          break;
        case 'boss':
          this.captainComes(world, ev);
          break;
        case 'bossdead':
          this.wave(ev.x, ev.y, 1100, 50, 1.6, 0.3, 90, true);
          this.wave(ev.x, ev.y, 520, 26, 0.9, 0.2, 50, true);
          this.postfx?.kickAberration(0.5);
          this.postfx?.kickBloom(0.8);
          this.callouts.add('BOSS DESTROYED', PAL.gold, 1, ev.name.toUpperCase(), 2);
          this.addFlash('#ffffff', 0.6);
          this.blasts.push({ x: ev.x, y: ev.y, r: 520, life: 0.9, max: 0.9, color: '#ffffff' });
          break;
        case 'bell':
          // Three rings, one inside the other.
          for (const [r, life] of [[1100, 0.8], [760, 1], [430, 1.2]] as const) {
            this.wave(ev.x, ev.y, r, 34, 0.8, 0.25, 60, true);
            this.blasts.push({ x: ev.x, y: ev.y, r, life, max: life, color: PAL.gold });
          }
          P.burst(ev.x, ev.y, PAL.gold, 90, 560, 1.2, 4);
          this.postfx?.kickBloom(0.8);
          this.shake.add(0.4);
          this.addFlash(PAL.gold, 0.35);
          this.callouts.add('THE BELL IS HOME', PAL.gold, 1.1, `${ev.name.toUpperCase()} GAVE IT BACK`, 2.4);
          break;
        case 'death':
          this.wave(ev.x, ev.y, 700, 45, 1.2, 0.25, 70, true);
          this.postfx?.kickAberration(0.5);
          P.burst(ev.x, ev.y, '#7ff9ff', 90, 420, 1.4, 4);
          P.burst(ev.x, ev.y, '#ffffff', 50, 260, 1.2, 3);
          this.shake.add(0.8);
          this.addFlash('#ff2d55', 0.4);
          break;
        case 'party':
          this.partyCue(ev, world);
          break;
        case 'overboard':
          this.wave(ev.x, ev.y, 620, 40, 1.1, 0.25, 70, true);
          this.postfx?.kickAberration(0.5);
          P.burst(ev.x + ev.dx * 20, ev.y + ev.dy * 20, '#ffe08a', 50, 420, 0.9, 3);
          this.shake.add(0.7);
          this.addFlash('#ff2d55', 0.35);
          // Nothing else matters now, and the words stay off the side it went.
          this.callouts.clear();
          this.overboard.above = ev.dy < -0.2;
          this.callouts.add('ENGINE OVERBOARD', ENGINE_COLOR, 1.05, 'Catch it before it goes cold', 2.4);
          break;
        case 'bump':
          this.shake.add(0.25);
          P.burst(ev.x, ev.y, '#b9c8ff', 10, 220, 0.35);
          break;
        case 'caught':
          this.wave(ev.x, ev.y, 900, 46, 1.2, 0.25, 80, true);
          this.postfx?.kickBloom(0.8);
          P.burst(ev.x, ev.y, '#ffe08a', 80, 520, 1, 4);
          this.shake.add(0.5);
          this.addFlash('#ffe08a', 0.4);
          this.callouts.clear();
          this.callouts.add('GOOD CATCH', '#ffe08a', 1.1, `${ev.left.toFixed(1)} s to spare. Guns are hot`, 2);
          break;
        case 'revive':
          if (SHIPS[at(ev.pid).ship].lives) {
            const left = livesLeft(at(ev.pid));
            this.callouts.add(left > 1 ? `${left} LIVES LEFT` : 'LAST LIFE', '#ffe9c4', 1, (coop ? `${pilotName(ev.pid)} · ` : '') + (left > 1 ? 'Landed on its feet' : 'Make it a good one'), 1.5);
          } else this.callouts.add('SECOND WIND', '#ffffff', 1, (coop ? `${pilotName(ev.pid)} · ` : '') + 'Revived', 1.5);
          this.addFlash('#ffffff', 0.5);
          break;
        case 'ring':
          this.wave(ev.x, ev.y, ev.r * 1.05, 12, 0.6, 0.1, Math.max(20, ev.r * 0.1));
          P.ring(ev.x, ev.y, ev.r * 0.3, ev.color, 10);
          break;
        case 'arc':
          this.arcs.add(ev.points, ev.evolved);
          break;
        case 'swat':
          P.burst(ev.x, ev.y, WEAPONS.orbit.color, 5, 150, 0.25, 2);
          break;
        case 'explode':
          if (ev.r >= 60) this.wave(ev.x, ev.y, ev.r * 1.8, 9, 0.4, 0.08, Math.max(18, ev.r * 0.2));
          // Layered explosion (flash + rings + sparks + embers) is drawn by EntityFx.
          P.burst(ev.x, ev.y, ev.color, 6 + ev.r * 0.08, 160 + ev.r * 2, 0.45, 2.5);
          this.shake.add(0.05);
          break;
        case 'elite':
          if (ev.affixes?.length) {
            const defs = ev.affixes.map((id) => AFFIXES[id]);
            this.callouts.add(`${defs.map((d) => d.name).join(' ').toUpperCase()} ELITE`, defs[0]!.color, 0.6, defs[0]!.hint, 1.5);
          } else this.callouts.add('ELITE', PAL.gold, 0.6, 'Drops a cache', 0.9);
          break;
        case 'wardbreak':
          this.texts.add(ev.x, ev.y - ev.r * 2, ev.dash ? 'SHATTERED' : 'SHIELD DOWN', AFFIXES.warded.color, 15, 0.9, true);
          P.ring(ev.x, ev.y, ev.r * 1.9, AFFIXES.warded.color, 22);
          this.wave(ev.x, ev.y, ev.r * 5, 12, 0.4, 0.1, 20);
          this.shake.add(ev.dash ? 0.25 : 0.1);
          break;
        case 'needle':
          this.lattice.needle(ev.x, ev.y, ev.x2, ev.y2);
          this.shake.add(0.04);
          break;
        case 'domebreak':
          this.texts.add(ev.x, ev.y - 30, 'DOME DOWN', ENEMIES.parasol.color, 14, 0.8, true);
          P.ring(ev.x, ev.y, ev.r, ENEMIES.parasol.color, 26);
          this.wave(ev.x, ev.y, ev.r * 1.6, 10, 0.4, 0.1, 22);
          break;
        case 'inhale':
          this.wave(ev.x, ev.y, 620, -22, 0.9, 0.2, 60);
          break;
        case 'beat':
          this.wave(ev.x, ev.y, ev.accent ? 520 : 300, ev.accent ? 16 : 7, 0.5, 0.1, 26);
          if (ev.accent) this.shake.add(0.12);
          break;
        case 'verse':
          this.callouts.add(ev.title, ENEMIES.facetius.color, 0.7, 'Same letter, same gap', 2);
          break;
        case 'heckle':
          this.texts.add(ev.x, ev.y - 34, ev.sulk ? 'BOO!' : 'HECKLE!', '#7ff9ff', 19, 1, true);
          P.ring(ev.x, ev.y, 46, '#7ff9ff', 22);
          this.wave(ev.x, ev.y, 260, 14, 0.4, 0.12, 24);
          if (ev.sulk) this.callouts.add('HE IS SULKING', '#7ff9ff', 1, 'Hit him while his back is turned', 2);
          break;
        case 'applause':
          this.callouts.add('APPLAUSE', ENEMIES.facetius.color, 0.7, 'His fans are here', 1.3);
          break;
        case 'rout':
          this.texts.add(ev.x, ev.y - 40, 'ESCORT BROKEN', AFFIXES.commander.color, 17, 1.1, true);
          this.wave(ev.x, ev.y, ev.r * 1.3, 18, 0.6, 0.15, 30);
          P.ring(ev.x, ev.y, 60, AFFIXES.commander.color, 30);
          break;
        case 'blast':
          this.wave(ev.x, ev.y, ev.r * 1.9, 14, 0.45, 0.1, 26);
          P.burst(ev.x, ev.y, AFFIXES.volatile.color, 18, 160 + ev.r * 2, 0.55, 3);
          this.shake.add(ev.kind === 'meteor' ? 0.1 : 0.3);
          break;
        case 'signal': {
          const def = SIGNALS[ev.id];
          this.callouts.add(def.name.toUpperCase(), def.color, 0.75, def.text, 1.9);
          break;
        }
        case 'routes':
          this.callouts.add('TWO WAYS ON', PAL.text, 0.75, 'Fly through a gate, or fly on', 2.4);
          break;
        case 'route': {
          const def = ROUTES[ev.id];
          this.callouts.add(def.name.toUpperCase(), def.color, 0.9, `${def.pay}. ${def.price}.`, 2.4);
          P.confetti(ev.x, ev.y, [def.color, '#ffffff'], 40);
          this.wave(ev.x, ev.y, 700, 30, 0.8, 0.25, 60);
          break;
        }
        case 'lunches':
          this.callouts.add('PACKED LUNCH', PAL.text, 0.75, world.coop ? 'One each, for the whole run: fly into it' : 'Fly into one. It lasts the whole run', LUNCH.ready + 0.1);
          break;
        case 'lunch': {
          const def = LUNCHES[ev.id];
          // In a squad the others are still reading the labels.
          if (world.coop) this.texts.add(ev.x, ev.y - 38, def.name.toUpperCase(), def.color, 17, 1.4, true);
          else this.callouts.add(def.name.toUpperCase(), def.color, 0.9, `${def.pay}.${def.price ? ` ${def.price}.` : ''}`, 2.4);
          P.confetti(ev.x, ev.y, [def.color, '#ffffff'], 30);
          this.wave(ev.x, ev.y, 260, 12, 0.5, 0.15, 30);
          break;
        }
        case 'lunchover':
          for (const b of ev.left) P.burst(b.x, b.y, LUNCHES[b.id].color, 10, 120, 0.5, 2.5);
          break;
        case 'mate': {
          const def = MATES[ev.id];
          this.callouts.add(`${def.name.toUpperCase()} JOINS YOU`, def.color, 0.9, def.text, 2.6);
          P.confetti(ev.x, ev.y, [def.color, '#ffffff', PAL.xp], 50);
          P.burst(ev.x, ev.y, PAL.xp, 26, 300, 0.7, 3);
          this.wave(ev.x, ev.y, 480, 20, 0.7, 0.2, 46);
          break;
        }
        case 'mateact': {
          const { color } = MATES[ev.id];
          if (ev.r > 0) {
            P.ring(ev.x, ev.y, ev.r * 0.6, color, 30);
            this.wave(ev.x, ev.y, ev.r * 1.6, 12, 0.4, 0.08, 30);
          } else P.ring(ev.x, ev.y, 16, color, 10);
          if (ev.id === 'deejay') this.texts.add(ev.x, ev.y - 26, 'ONE MORE BAR!', color, 17, 1, true);
          break;
        }
        case 'signalstep':
          P.ring(ev.x, ev.y, 50, SIGNALS[ev.id].color, 26);
          if (ev.id === 'pod') {
            P.burst(ev.x, ev.y, PAL.xp, 16, 260, 0.5, 3);
            this.shake.add(0.12);
          }
          if (ev.id === 'slipstream') this.texts.add(ev.x, ev.y - 30, world.trial ? String(ev.n) : `${ev.n} / ${GATES.count}`, '#e6d8ff', 18, 0.8, true);
          break;
        case 'signalend': {
          const def = SIGNALS[ev.id];
          // The wingmate introduces itself.
          if (ev.id === 'pod' && ev.ok) break;
          if (ev.ok) {
            this.callouts.add('SIGNAL ANSWERED', def.color, 0.8, def.reward, 1.5);
            P.confetti(cx, cy - 20, [def.color, '#ffffff', PAL.gold], 40);
            this.wave(cx, cy, 420, 16, 0.6, 0.15, 40);
          } else this.callouts.add('SIGNAL LOST', PAL.textDim, 0.5, ev.id === 'courier' ? 'It got away' : 'Another will come', 1.1);
          break;
        }
        case 'medal': {
          const color = MEDAL_TINTS[ev.medal] ?? PAL.gold;
          this.callouts.add(`${(MEDAL_NAMES[ev.medal] ?? '').toUpperCase()}!`, color, 0.85, ev.medal < 3 ? 'Keep going' : 'Now show off', 1.3);
          P.confetti(cx, cy - 20, [color, '#ffffff'], 36);
          this.wave(cx, cy, 420, 16, 0.6, 0.15, 40);
          break;
        }
        case 'trialend':
          if (ev.done) this.callouts.add('FINISHED', PAL.gold, 1, '', 1.6);
          else if (ev.time) this.callouts.add('TIME', PAL.text, 1, '', 1.6);
          break;
        case 'surge':
          this.callouts.add('SURGE', '#ff6b8a', 0.75, 'They are closing in', 1);
          break;
        case 'bomb':
          this.wave(ev.x, ev.y, 1300, 60, 1.1, 0.3, 80, true);
          this.postfx?.kickBloom(0.8);
          this.addFlash('#ffffff', 0.7);
          this.shake.add(0.6);
          this.blasts.push({ x: ev.x, y: ev.y, r: 900, life: 0.5, max: 0.5, color: '#ffffff' });
          this.cheer(ev.x, ev.y, 'BOMB', '#ffffff', 0.8, '', 0.8);
          break;
        case 'magnet':
          this.cheer(cx, cy, 'MAGNET', PAL.xp, 0.7, '', 0.8);
          P.ring(cx, cy, 40, PAL.xp, 30);
          break;
        case 'newbest':
          this.callouts.add('NEW BEST!', PAL.gold, 1.1, 'Keep going', 1.6);
          P.confetti(cx, cy - 40, PAL.combo, 70);
          break;
        case 'victory':
          if (world.director.row) {
            this.callouts.clear();
            this.callouts.add('THE ROW IS EMPTY', PAL.gold, 1.1, rowClock(world.time), 3);
          }
          else {
            this.callouts.solo('THE LIGHT HOLDS', PAL.gold, 1.35, `${formatTime(Math.floor(world.time))} survived`, 3.4);
            this.wave(cx, cy, DAWN.for * DAWN.sweep, 60, 1.6, 0.35, 120, true);
            this.grid.impulse(cx, cy, 320, 1000, 6);
            this.grid.shock(cx, cy, 1300, 2400, 1200, 5);
            this.postfx?.kickBloom(1);
            this.addFlash('#fff0c8', 0.45);
            this.shake.add(0.5);
          }
          P.confetti(cx, cy - 40, PAL.combo, 120);
          break;
        case 'shoot':
        case 'enemyshoot':
          break;
      }
    }
  }

  private drawSprite(shape: SpriteShape, color: string, radius: number, variant: 'normal' | 'flash' | 'elite', x: number, y: number, angle: number, k: number, ox: number, oy: number, mul = 1): void {
    const s = this.sprites.get(shape, color, radius, variant);
    const kk = k * mul;
    const c = Math.cos(angle) * kk;
    const sn = Math.sin(angle) * kk;
    this.ctx.setTransform(c, sn, -sn, c, ox + x * k, oy + y * k);
    this.ctx.drawImage(s.canvas, -s.size / 2, -s.size / 2, s.size, s.size);
  }

  draw(world: World, dt: number, opts: { attract: boolean; realDt: number; modal?: boolean }): void {
    const ctx = this.ctx;
    const rdt = opts.realDt;
    this.hurtCaT = Math.max(0, this.hurtCaT - rdt);
    // Reduced flashing also calms the backdrop (static, softer warp punch).
    this.bg.galaxy.animate = this.bg.galaxy.flashes = this.settings.flashes;
    if (!opts.attract && !opts.modal) this.anticipateSector(world);
    // Real time, so the warp and the resize debounce run through hitstop and slow-mo.
    this.bg.galaxy.update(opts.modal ? 0 : rdt);
    this.time += rdt;
    // The run stands still while a captain comes in; what its landing throws up does not.
    const fxDt = this.entrance.holding && !opts.modal ? Math.max(dt, rdt) : dt;
    this.particles.update(fxDt);
    this.texts.update(dt);
    this.callouts.update(rdt);
    this.sectorCard.update(opts.modal || this.entrance.holding ? 0 : rdt);
    this.arcs.update(dt);
    this.lattice.update(dt);
    this.shake.update(rdt, this.settings.shake);
    this.flash.a = Math.max(0, this.flash.a - rdt * 2.2);
    this.hud.xpFlash = Math.max(0, this.hud.xpFlash - rdt * 3);
    for (let i = 0; i < MAX_PLAYERS; i++) this.hud.hpFlash[i] = Math.max(0, this.hud.hpFlash[i]! - rdt * 4);
    if (this.hud.comboBreak) this.hud.comboBreak.t -= rdt * 0.8;
    for (const b of this.blasts) b.life -= fxDt;
    this.paws.update(world, dt);
    this.balls.update(world, dt);
    this.fusions.update(dt);
    if (!opts.modal) this.unveils.update(rdt, (u) => this.unveil(world, u));
    if (!opts.modal && this.dawn.update(rdt, opts.attract ? null : untilDawn(world))) this.callouts.addLater(`${DAWN.soon} SECONDS`, PAL.gold, 0.9, 'The light is almost here', 1.8);
    this.blasts = this.blasts.filter((b) => b.life > 0);

    const p = world.players[0]!;
    this.camZoom = world.coop ? clamp(world.zoom, 1, ZOOM_MAX) : this.entrance.zoom;
    const pad = !opts.attract && world.coop ? coopHudBand(this.ui) * this.camZoom / (this.scale * this.dpr) : 0;
    if (world.party) {
      this.standStill();
      this.party.update(world, dt);
    } else {
      // The follow camera keeps its own place while the picture leans over to a captain.
      const look = this.entrance;
      this.camX -= look.x; this.camY -= look.y;
      followCamera(this, world, rdt, this.cssW / 2 / this.scale * this.camZoom, this.cssH / 2 / this.scale * this.camZoom, pad);
      if (!opts.modal) look.update(rdt, world.hitstop > 0, this.camX, this.camY, (a) => this.captainLands(a));
      this.camX += look.x; this.camY += look.y;
      this.hud.bossFill = look.hull;
    }

    const fxMode = this.fxOn && this.postfx !== null;
    const w = fxMode ? this.worldCanvas.width : this.w;
    const h = fxMode ? this.worldCanvas.height : this.h;
    const { k, ox, oy } = this.view(w, h, fxMode ? this.worldScale : 1);
    const halfW = w / 2 / k + 80;
    const halfH = h / 2 / k + 80;
    const minX = this.camX - halfW;
    const maxX = this.camX + halfW;
    const minY = this.camY - halfH;
    const maxY = this.camY + halfH;
    const visible = (x: number, y: number, r: number) => x + r > minX && x - r < maxX && y + r > minY && y - r < maxY;
    const fx = this.fx;
    fx.flashes = this.settings.flashes;
    fx.begin({ k, ox, oy, minX, minY, maxX, maxY }, dt, rdt);

    const warpFx = this.bg.galaxy.warpFx;
    const G = this.grid;
    G.motion = clamp(this.settings.gridMotion, 0, 1);
    G.maxLevel = this.settings.flashes ? 5 : 3;
    G.flareAllowed = this.settings.flashes;
    G.beatPulse = this.settings.flashes ? 0.5 : 0;
    G.brightness = (1 - this.intensity * 0.25) * warpFx.gridAlpha;
    const gridStart = performance.now();
    gridFrame(G, world, this.gridPrev, dt);
    const flowing = dt > 0 || world.hitstop !== this.gridHit || world.slowmoT !== this.gridSlow;
    this.gridHit = world.hitstop;
    this.gridSlow = world.slowmoT;
    G.update(dt, this.camX, this.camY, flowing ? Math.max(dt, Math.min(rdt, 0.05)) : 0);
    const gridUpdateMs = performance.now() - gridStart;

    this.bg.draw(ctx, (w / 2 - ox) / k, (h / 2 - oy) / k, k, w, h, this.time, this.beat, this.intensity);
    if (this.settings.winter) drawSnow(ctx, (w / 2 - ox) / k, (h / 2 - oy) / k, k, w, h, this.time, w / this.cssW);

    const gridDrawStart = performance.now();
    G.draw(ctx, (w / 2 - ox) / k, (h / 2 - oy) / k, k, w, h,
      GRID_TINTS[Math.max(0, this.bg.galaxy.sector) % GRID_TINTS.length]!, this.beat);
    this.gridMs = gridUpdateMs + performance.now() - gridDrawStart;
    if (!opts.attract) this.dawn.drawCount(ctx, w, h, this.settings.flashes);

    const world2 = () => ctx.setTransform(k, 0, 0, k, ox, oy);
    world2();

    if (world.party) {
      this.party.drawGround(ctx, world, this.time, this.settings.flashes);
      world2();
    }

    // ── Rings (under everything) ──
    // Many at once share their brightness: a wall of rings hides what is inside it.
    const crowd = Math.min(1, Math.sqrt(3 / Math.max(1, world.rings.length)));
    for (const r of world.rings) {
      if (r.t < 0) continue;
      const kk = Math.min(1, r.t / r.duration);
      const fade = r.t > r.duration ? 1 - (r.t - r.duration) / 0.25 : 1;
      ctx.globalAlpha = (1 - kk * 0.7) * fade * crowd;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3 + (1 - kk) * 12 * crowd;
      ctx.beginPath();
      ctx.arc(r.x, r.y, Math.max(1, r.radius), 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 0.08 * (1 - kk) * fade * crowd;
      ctx.fillStyle = r.color;
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // ── Mines ──
    for (const m of world.mines) {
      if (!visible(m.x, m.y, m.radius)) continue;
      const pulse = 1 + Math.sin(this.time * 10) * 0.15;
      if (m.giant) continue;
      if (m.triggered && m.pull) {
        world2();
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = '#b4ff6a';
        ctx.lineWidth = 2;
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.radius * (1.3 - ((this.time * 1.5 + i / 3) % 1)), 0, TAU);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      this.drawSprite('mine', '#b4ff6a', 7, m.armT > 0 ? 'normal' : m.triggered ? 'flash' : 'normal', m.x, m.y, 0, k, ox, oy, pulse);
    }
    world2();

    // ── Pickups ──
    for (const pk of world.pickups) {
      if (!visible(pk.x, pk.y, 20)) continue;
      const bob = Math.sin(this.time * 4 + pk.x * 0.05) * 1.5;
      switch (pk.kind) {
        case 'xp': {
          const tier = gemTier(pk.value);
          this.drawSprite('gem', tier.color, tier.size, 'normal', pk.x, pk.y + bob, 0, k, ox, oy);
          break;
        }
        case 'core':
          this.drawSprite('core', PAL.gold, 8, 'normal', pk.x, pk.y + bob, this.time * 2, k, ox, oy);
          break;
        case 'heart':
          this.drawSprite('heart', '#6dff8a', 9, 'normal', pk.x, pk.y + bob, 0, k, ox, oy);
          break;
        case 'magnet':
          this.drawSprite('magnet', PAL.xp, 10, 'normal', pk.x, pk.y + bob, 0, k, ox, oy);
          break;
        case 'bomb':
          this.drawSprite('bomb', '#ffffff', 10, 'normal', pk.x, pk.y + bob, this.time, k, ox, oy);
          break;
        case 'cache':
          this.drawSprite('cache', PAL.gold, 14, 'elite', pk.x, pk.y + bob, Math.sin(this.time * 3) * 0.2, k, ox, oy);
          if (this.settings.winter) paintBow(ctx, 14);
          break;
      }
    }
    world2();

    const view = { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
    // Lights Out: warnings and ground that hurts wait until the dark is drawn.
    const dark = world.cfg.rules.includes('dark');
    this.arsenal.drawGround(ctx, world, this.time, view);
    if (!dark) this.field.drawGround(ctx, world, this.time, view, this.settings.flashes);
    this.weather.drawGround(ctx, world, this.time, view);
    this.paws.drawGround(ctx, world);
    this.fusions.drawGround(ctx, world, this.time, view, this.settings.flashes);
    if (!dark) this.lattice.drawGround(ctx, world, this.time, view);
    this.mates.drawGround(ctx, world, this.time, view, this.settings.flashes);
    world2();

    // ── Telegraphs (ground layer) ──
    if (!dark) fx.drawTelegraphs(ctx, world);

    // ── Cooled shard debris: dim outlines, normal blending, BELOW the enemies ──
    fx.drawDebris(ctx);

    // ── Enemies (crystal armada + capital ships) ──
    fx.winter = this.settings.winter;
    fx.landing = (id) => this.entrance.down(id);
    fx.underCaptains = (c) => { c.setTransform(k, 0, 0, k, ox, oy); this.entrance.drawUnder(c, view, this.settings.flashes); };
    fx.drawEnemies(ctx, world);
    world2();
    // Elite HP rings.
    for (const e of world.enemies) {
      if (!e.elite || e.dead || e.hp >= e.maxHp || !visible(e.x, e.y, e.r * 2)) continue;
      ctx.strokeStyle = PAL.gold;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r * 1.6, -Math.PI / 2, -Math.PI / 2 + TAU * (e.hp / e.maxHp));
      ctx.stroke();
    }

    if (dark) {
      this.dark.draw(ctx, world, this.time, rdt, view, this.settings.flashes ? this.blasts : []);
      world2();
      fx.drawTelegraphs(ctx, world);
      this.field.drawGround(ctx, world, this.time, view, this.settings.flashes);
      this.lattice.drawGround(ctx, world, this.time, view);
      world2();
    }

    this.overboard.drawVeil(ctx, world, rdt, view);

    this.unveils.drawShade(ctx, world);
    this.dawn.draw(ctx, world, this.settings.flashes);

    // ── Additive layer: beams, projectiles, bullets, blades, particles ──
    ctx.globalCompositeOperation = 'lighter';
    this.arsenal.drawBeams(ctx, world.beams, this.time, this.settings.flashes);
    ctx.globalAlpha = 1;

    fx.drawProjectiles(ctx, world, PAL.bolt);
    world2();
    this.arsenal.drawOver(ctx, world, this.time, view, this.settings.flashes);
    world2();
    this.fusions.drawOver(ctx, world, this.time, view);
    this.comets.draw(ctx, world, this.time, view);
    for (const bl of world.blades) {
      const saw = world.players[bl.pid]!.build.weapons.some((x) => x.id === 'orbit' && x.evolved);
      this.drawSprite(saw ? 'saw' : 'blade', '#a6ffef', bl.r, 'normal', bl.x, bl.y, this.time * (bl.near ? -14 : 14), k, ox, oy);
    }
    world2();
    this.particles.draw(ctx, minX, minY, maxX, maxY, this.phone && !world.coop ? p : undefined);
    fx.drawShards(ctx);
    fx.drawLightning(ctx, this.arcs.items);
    // Reduced flashing: the big white discs (boss death, bomb) are capped at alpha 0.15.
    const discCap = this.settings.flashes ? 1 : 0.15;
    for (const b of this.blasts) {
      const kk = 1 - b.life / b.max;
      ctx.globalAlpha = Math.min((1 - kk) * 0.8, b.r > 300 ? discCap : 1);
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 6 * (1 - kk) + 1;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * (0.3 + 0.7 * kk), 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = Math.min((1 - kk) * (fxMode ? 0.10 : 0.18), discCap);
      ctx.fillStyle = b.color;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // ── Player starships ──
    const pilotScale = Math.sqrt(this.camZoom);
    fx.pilotScale = pilotScale;
    fx.crown = this.settings.crown;
    const home = this.ghosts.draw(ctx, fx, world, pilotScale);
    if (home) this.texts.add(home.x, home.y - 30, home.result === null ? 'YOUR GHOST STOPS HERE' : `YOUR GHOST: ${home.result.toFixed(1)} s`, GHOST_COLOR, 13, 1.6, true);
    this.balls.draw(ctx, world, (q) => pilotColors(world, q.pid, '', fx.paint).accent);
    if (world.party) {
      for (const p of this.party.drawRim(ctx, world)) fx.drawVessel(ctx, p.ship, p.x, p.y, Math.atan2(p.facingY, p.facingX), { accent: PLAYER_COLORS[p.pid % 4]!, alpha: 0.85, scale: pilotScale * 0.62, thrust: 0.3 });
      world2();
    }
    if (world.party) for (const f of this.party.falls) {
      const k = f.t / 1.1;
      fx.drawVessel(ctx, world.players[f.pid]!.ship, f.x, f.y, f.t * 11, { accent: PLAYER_COLORS[f.pid % 4]!, alpha: 1 - k * k, scale: pilotScale * (1 - 0.85 * k), thrust: 0 });
    }
    fx.drawPlayers(ctx, world, dt, rdt, this.settings.trail);
    world2();
    this.unveils.drawOver(ctx, world, this.settings.flashes);
    world2();
    if (world.party) {
      this.party.drawOver(ctx, world, this.time, pilotScale, this.settings.flashes);
      world2();
    }
    this.overboard.draw(ctx, world, this.time, pilotScale);
    this.mates.drawOver(ctx, world, this.time, view, this.settings.flashes);
    this.lattice.drawOver(ctx, world, this.time, this.settings.flashes, view);
    this.field.drawOver(ctx, world, this.time, this.settings.flashes);
    this.weather.drawOver(ctx, world, this.time, this.settings.flashes);
    this.paws.drawOver(ctx, world, this.time, this.settings.flashes);
    world2();
    // Magnet hints retain their true world radius.
    if (!opts.attract && !world.party) for (const pilot of world.players) {
      if (world.coop ? !world.isUp(pilot) : !pilot.alive) continue;
      ctx.globalAlpha = 0.04;
      ctx.strokeStyle = PAL.xp; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(pilot.x, pilot.y, pilot.stats.magnet, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1;
    }

    this.tags.draw(ctx, world, this.time, dt, this.settings.flashes);

    // ── Enemy plasma LAST in the world: threats are never hidden by anything ──
    fx.drawBullets(ctx, world, this.bulletDot);

    // Native-resolution overlay: world text and HUD never enter the bloom pipeline.
    const hud = this.hudCtx;
    const HW = this.w, HH = this.h;
    if (fxMode) {
      hud.setTransform(1, 0, 0, 1, 0, 0);
      hud.globalAlpha = 1;
      hud.globalCompositeOperation = 'source-over';
      hud.clearRect(0, 0, HW, HH);
    }
    const v = this.view(HW, HH, 1);
    hud.setTransform(v.k, 0, 0, v.k, v.ox, v.oy);
    if (this.settings.marks) this.marks.draw(hud, world, this.time, view);
    this.texts.draw(hud, pilotScale, this.phone && !world.coop ? p : undefined);
    hud.setTransform(1, 0, 0, 1, 0, 0);
    hud.globalAlpha = 1;

    let lowHp = 0;
    if (!opts.attract && !world.coop) {
      const hpK = p.hp / p.stats.maxHp;
      // With the engine out the hull is long gone, and the eyes are needed elsewhere.
      if (world.isUp(p)) lowHp = lowHpPressure(hpK, this.time, this.settings.flashes) * (world.engine ? 0.3 : 1);
    }
    const galaxy = this.bg.galaxy;
    const punchA = warpFx.punch * (this.settings.flashes ? 0.35 : 0.09) * galaxy.punchScale;
    const flashA = Math.min(this.flash.a, flashBudget(punchA, this.settings.flashes, fxMode));
    const post = fxMode ? this.postfx : null;
    if (post) {
      post.settings.flashes = this.settings.flashes;
      post.settings.shake = this.settings.shake;
      post.damage = lowHp * 2;
      post.setFlash(this.flash.color, flashA > 0.01 ? flashA : 0);
      post.setView(k, ox, oy);
      if (!post.render(this.worldCanvas, rdt)) {
        // Preserve this frame before mode switching frees the offscreen canvas.
        hud.globalCompositeOperation = 'destination-over';
        hud.drawImage(this.worldCanvas, 0, 0, HW, HH);
        hud.globalCompositeOperation = 'source-over';
        this.applyFxMode();
      }
    } else {
      this.bg.drawVignette(hud, HW, HH);
      if (lowHp > 0) {
        const g = hud.createRadialGradient(HW / 2, HH / 2, Math.min(HW, HH) * 0.3, HW / 2, HH / 2, Math.hypot(HW, HH) * 0.6);
        g.addColorStop(0, 'rgba(255,45,85,0)');
        g.addColorStop(1, hexAlpha('#ff2d55', Math.min(0.5, lowHp)));
        hud.fillStyle = g;
        hud.fillRect(0, 0, HW, HH);
      }
      if (flashA > 0.01) {
        hud.globalAlpha = flashA;
        hud.fillStyle = this.flash.color;
        hud.fillRect(0, 0, HW, HH);
        hud.globalAlpha = 1;
      }
    }

    if (!opts.attract) {
      if (this.phone && !(world.party && this.seats)) {
        // Protect status text from bright enemies without hiding the playfield.
        const height = Math.min(HH * 0.23, 118 * this.dpr);
        const shade = hud.createLinearGradient(0, 0, 0, height);
        shade.addColorStop(0, 'rgba(5,4,15,0.85)'); shade.addColorStop(1, 'rgba(5,4,15,0)');
        hud.fillStyle = shade; hud.fillRect(0, 0, HW, height);
      }
      this.hud.showFps = this.settings.showFps;
      this.hud.fxLabel = this.fxOn && this.postfx ? `FX q${this.postfx.quality}${this.worldScale < 1 ? ' ×' + this.worldScale : ''}` : this.fxWanted && this.postfx?.autoOff ? '2D (auto)' : '2D';
      if (world.party && this.seats) {
        const t = this.seats;
        drawTableHud(hud, world, v, t, this.ui, pilotScale, this.table, this.sticks, this.hud.stickRadius ?? 56 * this.ui);
        forBoth(hud, HW, HH, () => this.callouts.draw(hud, HW, HH, this.ui, HH / 2 + t.ring * 0.4));
        return;
      }
      if (world.party) {
        drawPartyHud(hud, world, v, HW, HH, this.ui, this.hud.pauseInset, pilotScale, this.table);
        touchControls(hud, world, this.ui, this.hud);
        this.callouts.draw(hud, HW, HH, this.ui, v.oy - PARTY.ring * 0.5 * v.k);
        return;
      }
      if (world.coop) this.pilots.draw(hud, world, v, HW, HH, this.ui, pilotScale, this.time, this.settings.flashes);
      this.hud.view = v; this.hud.flashes = this.settings.flashes;
      this.hud.minTextPx = this.phone || (this.cssW >= 1000 && this.cssH >= 800) ? 9 * this.dpr : 0;
      drawHud(hud, world, HW, HH, this.ui, this.hud);
      drawArenaHud(hud, world, HW, HH, this.ui, this.hud, this.arena);
      this.callouts.draw(hud, HW, HH, this.ui, world.engine && this.overboard.above ? HH * 0.64 : this.sectorCard.calloutTop(HW, HH, this.ui));
      if (!this.entrance.holding) this.sectorCard.draw(hud, HW, HH, this.ui);
      this.entrance.drawCard(hud, HW, HH, this.ui, Math.max(this.callouts.floor, (HH > HW ? 190 : 100) * this.ui), v);
    }
  }
}
