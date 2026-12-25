# SHARDSTORM

A neon arena-survival roguelite built around "one more run".

You captain one small starship of the **Allied Beacon Fleet** against **the Shardstorm**, a crystal armada led by an overlord who writes poetry. Your guns fire on their own. You steer, **dash straight through the swarm**, and chain kills into a combo multiplier. Pick one of three upgrades every level, evolve your weapons, take down three capital ships, and hold the line for 10:00. Every run, win or lose, earns cores, rank and mission progress, so you always come back a little stronger. Your bridge crew talks you through it on comms, and the Ship's Log fills in the story as you go.

- **Runs:** 2–10 minutes; restart in under a second
- **Platforms:** any modern browser on desktop or mobile, with keyboard, mouse, touch or gamepad
- **Web size:** about 460 KiB gzipped (1,265,516 bytes uncompressed / 471,297 gzip bytes for the standalone HTML), including bundled fonts; all art and audio are generated in code

## Play

```bash
npm install
npm run dev        # http://localhost:5173
```

Or build a single self-contained file you can open straight from disk:

```bash
npm run build:single   # → dist-single/shardstorm.html
```

### More ways to play

The title screen opens these up over the first five runs:

- **Coffee Break:** the whole storm, captains and all, in about four minutes
- **Captains' Row:** all seven captains back to back, against the clock and your own best splits
- **Co-op:** 2–4 captains on one screen, keyboards and gamepads in any mix
- **Party Games:** six half-minute games on one ring for 1–4 captains; the crew takes the empty seats. Two people can play face to face on one phone or tablet, and **Pass It On** takes a single device round a table of two to eight
- **Daily Run**, **Trials** with medals and a ghost of your best attempt, **Storm Levels** 0–10 and eighteen **House Rules** to mix
- **Packed lunch:** three lunchboxes from the crew float beside your ship at launch. Fly into one and it shapes the whole run
- **A name for every build:** the first weapon you evolve names your ship. *The Self-Cleaning Toaster* is one of 121 to collect
- **Postcards:** take a picture of your best moment, signed by the crew or by the captain you just beat, and hang it on the fridge
- **Who's flying?** Up to four captains share a device, each with their own progress, and everybody's best score is there for the others to beat
- **A captain in a file:** save a copy of everything you have earned, or take it to another device. No account, nothing uploaded
- **Dares:** send a friend your exact run as a message, and see whether they can beat it
- **For every kind of eye:** *Danger marks* tell alien shots, beams and blasts by shape instead of colour, and flashes, shake and vibration can all be turned down
- **On your phone's home screen:** the web build can be installed (Settings → Install), fills the screen and starts without a connection. Back pauses instead of closing the game

### Controls

| Action | Keyboard / mouse | Gamepad | Touch |
| --- | --- | --- | --- |
| Move | WASD / arrows, or hold left mouse | Left stick / d-pad | Drag anywhere |
| Dash | Space / Shift / right-click | A / RB | DASH button, a second finger, or lift your thumb and flick |
| Pause | Esc / P | Start | ❚❚ button |
| Pick upgrade | 1 / 2 / 3, or arrows + Enter | D-pad + A | Tap |
| Reroll | R | X | Tap |

**Tip:** dashing through an enemy or bullet is a **perfect dash**. It triggers slow motion, refunds half your dash cooldown and adds +3 combo.

### Phone play

Drag on the left to steer; tap the larger **DASH** control with your other thumb,
or fly with one: lift it and flick to dash that way. Settings put the buttons on the left,
and let you add your own keys on a keyboard.
The floating stick has a small dead zone and smooth speed control. Rotating or
leaving the browser releases touch input. Portrait scores sit below the timer.

Phones automatically use clearer ship/bullet outlines, calmer hit flashes and
fewer decorative particles and damage numbers. Enhanced graphics retains its
bloom/shader pipeline with a smaller world buffer; the HUD stays sharp. The
plain 2D fallback also uses the phone effects budget. Reduced flashing and shake
settings still apply. See [phone verification](docs/verification/05-phone-polish.md)
for measured limits and the remaining physical-device playtest.

To test on a phone on the same trusted Wi-Fi: run `npm run build`, then
`npm run preview -- --host 0.0.0.0`, and open the displayed Network URL on the phone.

### Build goals and the optional transmission

Open **Evolution paths** during an upgrade or solo pause to see requirements
and pin one goal for the run. Results show your final build, a next-run goal and
the lethal-hit category when known. Play Again keeps the run mode; Change Ship
opens the solo hangar.

Finish a normal solo run with a defeat or victory to earn one signal fragment.
Choose **Transmission** from results or the title to try a short word puzzle.
It is optional: use touch tiles or letter keys, use Hint/Reveal, or play again.
Progress is saved and the reward is a story message. Daily, co-op and retreat
do not earn the fragment. [The playtest kit](docs/PLAYTEST.md) compares this
prototype with the preserved action-only checkpoint; player preference and
physical-phone acceptance are still unverified.

## What keeps you playing

The full reasoning is in [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md). In short, there are nested loops, so a goal is always seconds, minutes or runs away:

| Loop | Time scale | Hook |
| --- | --- | --- |
| Kill → shard → XP | seconds | Chimes rise in pitch as you collect, plus hit-stop and particles |
| Combo multiplier | 10–60 s | ×2 … ×10 score; milestones at 50/100/200; a hit halves it |
| Level-up cards | 15–40 s | Variable rewards: rare relics and gold evolution cards |
| Bosses at 3:00 / 6:00 / 9:00 | minutes | A "WARNING" banner, then a clear goal to beat |
| Missions, rank, workshop | runs | Every run pays out; "312 short of your best" framing |
| Daily Run + streak | days | Same seed for everyone each day; streak bonus cores |
| Ship's Log + crew comms | runs | Story chapters unlock across the meta arc; the crew reacts to your play |

There are also guardrails: no real money, ads, loot boxes or energy timers; streaks only add bonuses; an optional break reminder; and a reduced-flashing setting.

## Development

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server with hot reload |
| `npm run typecheck` | `tsc --noEmit` (strict) |
| `npm test` | Unit tests (Vitest): RNG, grid, combat rules, determinism, upgrades, saves, missions, daily streaks |
| `npm run e2e` | Playwright smoke and story tests on desktop and mobile viewports (set `E2E_PORT` if 4173 is taken) |
| `npm run sim` | Headless balance report: a bot plays dozens of runs ([details](#balance-simulation)) |
| `npm run qa:shots` | Composed visual matrix and `qa-shots/index.html` contact sheet |
| `npm run qa:phone` | Phone scene captures and submission timings in `output/playwright/phone`; optional `PHONE_BASELINE` points to an older `dist` directory |
| `npm run perf:bench` | Three alternating runs per scenario, layer timings and heap in `qa-shots/perf.json` |
| `npm run store:assets` | Steam capsules, gameplay screenshots and icons at native sizes in `store-assets/` |
| `npm run store:trailer` | A 51-second trailer of real storms, with the game's own sound, as `store-assets/trailer.mp4` (needs `ffmpeg`) |
| `npm run build` | Production build to `dist/` |
| `npm run build:single` | Self-contained `dist-single/shardstorm.html` |
| `npm run desktop:dev` | Build, then run the game in the Electron desktop shell |
| `npm run desktop:smoke` | Build, then drive the real Electron window with Playwright (title screen, bundled fonts, fullscreen setting and F11, a run, save file and its migration, quit flush, Steam Deck, no-Steam fallback) |
| `npm run desktop:pack` | Unpacked desktop build for this OS in `release/` |
| `npm run desktop:dist` | Release check (typecheck, tests, achievement table) + unpacked desktop build for this OS |
| `npm run steam:achievements` | Regenerate `steam/achievements.json` from `src/meta/achievements.ts` |

Debug URL parameters: `?autoplay` lets the bot play the real game, and `?warp=180` fast-forwards a new run by 180 seconds (useful for inspecting bosses). `?coop=N&autoplay` starts 2–4 bot captains; `?bots` enables lobby bot slots. `?seed=N` repeats the run and bot streams for an unsigned 32-bit seed and is ignored for Daily Runs. `?fx=0` forces plain 2D; `?fxq=N` pins enhanced graphics at quality 0–3 instead of using the automatic quality ladder.

### Project layout

```
src/
  core/      rng (seeded streams), math, spatial grid, input (kbd/mouse/touch/gamepad)
  game/      the simulation: world, weapons, enemy AI, director, upgrades, stats, bot
    content/ data tables: enemies, weapons, passives & relics, ships, workshop
  meta/      save/migration, progression & rewards, missions, achievements, rank, daily
  render/    canvas renderer, glow sprites, particles, effects, HUD, background
  audio/     procedural WebAudio SFX and music sequencer
  story/     story script, StoryDirector (paced comms), Ship's Log unlocks, run-to-director glue
  ui/        DOM menus, level-up cards, results screen, comms panel, opening crawl, styles
  platform/  web vs desktop (Steam) platform layer: saves, achievements, rich presence
desktop/     Electron main process, sandboxed preload bridge, Steamworks wrapper, atomic save file
steam/       SteamPipe VDF templates, achievements table, rich presence tokens, dev steam_appid.txt
tests/       unit tests + balance simulation (*.sim.ts)
e2e/         Playwright smoke tests
scripts/     builds, desktop smoke, visual QA, performance and store-asset tools
docs/specs/  ordered implementation and verification contracts
prototypes/  reviewed visual prototypes and integration notes
```

The simulation in `src/game/` never touches the DOM or canvas. It runs at a fixed 60 Hz, uses deterministic math for the same seed and input sequence on every CPU and browser, and reports what happened as **events**. The renderer and audio turn those events into feedback. The same code runs in the browser, the unit tests and the balance simulator.

### Balance simulation

`npm run sim` prints survival, level pacing, enemy density, Warden/10:00 rates, and co-op fight durations. Fresh solo, 2P, 3P and 4P profiles share `SIM_SEED_BASE + i`; the default base is 1000. `SIM_RUNS`, `SIM_SKILL` and `SIM_ONLY` select the batch. Veteran profiles use base + 1000.

Latest measurement (2026-12-24): **48 runs per squad**, seeds 1000–1047, rank 1, skill 0.6, alternating Spark/Vanguard in co-op, 660-second ceiling.

| Squad | Median survival (s) | Warden killed | Reached 10:00 | Level at 1:00 | Warden fight (s) | Downs / revives |
|---|---|---|---|---|---|---|
| 1P | 660 (the ceiling) | 47/48 (97.9%) | 30/48 (62.5%) | 6 | not measured | 0 / 0 |
| 2P | 594 | 46/48 (95.8%) | 24/48 (50.0%) | 6 | 54.8 | 2 / 1 |
| 3P | 598 | 47/48 (97.9%) | 24/48 (50.0%) | 6 | 62.0 | 4.5 / 3 |
| 4P | 660 (the ceiling) | 47/48 (97.9%) | 27/48 (56.3%) | 7 | 65.4 | 6.5 / 5 |

Bots hardly ever miss the engine when it goes overboard, so the solo row is an upper bound; without that rule it is 43 Wardens and 21 finishes. Outcomes are bimodal, so rates matter more than medians, and bots revive differently from people: a short real 3–4-player session remains necessary. What the numbers mean and how they came about is in [the design document](docs/GAME_DESIGN.md#6-balance-targets); the original targets, tables and acceptance gaps are in the [task 4 verification](docs/verification/04-verify-and-ship.md).

## Deploying

- **GitHub Pages:** `.github/workflows/deploy.yml` builds and publishes on every push to `main`. One-time setup: **Settings → Pages → Source: GitHub Actions**.
- **Anywhere else:** upload `dist/` (relative paths, so any sub-path works) or the single `dist-single/shardstorm.html`.

- **Steam (desktop):** an Electron shell with Steamworks (achievements, rich presence, Auto-Cloud saves, overlay, a fullscreen setting and "Quit to desktop"); without a Steam client it runs the same game with saves in a local file. See [docs/STEAM.md](docs/STEAM.md) for the full release guide and [steam/README.md](steam/README.md) for the SteamPipe files. `.github/workflows/desktop.yml` builds unpacked Windows, macOS and Linux apps; its Steam upload job is off by default.

CI (`.github/workflows/ci.yml`) runs typecheck, unit tests, build and the Playwright tests on every PR, and attaches the single-file build as a downloadable artifact.

## Credits

Deterministic math in `src/core/dmath.ts` is based on [fdlibm](https://netlib.org/fdlibm/), Copyright (C) 1993 Sun Microsystems, Inc.; its permission notice is preserved in that file. The `scalbn` routine follows musl (MIT attribution pending owner confirmation).

Everything visual and audible is procedural, with no image or audio assets. Fonts: [Tektur](https://fonts.google.com/specimen/Tektur), [Chakra Petch](https://fonts.google.com/specimen/Chakra+Petch) and [Kode Mono](https://fonts.google.com/specimen/Kode+Mono) (SIL Open Font License), bundled in `src/assets/fonts/` (latin subset, from the [Fontsource](https://fontsource.org) packages), so the game makes no third-party requests and works offline. Their licence ships with every build as `licenses/fonts-OFL.txt`.
