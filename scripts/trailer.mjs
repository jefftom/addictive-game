// A trailer made out of the game: real storms flown by the bot, filmed frame by frame, with the game's own music
// and sounds, cut on the beat. Uploading it is an owner step. Needs ffmpeg on the PATH (or FFMPEG=path).
// DRAFT=1 FPS=20 makes a quick one; ONLY=ball,coop films those scenes again and keeps the other clips.
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { ROOT, serve, launch } from './capture-lib.mjs';

const OUT = resolve(ROOT, 'store-assets/trailer'), FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
const FPS = Number(process.env.FPS ?? 60), DRAFT = !!process.env.DRAFT;
/** The storms and the framing depend on the size of the page, so a draft has the same shots as the film, only coarser. */
const VIEW = { width: 960, height: 540 }, SHARP = DRAFT ? 1 : 2;
const only = process.env.ONLY?.split(','), CAMERAS = Number(process.env.CAMERAS ?? 2);

/** Beats per minute of the songs in src/audio/score.ts. */
const BPM = { menu: 96, whorl: 118, garnet: 122, abyss: 124, throne: 128, gate: 132, poem: 134 };
const VETERAN = {
  version: 2, tutorialDone: true, rank: 9, ship: 'spark', story: { introSeen: true }, settings: { master: 0, winter: 'off' },
  stats: { runs: 25, victories: 2, bestScore: 9e9, bestTime: 590 }, workshop: { hull: 5, might: 4, reach: 3, haste: 2, growth: 3, recovery: 3 },
};
const calm = (a) => { a.world.addXp = () => {}; };

/**
 * The film. `at`: the camera rolls once this holds (`w` is the world); `from`: nothing needs drawing before this second.
 * `song`, `tier` and `hot` are what the band plays, `beats` for how long. `prep` and `roll` run in the page.
 */
const SCENES = [
  { name: 'open', card: true, song: 'whorl', beats: 4, tier: 1, hot: 0.2 },
  { name: 'swarm', q: 'autoplay&seed=1005&warp=300', say: 'One ship. Ten minutes.', at: 'w.time >= 355.9', from: 354, song: 'garnet', beats: 8, tier: 3, hot: 0.8, prep: calm },
  {
    name: 'parade', q: 'autoplay&seed=1002', say: 'They practised that entrance.', at: 'w.time >= 8.9', song: 'garnet', beats: 8, tier: 2, hot: 0.4,
    prep: (a) => { const w = a.world; w.parades.shapes = ['heart', 'smile', 'arrow', 'line']; w.parades.rng.next = () => 0.5; w.addXp = () => {}; },
  },
  {
    name: 'evolve', q: 'autoplay&seed=1006&warp=255', say: 'Weapons evolve.', at: 'w.time >= 257', song: 'garnet', beats: 8, tier: 4, hot: 1, pick: 0.62,
    prep: (a, W) => { const w = a.world, b = w.players[0].build; b.weapons = [W('nova'), W('arc', { evolved: true, refits: ['bigfinish', 'crescendo'] }), W('pulse', { evolved: true, refits: ['bankshot'] })]; b.passives = { amp: 5, overclock: 5, power: 5 }; w.addXp = () => {}; },
    roll: (a) => { a.world.pendingLevelUps = 1; },
  },
  { name: 'captain', q: 'autoplay&seed=1016&warp=176', say: 'Captains hold grudges.', at: 'w.time >= 191.1', from: 189, song: 'gate', beats: 8, tier: 3, hot: 0.8, prep: calm },
  { name: 'ball', q: 'autoplay&seed=1008&warp=180', save: { ship: 'tug', achievements: { kills10k: 1 } }, say: 'This is Gerald.', at: 'w.time >= 274.4', from: 272.5, song: 'gate', beats: 8, tier: 4, hot: 1, prep: calm },
  {
    name: 'fusion', q: 'autoplay&seed=1020&warp=430', say: 'And then they fuse.', at: 'w.time >= 434', song: 'throne', beats: 8, tier: 4, hot: 1,
    prep: (a, W) => { const w = a.world, b = w.players[0].build; b.weapons = [W('nova', { evolved: true, refits: ['undertow', 'coldfront'] }), W('arc', { evolved: true, refits: ['bigfinish', 'crescendo'] }), W('orbit', { evolved: true }), W('pulse', { evolved: true })]; b.fusions = [{ id: 'thunderhead', timer: 0 }]; w.addXp = () => {}; w.refreshStats(0); },
  },
  { name: 'coop', q: 'autoplay&coop=4&seed=1011&warp=230', direct: true, say: 'Bring friends.', low: 17, at: 'w.time >= 277.4', from: 275.5, song: 'throne', beats: 8, tier: 4, hot: 1, prep: calm },
  { name: 'party', q: 'autoplay&party=beams&seed=3', direct: true, say: 'Or settle it.', at: 'w.time >= 9', song: 'abyss', beats: 8, tier: 2, hot: 0.4 },
  {
    name: 'bridge', say: 'Spoil the crew.', low: 2, song: 'menu', beats: 6, tier: 1, hot: 0.2, taps: { 0.5: 'disco', 1.5: 'mug', 2.5: 'cannon' },
    save: { rank: 24, things: ['plant', 'mug', 'rug', 'eyes', 'box', 'lava', 'jukebox', 'hammock', 'popcorn', 'disco', 'gong', 'telescope', 'cannon', 'bath', 'statue', 'chair', 'organ', 'moon'], guide: { seen: { 'captain:warden': 6, 'captain:hydra': 2, 'captain:voidheart': 16, 'captain:loom': 7, 'captain:magpie': 1, 'captain:facetius': 1 } } },
  },
  { name: 'poem', q: 'autoplay&seed=1016&warp=655', say: 'He wrote a poem.', at: "w.boss?.kind === 'facetius' && w.boss.poem?.t > 0.6", song: 'poem', beats: 12, tier: 4, hot: 1, prep: calm },
  { name: 'light', q: 'autoplay&seed=1016&warp=592', say: 'Hold out for the light.', at: 'w.time >= 596.9', song: 'throne', beats: 12, tier: 4, hot: 1, prep: calm },
  { name: 'end', card: true, say: 'One more run.', low: 30, song: 'menu', beats: 6, tier: 0, hot: 0.1 },
];
// Whole frames, counted from the start of the film, so that rounding never adds up.
let total = 0;
for (const s of SCENES) {
  s.start = total;
  total += (s.beats * 60) / BPM[s.song];
  s.frames = Math.round(total * FPS) - Math.round(s.start * FPS);
}

const css = (s) => `#toasts,#tutorial,#comms,#pause-btn,.evolution-planner,.offer-tools{display:none!important}
  #say{position:fixed;left:0;right:0;bottom:${s.low ?? 7.5}%;z-index:99;text-align:center;font:800 ${VIEW.height * 0.062}px/1.1 var(--font-display);color:#fff;letter-spacing:.01em;text-shadow:0 0 18px rgba(0,0,0,.95),0 0 44px rgba(0,0,0,.9),0 3px 0 rgba(0,0,0,.6)}
  ${s.taps ? `.sub-head,.tabs,.log-tabs,.topbar{display:none!important} #screen-log .sub{zoom:0.65;padding-top:0!important}` : ''}
  ${s.card ? '#ui>*{visibility:hidden!important} #name{position:fixed;inset:0;display:grid;place-items:center;z-index:98;font:800 13.5vw/1 var(--font-display);letter-spacing:.02em;color:#eaf6ff;text-shadow:0 0 30px #39c8ff,0 0 90px #2b6cff,0 0 200px #7a3cff;background:radial-gradient(circle,rgba(3,2,14,.35),rgba(3,2,14,.86))}' : ''}`;

/** A storm waits from its very first tick until the camera is ready, so that every take of it is the same. */
const HOLD = () => {
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((t) => {
    const w = window.shardstorm?.world;
    if (w && !window.__rolling && !Object.hasOwn(w, 'update')) w.update = () => {};
    cb(t);
  });
};

/** Takes the clock away from the page: from here on time passes a frame at a time, for the game and for its CSS. */
const CLAP = ({ prep, roll, at, from, say, card }) => {
  const a = window.shardstorm, draw = a.renderer.draw, run = (f) => f && (0, eval)(`(${f})`)(a, (id, more = {}) => ({ id, level: 5, evolved: false, refits: [], timer: 1, phase: 0, ...more }));
  let t = performance.now(), frame = 0, rolling = false;
  // One last frame of the page's own may still be on its way.
  window.__rolling = true;
  window.requestAnimationFrame = () => 0;
  a.last = t;
  if (a.world) {
    delete a.world.update;
    // No surprise presents in the middle of a shot.
    const drop = a.world.dropPickup.bind(a.world);
    a.world.dropPickup = (kind, ...rest) => (kind === 'cache' ? undefined : drop(kind, ...rest));
    for (const k of a.world.pickups) if (k.kind === 'cache') k.dead = true;
  }
  run(prep);
  const words = document.createElement('div'), name = document.createElement('div');
  words.id = 'say';
  words.textContent = say ?? '';
  words.style.opacity = 0;
  document.body.append(words);
  name.id = 'name';
  name.innerHTML = '<span>SHARDSTORM</span>';
  if (card) document.body.append(name);
  const cues = [], consume = a.audio.consume.bind(a.audio);
  a.audio.consume = (events) => {
    if (rolling) for (const e of events) cues.push([frame, JSON.parse(JSON.stringify(e))]);
    return consume(events);
  };
  const step = (ms) => {
    a.frame((t += ms));
    for (const an of document.getAnimations()) {
      const next = Number(an.currentTime ?? 0) + ms;
      an.pause();
      if (next >= (an.effect?.getComputedTiming().endTime ?? Infinity)) an.finish();
      else an.currentTime = next;
    }
  };
  const there = new Function('w', `return ${at ?? 'true'}`);
  Object.assign(window, {
    __seek: () => {
      for (let i = 0; i < 30; i++) {
        if (!a.world || (a.state === 'playing' && there(a.world))) return true;
        a.renderer.draw = from && a.world.time < from ? () => {} : draw;
        step(1000 / 60);
      }
      return false;
    },
    __roll: () => run(roll),
    __shoot: (ms, i, n) => {
      rolling = true;
      frame = i;
      const s = (i * ms) / 1000, left = ((n - i) * ms) / 1000, clamp = (x) => Math.max(0, Math.min(1, x));
      words.style.opacity = Math.min(clamp((s - 0.35) / 0.2), clamp((left - 0.1) / 0.2));
      words.style.transform = `translateY(${(1 - clamp((s - 0.35) / 0.25)) * 18}px)`;
      name.style.opacity = clamp(s / 0.35);
      name.firstChild.style.transform = `scale(${1 + 0.05 * (1 - Math.exp(-s)) + 0.35 * Math.exp(-s * 9)})`;
      step(ms);
    },
    __cues: cues,
  });
};

async function film(browser, base, s) {
  const began = Date.now(), page = await browser.newPage({ viewport: VIEW, deviceScaleFactor: SHARP });
  page.on('pageerror', (e) => { throw e; });
  await page.addInitScript((save) => localStorage.setItem('shardstorm.save', JSON.stringify(save)), { ...VETERAN, ...s.save });
  await page.addInitScript(HOLD);
  await page.goto(`${base}/?fxq=3&${s.q ?? 'seed=1000'}`);
  await page.waitForFunction(() => window.shardstorm);
  await page.evaluate(() => document.fonts.ready);
  if (s.taps) {
    await page.click('#screen-title [data-act="log"]');
    await page.click('[data-tab="bridge"]');
  } else if (!s.card) {
    if (!s.direct) await page.click('#screen-title [data-act="play"]');
    await page.waitForFunction(() => window.shardstorm.world, null, { timeout: 180_000 });
  }
  await page.waitForFunction(() => { const g = window.shardstorm.renderer.bg.galaxy; return g.sector >= 0 && g.isReady(g.sector) && g.fadeIn >= 1; }, null, { timeout: 90_000 });
  await page.addStyleTag({ content: css(s) });
  await page.evaluate(CLAP, { prep: s.prep?.toString(), roll: s.roll?.toString(), at: s.at, from: s.from, say: s.say, card: !!s.card });
  for (let i = 0; !(await page.evaluate(() => window.__seek())); i++) if (i > 300) throw new Error(`${s.name}: that moment never came (${await page.evaluate(() => `${window.shardstorm.state} at ${window.shardstorm.world?.time.toFixed(1)}`)})`);
  await page.evaluate(() => window.__roll());
  const reel = spawn(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '13', '-pix_fmt', 'yuv420p', resolve(OUT, `${s.name}.mp4`)], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = once(reel, 'close');
  for (let i = 0; i < s.frames; i++) {
    for (const [sec, id] of Object.entries(s.taps ?? {})) if (i === Math.round(sec * FPS)) await page.evaluate((x) => document.querySelector(`[data-thing="${x}"]`).click(), id);
    await page.evaluate(([ms, i, n]) => window.__shoot(ms, i, n), [1000 / FPS, i, s.frames]);
    if (!reel.stdin.write(await page.screenshot({ type: 'jpeg', quality: 94 }))) await once(reel.stdin, 'drain');
  }
  reel.stdin.end();
  if ((await done)[0] !== 0) throw new Error(`${s.name}: ffmpeg failed`);
  await writeFile(resolve(OUT, `${s.name}.json`), JSON.stringify(await page.evaluate(() => window.__cues)));
  await page.close();
  console.log(s.name, `${s.frames} frames`, `${Math.round((Date.now() - began) / 1000)}s`);
}

/** The game's own sound engine plays the whole film into a file: the band follows the cut, the storms bring their noise. */
async function record(browser, base, scenes) {
  const page = await browser.newPage();
  await page.goto(`${base}/?fx=0`);
  await page.waitForFunction(() => window.shardstorm);
  const pcm = await page.evaluate(async ({ scenes, total, fps }) => {
    const RATE = 48_000, LEAD = 0.06, FRAME = 1 / 60;
    const ctx = new OfflineAudioContext(1, Math.ceil(RATE * (total + LEAD)), RATE), real = window.AudioContext, Engine = window.shardstorm.audio.constructor;
    window.AudioContext = function () { return ctx; };
    const e = new Engine();
    e.setVolumes(0.8, 0.75, 0.62);
    e.unlock();
    window.AudioContext = real;
    e.music.start('game');
    e.music.scene = e.music.wanted = { song: scenes[0].song, tier: scenes[0].tier, hurt: false };
    let broke = null;
    for (let i = 1; i < total / FRAME; i++) {
      void ctx.suspend(i * FRAME).then(() => {
        const now = i * FRAME - LEAD, on = (t) => t < total && scenes.findLast((s) => t >= s.start);
        // The band turns the page a moment early, so that the new song starts on the cut.
        const next = on(now + 0.2);
        if (next) e.music.follow({ song: next.song, tier: next.tier, hurt: false }, next.hot);
        const s = on(now);
        if (s) {
          const t = now - s.start, was = t - FRAME, passed = (at) => was < at && t >= at;
          if (s.pick) {
            e.music.muffle(t < s.pick);
            if (passed(s.pick)) e.pick('legendary');
          }
          if (s.card && passed(0)) {
            e.tone(70, 1.4, { type: 'sine', vol: 0.5, to: 32 });
            e.noiseBurst(1.1, { freq: 1400, to: 80, vol: 0.32 });
          }
          for (const [at, id] of Object.entries(s.taps ?? {})) if (passed(Number(at))) e.thing(id);
          if (s.name === 'light') e.countDown(3.1 > t ? 3.1 - t : null);
          const events = s.cues.filter(([f]) => f / fps >= was && f / fps < t).map(([, ev]) => ev);
          if (events.length > 0) e.consume(events);
        }
        e.music.fill(i * FRAME + 0.12);
      }).catch((err) => (broke = err)).finally(() => ctx.resume());
    }
    const heard = (await ctx.startRendering()).getChannelData(0).slice(LEAD * RATE);
    if (broke) throw broke;
    const bytes = new Uint8Array(Int16Array.from(heard, (v) => Math.max(-1, Math.min(1, v)) * 32767).buffer);
    let text = '';
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return btoa(text);
  }, { scenes, total, fps: FPS });
  await page.close();
  await writeFile(resolve(OUT, 'sound.pcm'), Buffer.from(pcm, 'base64'));
}

await mkdir(OUT, { recursive: true });
const server = await serve(), browsers = await Promise.all(Array.from({ length: CAMERAS }, launch));
const todo = SCENES.filter((s) => !only || only.includes(s.name) || !existsSync(resolve(OUT, `${s.name}.json`)));
await Promise.all(browsers.map(async (b) => { for (let s; (s = todo.shift()); ) await film(b, server.base, s); }));
const scenes = await Promise.all(SCENES.map(async ({ name, card, song, tier, hot, start, pick, taps }) => ({ name, card, song, tier, hot, start, pick, taps, cues: JSON.parse(await readFile(resolve(OUT, `${name}.json`), 'utf8')) })));
await record(browsers[0], server.base, scenes);
await Promise.all(browsers.map((b) => b.close()));
await server.close();

const file = resolve(ROOT, 'store-assets/trailer.mp4'), n = SCENES.length;
execFileSync(FFMPEG, [
  '-y', '-loglevel', 'error', ...SCENES.flatMap((s) => ['-i', resolve(OUT, `${s.name}.mp4`)]), '-f', 's16le', '-ar', '48000', '-ac', '1', '-i', resolve(OUT, 'sound.pcm'), '-filter_complex',
  `${SCENES.map((_, i) => `[${i}:v]`).join('')}concat=n=${n},scale=in_color_matrix=bt601:out_color_matrix=bt709,fade=t=in:d=0.25,fade=t=out:st=${total - 0.7}:d=0.7[v];[${n}:a]loudnorm=I=-14:TP=-1.2:LRA=9,afade=t=out:st=${total - 1.1}:d=1.1,aformat=channel_layouts=stereo,aresample=48000[a]`,
  '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-maxrate', '20M', '-bufsize', '40M', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', file,
], { stdio: 'inherit' });
console.log(file, `${total.toFixed(1)}s`, `${VIEW.width * SHARP}x${VIEW.height * SHARP} at ${FPS}`);
