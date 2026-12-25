# SHARDSTORM — Game Design Document

> A neon arena-survival roguelite built for "one more run".
> Runs last 2–10 minutes, restart in under a second, and every run —
> win or lose — moves a progress bar forward.

---

## 1. Pitch

You captain one small starship of the **Allied Beacon Fleet**. Against you:
the **Resplendent Lattice**, a crystal armada the fleet calls *the Shardstorm*,
ruled by Overlord Facetius, who wants to bend every light in the galaxy into
his crown (and writes poetry about it). Its crystal ships close in from every
side. Your guns fire on their own — **you** decide where to fly, when to
**dash straight through** the swarm, and which upgrade to take each time you
level up. Chain kills to build a combo multiplier, beat the armada's three
capital ships, and hold the line for 10:00.

The tone is a cheesy, affectionate bridge-crew adventure: captains who give
speeches, a ship's computer with terrible puns, red alerts and hailing
frequencies (see §5.6).

**Genre:** arena survival roguelite (in the family of *Vampire Survivors*,
*Brotato*, *20 Minutes Till Dawn*), with an arcade score-chase layer
(combo multiplier, perfect dashes, personal bests) on top.

**Platform:** browser (desktop + mobile), zero install, plus a Steam desktop
build (Electron) with achievements, rich presence and cloud saves. Keyboard,
mouse, touch and gamepad.

**Session length:** 2–10 minute runs; a typical sitting is 3–6 runs.

---

## 2. Design pillars

1. **Instant in, instant again.** From page load to playing is one keypress.
   From death to the next run is one keypress (< 1 s). No loading screens.
2. **Every second is a decision.** Movement, dash timing and upgrade picks all
   matter. Auto-fire removes busywork so attention goes to positioning.
3. **Constant, layered progress.** Something always fills up: the XP bar
   (seconds), the combo meter (seconds), the run timer toward the next boss
   (minutes), missions and rank (runs), workshop and ship unlocks (days).
4. **Juice everything.** Every action gets visual + audio feedback: hit flash,
   particles, screen shake, hit-stop, rising pickup chimes, combo call-outs.
5. **Fair, readable chaos.** Enemies telegraph attacks. Dash gives reliable
   invulnerability. Deaths should feel like *my* mistake, never the game's.

---

## 3. The loops

### 3.1 Core loop (≈ 3 seconds)

```
move ──► weapons auto-fire ──► enemies die ──► shards drop ──► collect ──┐
  ▲                                                                       │
  └──────────────── dash through danger / chain kills ◄──────────────────┘
```

- **Move** with WASD / arrows / left stick / touch-drag joystick.
- **Weapons auto-fire** at the nearest enemies.
- **Dash** (Space / Shift / right-click / A / dash button): a short burst with
  full invulnerability that *damages everything you pass through*.
- **Perfect dash:** dashing *through* an attack that would have hit you
  triggers a brief slow-motion, refunds half the dash cooldown and adds +3
  combo. This is the core skill expression and the most satisfying moment in
  the game.
- **Close shave:** an enemy shot that slips past within a hair of the hull, *without* a dash, fills 1.5% of the
  ultimate meter (a squad shares that out) and gives the combo half a second back. It pays on the way out, so a shot
  that hits never counts. Near misses in a row climb a scale and count up over the ship. Dashing is the safe answer to
  a volley, weaving is the greedy one.

- **Ultimate** (Q / middle-click / Y / the gold ring on touch): each ship has one
  big button. Kills fill its meter (elites, bosses, perfect dashes and taking a hit
  fill it faster) and the price climbs with the run clock, so it comes up roughly
  every 40 seconds from start to finish. See §5.1.

### 3.2 Combo loop (≈ 10–60 seconds)

- Each kill adds +1 combo and refreshes a 2.5 s timer.
- The combo multiplies score: ×1 → ×2 (15) → ×3 (40) → ×4 (80) → ×5 (150) →
  ×6 (250) → ×8 (400) → ×10 (600).
- Getting hit **halves** the combo (tension without a hard reset).
- **Milestones** pay out at 50 (Magnet Pulse — vacuum all shards),
  100 (Nova Burst — screen-wide blast) and 200 (Overdrive — 6 s of +50%
  fire rate), then repeat every 100.

### 3.3 Run loop (2–10 minutes)

- Shards fill the XP bar. **Level up → pick 1 of 3 cards** (weapon, passive,
  or a rare relic). Rerolls are limited, which makes them feel valuable.
- **Build crafting:** up to 4 weapons and 4 passives, max level 5 each.
  A max-level weapon plus its paired passive unlocks an **Evolution** card
  (gold, guaranteed in the next offer).
- **Elites** (gold-rimmed) appear every ~50 s and drop a **Cache**: a bonus
  level-up with boosted relic odds. After the first one each carries a **twist**,
  and from 5:00 two of them. See §5.5.
- **Signals:** between capital ships, one short optional objective at a time, first
  at 0:55 and then about 40 s after the last one ended. Missing one costs nothing.
  See §5.7.
- **Bosses** at 3:00 (Warden), 6:00 (Hydra) and 9:00 (Void Heart), each with an
  entrance (§7, Entrances) and their own attack patterns.
- **Routes:** each captain beaten opens two gates. Fly through one to choose the rules until the next
  captain falls, or fly on and change nothing. See §5.8.
- **10:00 = Victory**: the light breaks and clears the arena (§7, The light holds), then optional **Overtime**: endless
  scaling for score, with a finale at 11:00 (§5.10).
- **Engine overboard:** the first time a lone captain's hull gives out, the engine is thrown clear of the ship.
  See below.

#### Engine overboard

Defeat used to be the one moment of a run in which there was nothing to do. Now the first one (once a run, after any
self-revive) throws the engine out into the arena, 640 units off, along the emptiest lane there is. For 3.7 seconds
(`OVERBOARD` in `game/overboard.ts`):

- The guns are quiet and the combo holds. Nothing can hurt a hull that is gone, but every hit shoves the ship off its
  line. The dash comes back at once. Level-ups wait.
- Caught in time, the ship is back with 30% of its hull plus 10% for every second to spare, 2.5 seconds out of
  harm's way, room around it and four seconds of Overdrive.
- Gone cold, the run ends as it would have, with the blow that did it on record. The second defeat is always final.
- Never in a squad (they have each other) nor in a Trial (which is one attempt). It counts in the Daily and in dares,
  where everybody has it.

On screen: the armada and the sky step back, chevrons run from the ship to the engine, the ring round it runs down
with the seconds beside it, the camera leans so that both stay in view (`ENGINE_LEAN`), an arrow at the edge takes
over if they do not, and the music goes dull under two knocks that climb as it cools. Advice, news and chatter wait;
the crew cuts in with a word about Mabel, who is the engine. A catch makes the highlights, and flying on to 10:00
earns *Good Catch*.

**The first forty seconds.** A map of every rewarding moment in a run (24 new captains with human reflexes) climbs steadily, from
20 a minute to over 60, and had one flat stretch: between 0:05 and 0:40 only three or four aliens were near the ship, and 14
seconds went by between two upgrades. So they come in **parades** (`src/game/parade.ts`): at 0:07, 0:15, 0:23 and 0:31 a few
drifters fly in in step, as an arrow, a line, a ring, a heart or a smiling face. Each keeps to its place beside the pilot's
course, so the shape holds until it is close. Whoever destroys all of one within 15 seconds gets a quarter of a level in shards, and
hears about it (*WIPED THAT SMILE OFF*). After that the rest march off again, so a captain who picked nothing to shoot with is
not swamped. They keep to the clock, whoever they meet: the Daily and a dare send everybody the same ones. Every run has another four of the five shapes; a squad gets one from either side, Trials and
Captains' Row have none, and on a Coffee Break only the first two fit in before the storm gets going. Upgrades now come at
0:04, 0:12, 0:21, 0:27 and 0:37 instead of 0:04, 0:12, 0:26, 0:39 and 0:49.

### 3.4 Meta loop (runs → days)

| System            | Fills up from                    | Pays out                                   |
| ----------------- | -------------------------------- | ------------------------------------------ |
| **Cores**         | score, bosses, missions, streak  | Workshop upgrades (permanent stat boosts), then ship modules, then things for the bridge |
| **Rank**          | every run's score + time         | new weapons/relics into the pool, cores, pages of the catalogue |
| **Missions** (3)  | specific goals, tiered           | cores; replaced with harder ones           |
| **Achievements**  | milestones                       | unlock new ships                           |
| **Storm Levels**  | winning at the highest open one  | the next level, score and cores, ship marks |
| **Ship mastery**  | rank XP, per ship flown          | cores, a lendable ultimate, two paints     |
| **Field Guide**   | meeting, beating, carrying       | cores at each quarter of its entries       |
| **Daily Run**     | one seeded run per day           | streak bonus cores, daily best             |
| **Coffee Break**  | the whole storm in four minutes  | rank, mastery and lifetime totals, cores by the minute |
| **House Rules**   | any mix of eighteen silly twists | cores by the minute, a best score per mix |
| **Trials**        | ten one-minute challenges        | cores once per medal, the Laurel trail     |
| **Fleet Board**   | score, in any run but a Trial    | cores once per place, someone to beat next |
| **Personal best** | score / time / combo             | "NEW BEST" fanfare, ghost bar, pace line   |

### The title screen opens up

A first visit asks one question: Play, Co-op, Ship's Log and Settings, and nothing about ranks or missions yet. The
first runs then bring the rest (`src/meta/doors.ts`): Coffee Break, the Daily Run, Hangar, Workshop and Records after one,
Trials and packed lunches after two, Party Games and the Storm Levels (still locked, as something to aim for) after three, House Rules after four. The
results screen says what is new. A door opens early for whoever already has something behind it, such as a dare from a
friend, and none ever shuts again. A dare can also be pasted straight onto the title screen.

### Storm Levels, mastery and the Field Guide

**Storm Levels** (`src/game/content/storm.ts`) are the answer to "I won, now what?". The first
win (or rank 7) opens level 1; winning at the highest open level opens the next, up to 10. Each
level keeps every rule below it and adds 6.5% to enemy hulls and damage:

| Level | Rule |
|---|---|
| 1 Stiff Breeze | Enemies fly 10% faster |
| 2 Full House | 25% more enemies |
| 3 Promotions | Elites arrive half again as often |
| 4 Bodyguards | Capital ships bring two elites along |
| 5 Short Rations | Hearts repair half as much |
| 6 Nightmare | The old Nightmare switch: tougher, faster, denser |
| 7 Overqualified | Every elite has one more twist |
| 8 Rude Interruptions | Surges close in every 30 s instead of 45 s |
| 9 Early Arrival | The spawn clock gets a minute ahead over the first 5:00 |
| 10 Double Billing | Keeper and understudy hold the last gate together |

A level pays +15% score and +8% cores per rung, plus a one-time prize for its first win. The
ladder screen marks which ships have won each rung. The Daily Run always flies at level 0, so
everyone gets the same storm. Saves with Nightmare switched on, or its achievement, start with
level 6 open. The level is a choice, never a gate: nothing else in the game asks for one.

**Ship mastery** (`src/meta/mastery.ts`): a ship earns the same XP the run gives your rank.
Level 2 pays cores, level 3 lets any ship fit its ultimate, level 4 opens a racing paint and
level 5 the white one. Paints are solo-only (co-op hulls keep their P1–P4 colours) and always
cool, because warm hulls belong to the Lattice.

**Field Guide** (Ship's Log): one entry per enemy, captain, twist, signal, wingmate, packed lunch, route, weapon,
evolution, refit, fusion, relic and resonance. Entries stay "?" with a hint on how to find them; pay-outs come at 25, 50,
75 and 100%.

### The Fleet Board and the pace line

`src/meta/board.ts`. Personal bests only pull while the best is close; on the way there, or far past
it, nothing did. Two things now sit under the combo in every run but a Trial:

- **The next score up.** The galley's arcade cabinet holds seventeen high scores, from Biscuit the
  cat (1,000, asleep on the fire button) to Facetius (9,999,999, typed in by hand). Score roughly
  doubles every minute of a good run, and so does the ladder: bots pass someone about every 30–60 s,
  the first at 0:30, Hotwire around 7:00, and the top three only in Overtime or up the Storm ladder.
  An overtake ticks in the corner. The first time a place is taken it gets a call-out, the old owner
  calls in to complain, and the results screen pays 20 to 180 cores for it.
- **The pace line.** "12s AHEAD OF BEST" compares the score with the best run's at the same moment.
  It reads in seconds, because score grows too fast for a difference in points to mean anything. It
  waits 30 s and goes quiet once the best is beaten. Solo and each squad size race their own best, and a
  second go at today's Daily races the best one of today, flown under the same rules.

The rivals are story characters and the game says so. They are never dressed up as other players:
no invented names, no "someone just beat you", no score that moves while you are away. The results
screen shows the places either side of the run; the whole table is a tab in the Ship's Log. A
`Chase` follows the run from outside the simulation, as the run card does.

### Trials

**Trials** (`src/game/content/trials.ts`, `src/game/trials.ts`) are for the player who has a minute, not
ten. Each one takes a single verb of the game and strips the rest away: a fixed ship, fixed guns, a fixed
seed, no levels, no loot, no ultimate. Restarting takes one key (R).

| Trial | Goal | Bronze / silver / gold | Opens at |
|---|---|---|---|
| Ring Road | Fly 36 gates, fastest | 45 / 34 / 27 s | open |
| Full Contact | Kills with the dash only, 60 s | 130 / 230 / 340 | open |
| Cease Fire | No guns; survive inside a circle | 25 / 40 / 60 s | open |
| Demolition Derby | No guns; Gerald the wrecking ball does it, 60 s | 180 / 380 / 580 | open |
| Don't Let Go | Longest combo, 75 s | 90 / 170 / 250 | 1 medal |
| Ten-Pin Alley | No guns; ten comets to bowl them over with | 130 / 220 / 330 | 2 medals |
| Repo Day | Loot Couriers shot down, 75 s | 8 / 14 / 20 | 3 medals |
| Rock Garden | No guns; meteors do the work, 60 s | 180 / 320 / 460 | 5 medals |
| Express Lane | Beat the Warden, fastest | 46 / 36 / 28 s | 8 medals |
| One Hit Wonder | Kills with a hull of 1, 90 s | 180 / 450 / 800 | 11 medals |

- A gold counts as three medals, so there is always more than one way to the next trial.
- Medals pay 25 / 50 / 100 cores, once each. Repeats pay nothing, so a trial is flown for its own sake and
  is never the best way to farm. An attempt does not touch runs, records, missions, rank or mastery.
- Medals are called out the moment they are reached, and the HUD track shows all three plus the pilot's best.
- The result screen always says how far off the next medal was. Leaving through the pause menu books nothing.
- 20 of the 30 medals open the Laurel trail; nothing that affects a run is behind a medal.
- The thresholds were set from bot runs, not people: expect to retune them after playtests.
- **Ghosts** (`src/meta/ghosts.ts`). Every attempt at a trial meets the same storm, so the pilot's best one flies along.
  How far ahead or behind stands beside the count: "▲12" in kills, or "▼0.8s" as a split at every gate and every percent
  of the Warden's hull. In Ring Road, Cease Fire and Express Lane it is also a pale ship to see (`render/ghostfx.ts`),
  which fades when it sits on the pilot's own and says where it stopped. Only there: a course or a circle keeps both
  flights on one screen, while in the open they part within three seconds and the ship would never be seen. Six samples
  a second, three bytes each, kept in the save on this device. A setting turns the races off, today's Daily included.

### First encounters

The first run teaches moving, dashing and the ultimate in turn. After that, the first time a save meets an elite,
a signal, a charging or specialist enemy, or a captain, one line says what to do about it (`src/meta/lessons.ts`).
One at a time, 6.5 seconds each with a pause between (a captain cuts in), solo only, never while paused. The Field Guide is the
memory: whatever is in it is not explained again, so a captain that won is explained until it loses.

### Run card

Every results screen shows the run as ten squares, one per minute: clean, hit, captain beaten, lost, not
flown (`src/meta/runcard.ts`). **Copy run card** puts the same strip on the clipboard as a few lines of
text. On the Daily everyone meets the same storm, so two cards can be compared minute by minute. The game
sends the card nowhere and adds no link; the player pastes it wherever they like.

### Highlights

**Highlights** on the results screen plays the run's best moments again: up to five, in order, each a few seconds
long with a caption and its beat in slow motion. Candidates are captains falling, the biggest burst of kills, the
lowest hull that flew on, a row of near misses, a strike with a comet, a lit gas cloud, the first fusion, a full Ring
of Fire, a co-op rescue and reaching 10:00; when the ship was lost, the last
clip is always how it ended. A tap or → moves on, ← goes back, Esc returns to the results.

- Nothing is filmed during the run. `RunLog` (`src/game/replay.ts`) keeps the pilots' input and every choice between
  ticks, and the results screen flies the same run again in the background (`src/meta/reel.ts`), copying the world
  at the start of each moment. Checksums taken during the run prove the rebuilt one is the same; if they ever
  differ, the box disappears instead of showing something that did not happen.
- **Anything new that changes the world between two ticks has to go into the `RunLog` as an `Act` too**, or
  highlights stop appearing for runs that use it, and *Finish later* cannot bring them back. `e2e/reel.spec.ts` flies such a run.
- **Make a video** plays the reel once more and records it (720p, upright on a phone held upright) with captions and
  sound. The browser does the recording and the file goes to the player's own share sheet or downloads. Nothing is
  uploaded.


### Finish later

A solo run does not have to be flown in one sitting. The pause menu has **Finish later**, and a run that the phone or
the browser closes is kept too. The title screen then starts with **Carry on**, with the time, level and score it
stopped at, and brings back the same moment: every alien, shard and shot. It comes back paused, and one of the
crew says hello.

- What is kept is the run's recording (`src/game/replay.ts`, about 15 KB for each minute), beside the save on the same device
  (`src/meta/keep.ts`). It is copied at every pause, when the page is hidden, and at a pick if the last copy is more
  than 15 seconds old. The title screen flies it again in the background, which takes a few seconds at most.
- Closed in the middle of a pick, it deals the same cards again.
- A lost ship stays lost. The moment it goes down, the kept run becomes one that is over, so closing the page before
  the results cannot undo it: the title screen books it instead.
- The crew and the captains know what they knew at the launch, and advice that was given is not given again.
- There is one place for a run. Starting another solo run books the one that was left as it stood, with all it had
  earned. Nothing runs out, and nobody is told to hurry back. Trials, Party Games and co-op are not kept.
- A new version of the game may not play an old recording to the same end. The checksums notice, and the run is
  booked as it stood.
- Stick input is rounded to 127 steps each way before the simulation sees it, so that what is written down is exactly
  what was flown.

### Postcards and the BIG fridge

**Postcard**, next to Highlights, takes a picture of the run's best moment and makes a card of it.

- **The camera.** The moment plays again from a second and a half before its beat, crawls past the beat and ends about four seconds later.
  One button takes the picture. If nobody presses it, the camera keeps the frame that looks best: a captain's end is
  taken a third of a second late, once the white-out has cleared. Captains and big kills are offered first, how it ended last.
- **The card.** The photo, greetings from the sector in its own colours, a stamp with every ship that was there, a postmark
  with the time of the moment, and a line from somebody aboard. A beaten captain writes the first line themselves.
  *Another line* passes the pen round (`story/postcards.ts`, 72 characters at most, same voices as everywhere else).
- **Something to boast about** goes on a yellow sticker: a beaten dare, a Trial's medal, a new best score, 10:00 survived, all seven of
  Captains' Row and their time. No sticker otherwise, and never one about losing.
- **Trials and dares** have Highlights and Postcard under their own buttons. *How it ended* is only offered when a ship was lost,
  not when a Trial ran out of time or the last captain of the Row fell.
- **Sending it.** The share sheet on phones, a file everywhere else. The game uploads nothing, and the card names nobody but the crew.
- **The BIG fridge**, a running joke of Captain Rampart's, is a tab of the Ship's Log from the first card on. It has twelve magnets
  and never drops a card itself: when it is full, the player picks which one comes down. The pictures stay on the device, next to the save
  and not in it (`meta/fridge.ts`), so they do not travel with a cloud save. Resetting progress clears them.

### Who's flying? Several captains on one device

The strongest reason for one more run is somebody you know who did a little better. Up to four captains share a device
(`src/meta/captains.ts`, `src/meta/seat.ts`, `src/ui/captains.ts`, `e2e/captains.spec.ts`). **Captains** on the title screen, and *Who's next?* on
the results screen once there are several, open the four chairs: one tap changes places, and somebody new types a name or
rolls the dice for a call-sign, so a gamepad is enough.

- **Everything is their own:** rank, cores, ships, missions, story, postcards, the run they left open, and their settings from the
  moment they sit down. A newcomer starts with the volume and the picture of whoever sat there, and gets the opening briefing.
- **The others are on the Fleet Board**, between the crew, with their name and colour. They are overtaken live in a run ("PASSED PICKLE"),
  a crew member has something nice to say about it (`src/story/crewmates.ts`), and the results say who is ahead of whom. In the Daily
  Run, it is today's scores that count. Only solo runs are compared: a squad's score belongs to everybody who flew it. The others take
  no place and no cores from the crew's ladder, so playing alone misses nothing.
- **Whoever sits down again hears it** when somebody went past their best in the meantime, once, with the score to beat. Never a reproach.
- **They are real people**, the ones in this room. Nothing is sent anywhere, and nobody is made up to fill a chair.

The others live inside the save (`crew`), so a cloud save brings the whole household along. Postcards and open runs lie beside it, under
the number of the chair (`seatKey`); the first chair's are where they always were. All the fridges together take at most three
million characters, so that pictures never crowd out the save. *Reset progress* starts over whoever is flying and leaves the others alone.

### A captain in a file

Progress lives on one device, and clearing a browser's data would take months of it away. The captains' screen saves a copy of
anybody there, the fridge included, as a small text file, and brings one in on another device (`src/meta/copy.ts`). There is no
account and nothing is uploaded.

- **Nobody is lost by accident.** Whoever comes in takes a free chair of their own. Only a copy of somebody who is here already can take
  their place, and the game shows both (rank, runs, best) and asks first. Saying goodbye to a captain offers to save a copy.
- **What travels:** everything earned, the postcards, the trail, the crown and the Helping hand. Volume, graphics, shaking and
  flashing stay with the device, and so does everybody else on it.
- **Files come from anywhere.** A damaged or foreign file is refused, as is one from a newer version of the game. Text loses anything
  that could be markup, and numbers that are not numbers go back to what a new captain has. It is not protected against
  somebody who wants to cheat: the only people it could fool are in the same room.
- **A run that is still open** is not in a copy. It stays in the chair when a file takes the place of the same captain, and the
  goodbye says that it goes too.

### Two tabs, full devices

- **The game may be open twice.** A tab that hears or notices that another one has written the save takes that one over (`catchUp` in
  `app.ts`), so nobody's progress is undone by a window left open in the morning. A run in progress goes on, and is booked to whoever
  set out on it, even if somebody else has sat down in the other tab since.
- **One solo run is open at a time, and it counts once.** Every run has an id. The save remembers the last dozen that were booked or
  carried on (`finished`), and a tab that still holds one of them lets it go. A tab that keeps its own run books one that was
  left open elsewhere first, and never throws it away. A game of Pass It On and the first briefing play on whatever another tab saves.
- **A browser that keeps nothing says so** (a private window, a full device): once on the title screen after the first run, and on the
  captains' screen, where a copy can still be saved.

### At home on a phone

- **Back is Escape** (`BackGuard` in `src/core/phone.ts`). A thumb that steers near the rim makes Android's Back gesture by accident, and
  that used to close the game in the middle of a run. Now it pauses, and goes back one step in the menus. From a pause or the
  title screen it leaves the page, and the run waits (*Finish later*).
- **The screen stays on** during a run, a round of cards, a party and a film: a gamepad is no touch, as far as a phone can tell.
- **On the home screen** (`src/platform/home.ts`, `web/`). The web build can be installed: its own icon, no address bar, and it
  starts without a connection. A page that can be reached is always the newest one; the kept files (`web/sw.js`) are only for when it
  cannot be, or takes more than four seconds. The game says so once, after the third run, and Settings has the button from
  then on. No notifications, ever: nobody is called back. An iPhone gives the app a save of its own, so Settings says to take a copy of the
  captain along.

### The ship's bell

A captain who brings the ship down keeps its bell (`src/meta/bell.ts`), and is sure to be at their gate on the next
run, wearing it: a small gold bell swings under the hull and rings beside the name and the countdown. Beat them and
it is won back: a second cache for every pilot, and 0.7 s later somebody rings it, which clears the screen. It pays
30 cores the first time it comes home and every time after.

- **The point** is the next run. Losing to a captain is the most common way a good run ends, and "The Hydra has your
  bell" on the *Play again* button turns the next one into a rematch with a name on it. It also answers "will I even
  meet them again?", because the understudies otherwise make that a coin toss.
- **Nothing is taken away.** The bell does nothing while it is aboard, nobody mentions it is missing after the first
  time, and a pilot who never goes back loses no reward they had. Whoever beat you last has it.
- It takes part in the ordinary storm (solo and co-op, any Storm Level) and on a Coffee Break. The Daily is the same
  storm for everybody, and Trials, Party Games, Captains' Row and other house rules have casts of their own, so there
  is no bell in them. A dare carries it along (`cfg.bell`).
- Each captain has a few words about it (`HAS_BELL` in `src/story/scenes.ts`), every other time they won.

### Packed lunch

From the third run on, three lunchboxes float left, above and right of the ship at launch (`src/game/content/lunch.ts`,
`src/game/lunch.ts`). Each says what is in it. Flying into one opens it for the whole run, and the other two go back.

| Lunch | From | Does |
|---|---|---|
| Gasket's Stew | Gasket | the ship's first weapon starts on level 3 |
| Regulation Sandwich | Gauge | 3 more rerolls, 2 jettisons |
| Mystery Tin | W.I.N.K. | a relic, once relics are open (rank 3) |
| Fan Mail Cake | Static | a cache, right now |
| Half a Fish | Biscuit | shards come from twice as far |
| Dramatic Peppers | Starling | 25% more damage, a fifth less hull |
| Cocoa for Later | Rampart | 30 more hull, and it mends by half a point a second |
| Mabel's Old Battery | Gasket | half an ultimate now, and they charge 40% faster |
| Cold Espresso | Hotwire | dashes recharge 30% faster |
| Fruit Basket | Facetius | shards worth 15% more, 25% more aliens |

- **The point** is a first decision within three seconds, made by flying and not in a menu, so that no two runs open the same way. "Peppers
  or the fish?" is a reason to launch again.
- Two more boxes than captains, one each. A captain who wants none flies on, and after 30 seconds they are gone.
- They open 1.6 seconds in, when the call-out has made room for the labels: whoever launches with a key held down does not
  take one by accident.
- For a squad the ring goes all the way round, flattened at the bottom so that no box ends up behind the captains' own panels.
- They come from a random stream of their own, so the same seed always has the same three: everybody who flies the Daily Run
  gets the same choice, and a dare carries the boxes with it (dares from before have none). None in Trials, Party Games
  or Captains' Row.
- Whoever packed it has something to say about it (`src/story/lunch.ts`). All ten are in the Field Guide.

None is the right answer. Flown by a bot at a new captain's level, 40 runs each, 35 were won without any lunch and 32 (peppers) to
37 (stew, tin, cake, battery) with one, which is within chance. The basket was not flown at that level. A strong bot on Storm Level 8, 30 runs each,
won 17 without, 18 with whatever was nearest, 16 on peppers and 20 on the basket, which also scored about a third more. At first the basket
paid 30% per shard and gave far more levels than anything else; it pays 15% now.

### The name on the hull

The first weapon to evolve gives the ship a name (`src/game/content/names.ts`): one word for the weapon, one for the
passive that was strongest at that moment. Arc and Nanites make *The Self-Cleaning Toaster*. Eleven of each make 121,
and `src/meta/registry.ts` keeps the ones that have flown.

- **The point** is a build people talk about. "I got to nine minutes in The Suspiciously Lucky Sneeze" is a story, a
  weapon list is not. It is also a reason to evolve something else first next time, or to hold an evolution back one
  level so that another passive comes out on top.
- **Nothing is hidden.** The evolution's card says what the ship would be called and whether that name is new, the pause
  menu what it would be as things stand, and the registry how to get each of the others. It suggests a free one after every run.
- The crew says it about three seconds after the evolution, when the new weapon has had its moment and nothing else is on screen, with
  a bottle against the hull and a remark about one half of the name (`src/story/hull.ts`). From then on it is on the
  pause menu, the results, the run card and the postcards.
- A new name pays 30 cores, and the first win with it 30 more. Every pilot of a squad has one.
- Measured with bots: nine runs in ten earn a name, a new player at about 3:20 and a Coffee Break at 1:40, and twenty
  runs in a row came to seventeen different ones.
- A run with a twist on the rules has a name too, but it is not written down. Trials and Party Games have none.
- `PlayerRunStats.name` is part of the run, so a replay and *Finish later* arrive at the same one. Nothing in the
  simulation reads it.

### The bridge

The first tab of the Ship's Log is a place rather than a list (`src/ui/bridge.ts`, rules in `src/meta/bridge.ts`, lines in
`src/story/bridge.ts`), and everything on it answers to a touch.

- **The shelf** has a spot for each of the seven captains. The first win over one leaves something behind (the Warden's
  List, a Molar, the Second-Best Scissors), on a wooden stand; the fifth puts it on silver and the fifteenth on gold. It
  shows how often they were beaten, and somebody on board has an opinion. An empty spot says which gate to look at and
  never who minds it. The counts are the Field Guide's, so a save from before the bridge finds its shelf already filled.
- **The window** shows the furthest sector a captain let the ship into, with every rescued wingmate outside.
- **The bell** rings, unless a captain has it: then the hook has a note on it. **The fridge** has the last postcards on it and
  opens. **The cat** can be stroked, and that counts towards the paw print about it.
- **The deck** is where things from [the catalogue](#the-everything-catalogue) stand, next to the catalogue itself.
- The results say when something is new on the shelf or moves to a better stand, with a button that goes there.
- Captains beaten on a Coffee Break count here and in the Field Guide. Other house rules, Trials and the Row do not.
- The log opens on the bridge unless there is an entry nobody has read yet.

### The Everything Catalogue

What cores are for once the ship has everything (`src/meta/catalogue.ts`, lines in `src/story/catalogue.ts`, markup in
`src/ui/catalogue.ts`). Eighteen things for the bridge, a page each, sold at the end of the Workshop.

- **Somebody has been asking for each of them**, and says so on the page: Gauge wants a plastic plant that does not need her,
  Biscuit has already sat on the bigger box, and Facetius wants his organ back. When it arrives they say thank you, and *Go and
  look* leads to it. It stands on the deck or hangs in the window, and answers to a touch with a sound, a movement and one of
  three lines. The jukebox plays the game's eight songs by name, the mirror ball turns the lights on, the cannon is full of paper.
- **Nothing in it makes anybody stronger**, and the page says so. Nothing is random, runs out or goes away, and there is no
  other way to pay than with cores from flying.
- **A page opens at a rank** (2 to 22), so ranks past 12, where the weapons and trails end, still bring something. Each costs more
  than the last (150 to 30,000 cores), about as fast as the income of a pilot climbing the Storm Levels grows.
- The *Workshop* badge and the "to go" line on the results count things for the bridge only once everything else is bought.

**What cores buy, measured.** A bot with human reflexes (0.3 s late, five decisions a second, getting better) flew a new save for
fifty runs, always on the highest open Storm Level. Before, its first run paid for nineteen upgrades at once, the Workshop, all modules
and the top Storm Level were done after thirteen runs or two hours, and by the fifth hour 70,000 cores lay about with nothing to
buy. So the later levels of an upgrade cost more (×1.9 to ×2.4 a level), modules cost twice as much, score pays 0.25 instead of 0.35 a
root point, and a place on the Fleet Board half of what it did. Now a first run buys six to fourteen, the Workshop is full after about ten
runs, the last module comes after about 25, and the catalogue is not finished after fifty: something to buy after most runs, all the way.

### Dares

**Dare a friend** on the results screen of any normal solo run of a minute or more turns the run into a message
(`src/meta/dare.ts`, the code itself in `src/meta/darecode.ts`): seed, ship, ultimate, Workshop levels, modules,
wingmates, Storm Level, and how the score grew. On the web it ends in a `?dare=` link; the desktop build adds the
bare code. Pasting the whole message into the box on the Trials screen works everywhere. Nothing is uploaded.

- The friend flies the same ship with the same parts in the same storm, whatever they have unlocked. The HUD shows
  the score to beat and the seconds ahead or behind, and beating it gets a callout, a line from Hotwire and
  **Dare them back**, which sends their run the other way.
- A dare pays the cores the run is worth and leaves records, missions, rank, achievements and the Fleet Board alone.
- The last six dares stay on the Trials screen. The title button says DARE while one has not been flown.
- Codes count along the content tables, so new ships, ultimates, modules and wingmates go at the end of their
  lists, and a new Workshop part needs a new letter after `SHD-`. `tests/dare.test.ts` pins both. A deliberate
  gameplay change alters the storm a little for dares already sent; they can still be flown.

### House Rules

Eighteen twists, any number at once, solo or with a squad (`game/content/rules.ts`). The Daily Run draws one
of them each day, all but the two short runs; on the House Rules screen the player picks, or **Surprise me** deals two to four.

| Rule | What it does |
| --- | --- |
| Swarm Day, Glass World, Hyperdrive, Bounty Hunt, Gold Rush, Blitz, Land of Giants | the Daily's first seven: numbers turned up or down |
| Popcorn | a destroyed alien bursts and hurts its neighbours, so a tight swarm goes off in a chain; 35% more aliens |
| Comet Season | up to five stray comets at once, from the first seconds |
| Storm Front | gas, sinkholes and lightning from the first minute, in any sector, with short gaps |
| Black Ice | ships barely grip: letting go is not stopping; 15% fewer aliens |
| Main Event | ultimates charge three times as fast |
| Tidy Fleet | shards and pickups come from seven times as far |
| Full Arsenal | four weapons from the start (drawn from their own stream), 30% more aliens |
| Lights Out | headlights only. Eyes glow in the dark; captains, elites, pickups, comets and blasts light up what is near them |
| Double Booking | both keepers of each gate come at once, with half a hull each |
| Coffee Break | the whole storm in four minutes, and every upgrade counts twice (see below) |
| Captains' Row | all seven captains back to back, against the clock (see below). It and Coffee Break rule each other out |

- **Nothing at stake.** A run pays 15 cores a minute for at most ten minutes, whatever the mix does to the score.
  Records, missions, rank, mastery, unlocks, the Field Guide, the crew's memory and the Fleet Board stay as they
  are, so nobody has to fly a mix to get ahead and no mix can be farmed. It keeps a best score per mix and squad
  size (the last 40 mixes), and the run card names the rules.
- Flown at Storm Level 0, with the Workshop, modules, wingmates and helping hands as usual. No dare comes out of it.
- **Lights Out never hides a threat it does not announce**: enemy shots, beams, warnings and ground that hurts are
  drawn above the dark, and every alien's eyes are. With reduced flashing, blasts do not light anything up.
- Measured with a rank 5 bot and an empty Workshop (24 runs each for the two hardest, 12 for the rest): a run without rules reaches
  10:00 8 times in 12; Black Ice 9 in 24 and Double Booking 10 in 24 are the hard ones, Gold Rush (12 in 12) the
  easy one. Random mixes of two to five all reached 10:00 in at least one run of four.

### Coffee Break

For when there is no time for a full run: three captains, four sectors and a victory in 4:00, with a button of its
own on the title screen once somebody has flown a run. It is the seventeenth house rule (`coffee`), so it mixes with the
others. A squad switches between the long storm and the short one in the lobby, from any captain's device.

- **One clock for the pilot, one for the storm.** `world.time` stays in seconds; `world.age` is how old the storm is and
  runs 2.5 times as fast (`RULE.coffee.pace`). Everything that asks how far along the run is asks `age`: the
  director's schedule, enemy hulls and speed, signals, sectors, the finale. Captains come at 1:12, 2:24 and 3:36, the
  Overlord at 4:24. Surges, elites, comets and weather come 1.6 times as often, not 2.5, so there is still room to fly.
- **Every upgrade counts twice.** A new weapon arrives at level 2, the next card takes it to 4, tuning doubles, and the
  card shows from where to where. That leaves about ten cards a minute against seven in a long run. Captains have 60% of their hull.
- **A real run, only shorter.** Flown with no other rule on, it earns rank, ship mastery and lifetime totals (and so new
  ships) like any four minutes would, pays 15 cores a minute and keeps its own best score. Records, missions, Storm
  Levels and the Fleet Board belong to the long run. Seeing it through earns *Still Warm*.
- Measured with bots, 20 runs each against the long run: a new player's gets to the end 7 times (8 in the long one), a
  middling one 14 (14), a veteran's 14 (15).
- **A squad gets fewer, bigger cards.** Everybody picks in turn, so four captains would have stopped 36 times a minute for
  a pick. A level takes a squad 2.5 times the XP and its cards count three times (`RULE.coffee.squad`). That is 13 picks
  a minute for two captains and 26 for four, against 12 and 22 in the long run. Reaching the end, 20 bot runs each, short
  against long: two new captains 9 (8), two middling ones 17 (20), four new ones 16 (12), four middling ones 18 (19).

### Captains' Row

The best part of a run, seven times over: every captain, one straight after another, against the clock. It has the top
of the Trials screen to itself once five runs have been flown (or with the first win), and is the eighteenth house rule
(`row`), so it mixes with the others. A squad picks it in the lobby.

- **The line** (`game/row.ts`). The first gate's two captains, the second's, the third's, and the Overlord to finish. The run's seed
  decides which of each two goes first. Five seconds to the first, six from each fall to the next arrival. With Double Booking a gate's
  two come together.
- **The storm is as old as the captain in it.** `world.age` stands still in a fight and hurries on between two of
  them (`ROW.ages`), so taking your time costs time and nothing else. There are 80% of the usual aliens and no surges,
  signals or gates. The first two captains have 60% and 85% of their hull, to suit a build that has only just begun.
- **Growth.** Your own ship, Workshop, modules and wingmate. Five cards before the first captain and two after each, on
  top of the shards and the captain's cache, and every card counts twice.
- **The clock** stops when the last captain falls. A crown for each of them sits under the timer, and every fall shows
  the time and how far ahead of or behind your best attempt it was. The results compare all seven. Further beats faster until you have been all the way.
- **Medals** for the plain row: bronze for all seven, silver in 4:45, gold in 4:00, paid once like a Trial's (25, 50
  and 100 cores). A run pays 12 cores for each captain on top of the minutes. Finishing unlocks the Red Carpet trail and
  *Standing Ovation*, gold earns *Speed Dating*. Rank, missions and records stay where they are.
- The crew keeps to a line for each captain, and so does the captain. There is a queue.
- Measured with bots at rank 5 and an empty Workshop, 24 runs each: a clumsy pilot finishes 11 times, a middling one 11, a good
  one 14; a half-upgraded Workshop makes it 19. Two captains 13, four captains 20. A finished row takes 4:20 to
  5:00 alone and up to 7:00 for four; the fastest was 3:31.

### 3.5 Co-op (local, 2–4 captains)

- **Screen.** A squad camera follows the team and zooms out to 1.45× as captains spread. Colour plus vector marks and name tags (P1–P4 for whoever gave none) identify each ship. Downed captains have a ghost hull and a dashed revive ring; nearby teammates fill it. The last captain gets a halo and a warning. Leash edges glow and arrows point to offscreen captains. Bottom panels show each captain's HP, dash, shield and build, or revive progress; they dim when a ship is underneath. Shared XP, timer, score and combo stay on top. The solo HUD is unchanged.

- **Flow.** Title → Co-op → lobby: each device presses its join key, picks one of the save's unlocked ships, and readies up; any of them can switch the squad between the whole storm and a Coffee Break (R, Delete, Ⓧ or a click); 2 s after 2+ captains are ready the squad launches. Slots stay packed, so the P# and colour shown in the lobby are the ones flown (P1 ▲ cyan, P2 ● lime, P3 ■ azure, P4 ◆ white-violet). Results → Play again relaunches the same squad (or reopens the lobby if a controller is gone), and Back to the lobby brings everybody there to change ships or the length.
- **Level-ups.** XP and level are shared. A team level-up opens a round where every captain picks once, P1→P4, on a screen headed by whose turn it is (number, colour, ship, round chips, that device's key hints); caches go to whoever collected them and are picked first. Only the picker's device steers; mouse clicks are always accepted.
- **Downs.** A captain at 0 HP is downed; a teammate flying over them for ~2.5 s revives them. The run ends when everyone is down.
- **Difficulty.** Each squad size has a row in `COOP_SCALING`: spawn budget, ordinary and boss HP, XP requirements, elite interval, surge/opening size and regular-enemy cap. Solo and 2P retain their established rows; task 4 tunes only 3P/4P. Spawn multipliers stay fixed, so score-normalized rewards do not change. The 4P regular cap reserves space for scheduled bosses within the 600-total performance limit.
- **Names.** Everybody flies under a name, and everything says it: the tag over the ship, "PICKLE DOWN", the level-up screen, the awards, the party plates and the run card. In the lobby X, / or Ⓨ steps through the captains on this device, then the call-signs, skipping any that is taken; a click on the name opens a box to type one. Whoever is flying is taken to be the first to sit down. A name is remembered with the device, like the ship and the helping hand. `src/meta/names.ts` holds the squad's names for the drawing and the texts; the simulation only knows numbers.
- **Helping hand.** Each captain can take softer hits: Off, A little (60% of a hit lands) or A lot (30%). It is set per captain in the lobby (up / down, or a click) and remembered per device, so a parent and a six-year-old can fly the same run. Solo it is a setting, and the results screen offers it once somebody has flown three runs without meeting a captain. It touches damage taken and nothing else, everything earned counts as usual, and the results and the run card say "with a helping hand" without saying whose. The Daily Run, Trials and dares never have it, and a run flown with it makes no dare, so those comparisons stay fair. `ASSIST` in `game/content/coop.ts`.
- **Awards.** The results screen gives every captain one award with a number and a remark from the cast (`src/meta/awards.ts`): Guardian Angel, Battering Ram, Scenic Route and twelve more. Each goes to the pilot it says the most about compared with the rest of the squad, so nobody sweeps the board and nobody leaves empty-handed. They also go on the copied run card.
- **Tag team.** When a captain fires an ultimate, every squadmate with a full meter sees NOW! and a ring that runs out in two seconds. Fire inside it and a burning rope ties the ships together for five seconds: it cuts whatever it is swung through, swallows shots, hauls in aliens close to its middle (never towards the ships) and lets go with a blast between everybody on it. Each captain still gets their own ultimate as well. A third captain closes the rope into a ring, and each one who joins starts the five seconds again. It tears if fewer than two are left flying. The first three times two meters are full together, a call-out says what to do with them. Bots answer the call too. Counts for the *Rope Artist* award, the *Same Time!* achievement and the highlights. `TAG` in `content/ults.ts`, `game/tagteam.ts`.
- **Meta.** One shared save. Lifetime totals, best time/level, victories, missions and ship unlocks count team values; the solo best score and best combo do not move, and the squad's score goes to a separate co-op best per pilot count. Cores and rank XP use score ÷ the co-op spawn multiplier. The score and Daily missions ignore co-op, perfect-dash goals use the best single captain, and the Daily Run is solo-only. Achievements: *Squad Goals* (win a co-op run) and *No Pilot Left Behind* (10 revives).

### 3.6 Party Games (1–4 captains, the crew takes the empty seats)

Half a minute a round, no storm, no upgrades, two controls: steer and dash. Every ship flies the same, so a
six-year-old in the first ship and a veteran in the seventh start even. The first to win three rounds takes the cup.

| Game | Rule | How it ends |
|---|---|---|
| Shove Off | Dash into the others | The ring shrinks from 3 s to 36 s; last one on it wins |
| Hot Engine | Touch somebody to hand over the engine | It goes off after 9–14 s and takes its holder along, each one sooner than the last |
| Crown Duty | Wear the crown | Ten seconds in all; a dash knocks it off |
| Shard Rush | Grab the most shards | 35 s; a dash makes the others drop 40% of theirs, gold ones count five |
| Lighthouse | Dash through the light | Four beams switch on one by one and speed up; three burns and you are out |
| Comet Tennis | Dash into a comet to send it at somebody | Three hits and you are out; a returned comet flies faster |

- **Nobody watches.** Whoever is out rides the rim and throws a cushion every two seconds (dash). It shoves, that is
  all, and a dash bats it aside. It can still decide a round, and who fell to it knows whom to thank.
- **Face to face.** Two people can share one phone or tablet: lay it down, one at each end, with a stick and a dash
  button each (`src/core/table.ts`). Both start at their own end, everything there is to read stands twice, the right way
  up for each, pilots carry marks instead of names, and the board between two rounds turns to whoever won. With two
  crew members or without. Six rules a line long and no pairing, accounts or second device: the shortest way there is
  from "what are you playing?" to playing together.
- **The crew.** Empty seats go to the fleet's captains, flying their own ships and marked by name. They are the game's
  characters and never pass for people online. Three levels: Half asleep, Awake, After coffee. The bots
  (`src/game/partybot.ts`) see what a player sees and look at it less often the sleepier they are.
- **The night** (`src/meta/party.ts`, `partynight.ts`). Every game comes up once before any comes back, any can be taken out
  of the hat, a tie gives everybody in it a star. The board between two rounds goes on by itself after six seconds.
- **What it pays.** No cores and no rank: it is a place to play, not to earn. The save counts nights, cups and
  rounds won against the crew, and two achievements belong to it.
- **Helping hand** from the lobby works here too: softer shoves, and one more life per step.

Measured over 200 rounds per game with four crew members on Awake: a round takes 26–35 s (median), each seat wins
19–35% of them, and 8 in 200 rounds of Comet Tennis run into its limit. The best of a mixed table wins 36–75%, so
everybody gets a star now and then. Against one rival who is half asleep a captain on their third coffee wins 77–100%.

**Pass It On** (`src/meta/pass.ts`, `src/ui/pass.ts`) is for a table with more people than controllers: one device, two to eight
people, one, three or five rounds. A round is one of eight Trials cut to 45 seconds, and everybody flies the very same storm,
one after the other.

- **Always somebody to beat.** The number to beat stands at the top in its owner's colour, their flight goes along as a
  pale ship, and going past it is announced to the whole room.
- **Always a reason to stay.** A point for everybody you beat, so that a middle place counts; the leader opens the next
  round and the last one flies last, knowing what there is to beat; whoever is last picks what comes next out of three; and
  the last of several rounds counts double.
- **Nobody needs to know the game.** The screen between two turns says whose turn it is, what to do and how, in two
  lines. It ignores presses for 0.9 s, because the thumb that was just steering is still on its way.
- Left out: the duel, which a first-timer spends on losing to a captain, and the cease-fire, which two good pilots both
  survive. No medals, no records, no cores: the names are remembered for next time, and that is all.

---

## 4. Retention techniques used (and why)

| Technique | Where it shows up | Psychology |
| --- | --- | --- |
| **Short sessions + instant restart** | < 1 s from results to new run | Lowers the cost of "just one more" |
| **Variable rewards** | card offers, relic rarity, caches, elite drops, three lunchboxes out of ten at launch | Unpredictable rewards are more compelling than fixed ones |
| **Near-miss framing** | one line under the score, the closest true thing: "The Hydra had 8% of its hull left", "30 seconds from ten minutes", "312 short of your best", "One upgrade short of a fusion: Thunderhead", "201 points short of beating Pickle" for another captain on the device, "11 points short of beating Biscuit on the Fleet Board", a mission at 271/300. Never a reproach | A near miss motivates a retry more than a clear loss does |
| **Unfinished business** | the ship's bell: the captain who beat you has it, and is at their gate next time | A goal with a face pulls harder than a number, and an open loop is easy to come back to |
| **Goal gradient** | XP bar, rank bar, the next rival on the Fleet Board, "need 12 more cores" for the next upgrade | Effort speeds up as a goal gets closer |
| **Nested progress** | combo → level → boss → mission → rank → ship | There's always a goal seconds, minutes and runs away |
| **Mastery curve** | perfect dash, combo upkeep, build synergies | Skill growth is the long-lasting hook |
| **Progressive reveal** | weapons and relics unlock by rank | New content keeps arriving after the first few hours |
| **Chosen difficulty** | Storm Levels 0–10, marked per ship | A win raises the question "could I do that one higher?", and the player answers it |
| **Collection** | Field Guide entries with hints, 121 ship names with a recipe for each | Known gaps are more inviting than unknown ones |
| **Daily ritual + streak** | seeded daily run, flame streak counter | A reason to come back tomorrow |
| **Loss → progress** | every run pays cores and rank XP | Losing still moves you forward, so it doesn't sting |
| **Sensory reward** | rising-pitch pickup chimes, hit-stop, shake, slow-mo | Moment-to-moment satisfaction |

### Ethical guardrails

This game is meant to be *compelling*, not *exploitative*:

- No real money, no ads, no loot boxes, no energy/stamina timers.
- No pretend people: the rivals on the Fleet Board are the game's own characters, and say so, or captains who play on the same
  device.
- No punishment for leaving (streaks only add bonuses and never take
  progress away), not even in the middle of a run: it waits (*Finish later*).
- An optional **break reminder** (default: every 60 minutes, non-blocking
  toast) and a **reduced flashing** accessibility setting, which also keeps
  galaxy decoration static and softens the warp punch. **Grid motion** independently
  controls arena ripples: 0 keeps the lattice still while events glow. **Danger marks** (below) say
  what hurts without its colour.
- All progress is stored locally; nothing is collected about the player.

---

## 5. Content

### 5.1 Ships

Every class has its own vessel silhouette in one fleet livery: dark alloy,
white-cyan rims, lit canopies and running lights. Solo uses class-colour accents
and the chosen trail cosmetic on exhaust; co-op uses each pilot's colour on
accents, flames and exhaust. Engine thrust, banking, short ribbons and shields
animate in play. The Hangar, lobby, Ship's Log and results use the same art.

| Ship (code id) | Class · captain | Start weapon | Trait | Unlock |
| --- | --- | --- | --- | --- |
| **Glimmer of Hope** (`spark`) | Kindle-class light frigate · Capt. Starling | Pulse Blaster | balanced | default |
| **Immovable Object** (`vanguard`) | Monolith-class heavy cruiser · Capt. Ironwake | Orbit Blades | +40 HP, +2 armor, −8% speed | survive 3:00 |
| **Already Gone** (`tempest`) | Zephyr-class interceptor · Capt. Hotwire | Arc Lightning | +15% speed, +10% crit, −20 HP | reach a 150 combo |
| **Big Warm Hug** (`bastion`) | Citadel-class shield dreadnought · Capt. Rampart | Nova | dash releases a shockwave, +20 HP | defeat the Warden |
| **Definitely Not Here** (`phantom`) | Whisper-class stealth raider · Capt. Nocturne | Seeker Swarm | 2 dash charges, −30% dash cooldown, −30 HP | 10 perfect dashes in one run |
| **Cardboard Box** (`carton`, secret) | a box · Captain Biscuit, self-promoted | Rebound Disc | nine lives, on a quarter of a hull each | all nine paw prints (§5.14) |
| **Wide Load** (`tug`) | Trundle-class salvage tug · Capt. Wallop | Gravity Mines | tows a wrecking ball called Gerald (below), −6% speed | destroy 10,000 aliens in total |

**Gerald** (`ball.ts`, `BALL` in `content/ships.ts`) is the one weapon in the game you aim by flying. He trails on a
chain and keeps his momentum, so a hard turn whips him round and tight circles wind him up. A dash throws him ahead at
full speed on five times the chain, and the chain snaps him back through whatever was left. He hurts by speed (from
nothing at a crawl to one hit for anything ordinary), follows enemy hull growth, knocks shots away on a good swing, and
bounces off captains, who take 40%. Every alien he flattens makes him bigger, quickly at first and never quite 2.6
times, with a call-out at four sizes. He starts each run small again. What a throw flattens within 1.2 s is counted over
the ball, and eight or more give the dash back, so a crowd read well is one throw after another.

Each ship's **ultimate** (`content/ults.ts`, `ultimates.ts`). Damage follows enemy
hull growth so a late ultimate clears a screen like an early one; capital ships take
40%. The meter does not fill while one is running.

| Ship | Ultimate | Effect |
| --- | --- | --- |
| Glimmer of Hope | **Grand Finale** | 3 s spiral of piercing bolts in every direction |
| Immovable Object | **Irresistible Force** | 4.5 s of invulnerable, 55% faster ramming that also eats bullets |
| Already Gone | **And Another Thing** | 2.6 s of back-to-back lightning on the toughest hulls in sight |
| Big Warm Hug | **Group Hug** | pulls the crowd in for 1.3 s, detonates, repairs 25% hull |
| Definitely Not Here | **Time Out** | every enemy and shot freezes for 4 s; the ship keeps moving and firing |
| Cardboard Box | **The Red Dot** | a dot dances near the ship for 3.4 s and everything but the captains chases it; then a giant paw lands on it and swats every shot in reach |
| Wide Load | **Mind Your Heads** | the ball doubles in size and swings round the ship in ever wider circles for 3.4 s, then lands with a blast. Lent to another ship, it brings its own ball |

### 5.2 Weapons (max level 5 + Evolution)

| Weapon | Behaviour | Evolution (+ passive) |
| --- | --- | --- |
| Pulse Blaster | bolts at nearest enemy | **Photon Storm** (+ Overclock) |
| Orbit Blades | blades circle the ship | **Halo Saw** (+ Amplifier): saws, and a second ring of them inside the first, turning the other way |
| Nova | periodic expanding ring, knockback | **Supernova** (+ Power Core) |
| Arc Lightning | chains between enemies | **Tempest Arc** (+ Targeting Matrix) |
| Rebound Disc | flies out and back, cutting both ways | **Eternal Return** (+ Dash Coil): grows with every cut |
| Seeker Swarm | homing missiles, splash | **Hive** (+ Velocity Coil) — rank 2 |
| Gravity Mines | dropped mines explode | **Singularity** (+ Tractor Field) — rank 4 |
| Prism Lance | beam through the nearest enemy and all behind it | **Comet Lance** (+ Thrusters) — rank 5 |
| Sentry Buoys | parked guns hold ground you leave | **Picket Line** (+ Hull Plating): joined by cutting beams — rank 6 |
| Plasma Wake | burning trail behind a moving ship | **Phoenix Wake** (+ Nanites): whoever dies in the fire leaves an ember, so it jumps from enemy to enemy (at most 24 at a time), and burning kills repair you — rank 8 |
| Starfall | stars drop on enemies all around | **Wishing Stars** (+ Fortune Engine): some pay a core — rank 9 |

Every passive now evolves exactly one weapon. Measured one at a time in the same fight, the evolutions take between
510 and 690 hull a second (Halo Saw and Phoenix Wake used to manage 325 and 434, so they got a second ring and fire that jumps).
Marks on the ground follow one rule: a friend's reticle is thin, cool and only ever *shrinks*; a real hazard is orange and *fills*.

### 5.3 Passives (max level 5)

Power Core (+damage), Overclock (−cooldown), Amplifier (+area),
Thrusters (+move speed), Tractor Field (+pickup radius), Hull Plating
(+max HP, +armor), Nanites (+regen), Fortune Engine (+luck, +XP),
Velocity Coil (+projectile speed, +duration), Dash Coil (−dash cooldown,
+dash damage), Targeting Matrix (+crit). A card is only dealt where something on board would feel it: the Velocity Coil does nothing
for blades, rings, chain lightning or falling stars (`helps` in `src/game/content/passives.ts`).

### 5.4 Relics (one-time, rarity-weighted; unlocked at rank 3)

25 relics, **8 slots** per captain, so a build is a choice and not a collection.

- *Rare:* Vampiric Core, Combo Engine, Prism Shield, Bounty Hunter, Trophy Wall, Mint
  Condition, Static Hull, Grudge, Salvage Crew, Short Fuse, Loaded Dice.
- *Epic:* Glass Cannon, Chrono Field, Executioner, Twin Dash, Red Alert, Crowd Pleaser,
  Critical Mass, Showoff, Encore, Greed Engine.
- *Legendary:* Second Wind, Fever, Echo Chamber, Split Prism.

**Resonances.** Thirteen pairs do something extra together (Glass Cannon + Prism Shield =
*Glass House*, a shield that recharges twice as fast). A card that would complete a pair says
so, and such cards come up 1.8× as often. Table: `src/game/content/resonances.ts`.

**The evolution moment.** An evolution or a fusion is the best card in the game, so taking one is an event
(`src/game/unveil.ts`, `src/render/unveilfx.ts`). Once the last card is off the screen the run holds its breath for 0.55 s: the arena
goes dark around the ship and the two parts wind in from both sides. When they meet, the new weapon stands there in gold with its
name, aliens within 340 units are thrown clear (captains stay put), shots that close are gone, and the first volley goes off
in slow motion. Nobody is hurt by it: it is room to enjoy the new toy, not a bomb. The first one of a run is in the
highlights, and can be a postcard.

**The cards themselves.** Epic and legendary cards catch the light now and then (never with reduced flashing), and an evolution
shows its two parts. A cache deals its cards face down and turns them over one by one, each on a note as good as the
card. That takes 0.6 s and no card can be taken before it can be read.

**Cache jackpots.** A cache holds 1 pick (80%), 2 (15%) or 3 (5%), and the fifth in a row
without a jackpot always is one. Caches are only ever earned by playing.

**Refits.** Builds used to be finished by about 6:00, and every level-up after that was filler. So a
weapon at its top level (evolved or not) is offered two refits, one card at a time, and can carry both.
Each changes what the weapon does (`src/game/content/refits.ts`, effects in `src/game/refits.ts`):

| Weapon | Refits |
| --- | --- |
| Pulse Blaster | *Tail Gunner* (a volley backwards too), *Bank Shot* (a spent bolt turns to one more enemy) |
| Orbit Blades | *Outer Ring* (half as many blades again, wider, the other way), *Fly Swatter* (blades destroy two enemy shots a second) |
| Nova | *Undertow* (the wave brings shards home), *Cold Front* (caught enemies fly 40% slower for 3 s) |
| Arc Lightning | *Big Finish* (the end of the chain explodes), *Crescendo* (+15% a jump) |
| Rebound Disc | *Round Trip* (a caught disc goes out once more), *Turning Point* (a blast where it turns) |
| Seeker Swarm | *Party Popper* (three sparks per missile), *Big Game* (×3 to elites, ×2 to captains) |
| Gravity Mines | *Mines With Legs* (they crawl to the nearest enemy), *Scorched Space* (burning ground for 3 s) |
| Prism Lance | *Second Take* (fires again from the same spot), *Windscreen Wiper* (longer, and it sweeps) |
| Sentry Buoys | *Repair Dock* (1.5 HP/s to every ship close by), *Dead Man's Switch* (they blow up when they run out) |
| Plasma Wake | *Afterburner* (dashes lay a wide strip, twice as hot), *Sticky Floor* (burning enemies fly 40% slower) |
| Starfall | *The Big One* (a giant star every fourth volley), *Twinkle, Twinkle* (a star that destroys something may call the next) |

Violet studs on a weapon's HUD icon count its refits. Captains cannot be slowed. Fly Swatter has a limit
because without one it decided runs by itself: bots with it won three co-op runs in four.

**Fusions.** A finished weapon (top level, both refits; evolved or not) can be wired to its match
(`src/game/content/fusions.ts`, effects in `src/game/fusions.ts`). Both keep firing with everything they
had, the pair does something neither can do alone, and from then on they share one mount, so there is room
for a new weapon in the last half of a run. The card always comes first in the hand. A weapon goes into one
fusion only, so Orbit Blades have to choose between the disc and the wake.

| Fusion | Pair | What it adds |
| --- | --- | --- |
| *Merry-Go-Round* | Orbit Blades + Rebound Disc | Every 3 s the whole ring of blades flies out, and comes home |
| *Thunderhead* | Nova + Arc Lightning | Every wave ends in lightning, all the way round its edge |
| *The Shoal* | Pulse Blaster + Seeker Swarm | Bolts swim after enemies and turn round for another bite |
| *Special Delivery* | Seeker Swarm + Gravity Mines | Every third volley brings one big missile with a black hole inside |
| *Lighthouse* | Pulse Blaster + Prism Lance | One beam never goes out. It swings to wherever you fly |
| *Power Grid* | Arc Lightning + Sentry Buoys | Every buoy catches the lightning and passes it on |
| *Ring of Fire* | Orbit Blades + Plasma Wake | Fly a loop through your own trail and everything inside it burns |
| *Grand Finale* | Nova + Starfall | Stars come down all along the edge of every wave |

Ring of Fire is the one that is flown rather than fired: a cool "close here" mark shows where to cross the
trail. Bots finish a pair around 5:00 to 6:00 in most runs. Asking for two *evolved* weapons was tried first
and was far too rare (one bot run in forty). Weapon and refit cards name the fusion they lead to, the pause
screen lists what is still missing, and a gold frame joins a fused pair in the HUD.

**Tuning cards.** Once a build is full, level-ups offer small upgrades that stack forever
(+4% damage, −2% cooldown, +8 hull) next to repairs, cores and score. Most are single; with average
luck 22% are doubles and 6% quadruples, so even filler can be a good draw.

**Jettison** (from rank 2, one charge a run, up to three with the Airlock upgrade): arm it with X, Y
on a controller or the button, then choose a card. It leaves this captain's pool for the whole run and
a new one is dealt in its place. Only new weapons, new passives and relics can go. A reroll says "not
this hand"; a jettison says "not this run", which is what makes a planned build possible with a
growing card list. The bots never use it.

### 5.5 Enemies

The Resplendent Lattice's crystal ships (display names; code ids in brackets):

| Enemy | Crystal design | Behaviour | Appears |
| --- | --- | --- | --- |
| Drone (`drifter`) | asymmetric jagged cluster | slow chaser | 0:00 |
| Swarm Dart (`swarmling`) | small crystal dart | fast, packs of 6–10 | 0:30 |
| Lancer (`dasher`) | long lance, squeezes then stretches into charge | telegraphs, then charges | 1:00 |
| Cell / Cellet (`splitter` / `splitling`) | budding cell-ship and small offspring | splits in two on death | 1:30 |
| Gunship (`shooter`) | aimed hull with counter-rotating hex and charging muzzles | keeps distance, fires slow bolts | 2:00 |
| Bulwark Hauler (`brute`) | armoured hauler, plates shed at 75/50/25% HP | slow, tanky, heavy hitter | 2:30 |
| Fuse Pod (`popper`) | a studded ball that is nearly all core | rolls up, lights an orange blast circle and goes off; shot down it still blows a beat later, hurting everyone, so pods chain | 3:15 |
| Parasol (`parasol`) | scalloped canopy over a pink dome | hangs back; everything under its dome takes 40% damage from guns, but dashes ignore it | 4:10 |
| Needler (`needler`) | a crossbow with its bolt loaded | draws a dashed line, holds it still (solid white) for a third of a second, then fires; at most two aim at each pilot | 5:00 |
| Tether Twins (`tether`) | two clamps facing each other | a cutting beam runs between them; dash through it (a perfect dash) or break either one, and the widow charges | 6:15 |
| *Elite* ("Employee of the Month") | any, gold rim | ×6 HP, drops a Cache | every ~50 s |
| Loot Courier (`courier`) | gold strongbox with swept fins | unarmed; circles out of reach, spills loot as it is hit, then bolts | signal only |

Elite twists (`AFFIXES`), shown as an icon over the hull and named in the call-out:

| Twist | What it does | How to beat it |
| --- | --- | --- |
| Warded | a shield worth 60% of its hull soaks up fire | dash through it: the shield shatters at once |
| Volatile | leaves a marked blast 1.1 s after it dies; hurts everyone | lure the crowd in, get clear |
| Swift | half again as fast, thinner hull | |
| Commander | arrives with an escort and hurries everything near it | kill it and the escort loses 75% of its hull |
| Hoarder | vacuums up loose shards | kill it to get them back ×1.6 |

Twists come from the seeded spawn stream, so a Daily Run's elites are the same for everyone.

Each late kind asks a different question (where to stand, what to shoot first, when to
dash) rather than adding hull, and Gunships thin out as they arrive.

Every sector gate has a keeper and an **understudy** (`src/game/understudies.ts`). From rank
4 the seed decides which of the two turns up, so a Daily Run's cast is the same for
everyone; Overtime rotates through all six.

| Gate | Keeper | Understudy | The understudy's trick |
| --- | --- | --- | --- |
| 3:00 | The Warden | Madame Loom | announces three needles, then sweeps them round in a circle: walk with the turn. Four below half hull |
| 6:00 | The Hydra | The Magpie | swallows loose shards while circling, telegraphs a swoop and lays eggs along it. Pays back ×1.5 when it breaks |
| 9:00 | Void Heart | The Metronome | fires a wall of notes on every beat with one lit gap (two below half hull); every fourth beat marks the ground instead |

Capital ships fly at a crawl next to a pilot, so one that is left behind burns after its target (`CHASE`: from
430 units, flat out by 640). Before this, bot runs had the captain off screen for a third of the fight, and for half of
it on a phone. An arrow with a crown points to any captain out of view.

Capital ships have armour (`BOSS_ARMOUR`): a steady burn lands in full, but once a tenth of
the hull goes in a couple of seconds only 15% of the rest gets through. A runaway build still wins
quickly, in about 20–40 s, and gets to see the fight.

Every captain keeps something back for the second half of its hull, so a fight changes once instead of
wearing on. The understudies' are in the table; the originals' are in `src/game/captains.ts`:

| Captain | Below half hull |
|---|---|
| The Warden | stands still and shuts six gate bars, then six more across the gaps it left. One bar always points at the pilot |
| The Hydra | charges three times in a row before it stops to spray |
| Void Heart | stands still and breathes in for 1.7 s, pulling pilots toward a marked blast. The pull is always slower than a ship, and a dash ignores it |

The two that stand still are also the best moments to shoot back.

The Hydra sets its aim a quarter of a second before each charge, and its lane turns white (Dashers do the same, a
fifth of a second ahead). It used to follow the pilot to the very end, so a step sideways only worked from far away,
and two hits of 62 are a new ship: 26 of the 54 new-pilot bot runs that met it ended within 40 s of its arrival.

Telegraph colours: dashed line = still moving, solid white = locked, thick glowing = cuts
now. The Metronome's gap is the one cool-coloured mark an enemy makes, because it means "stand here".

The keepers: **The Warden**, a gate fortress with rotating rings
(radial bursts + minion rings), **The Hydra**, a three-necked hunter-cruiser
(telegraphed charges + spirals), **The Void
Heart**, the spired hive mothership and the overlord's mother (rotating spiral walls
+ summons). Destroyed crystals leave **shards** (XP) and **cores** (Workshop
currency). The galaxy backdrop moves through four sectors as each capital ship
falls: the Turquoise Whorl, the Garnet Nebula, the Amethyst Abyss and the
Gilded Throne. Their turquoise spiral, crimson ringed giant, violet black hole
and golden storm have distinct, dark colour palettes. Existing sector events
trigger a 2.2-second visual warp and arrival card; the renderer anticipates
forced boundaries (the next capital ship's arrival or 10:00) by 2.6 seconds. Spawning, bullets and simulation time do not
change. The title and results backdrop returns to the Turquoise Whorl.

### 5.6 Story and presentation

The script lives in `src/story/script.ts` (content only); `director.ts` decides
when lines play and `logbook.ts` unlocks log entries. Code ids (ships, enemies,
achievements) never change; only display text is themed.

| Where | What | Code |
| --- | --- | --- |
| First launch | **Opening crawl**: a paced fleet briefing over the attract mode; any key/tap skips it (after a short grace); replayable from the Ship's Log; static under reduced motion | `src/ui/crawl.ts` |
| In a run | **Comms panel**: the `StoryDirector`'s current line, with the speaker's portrait glyph and colour, name and role, a quick typewriter reveal and a timer bar. Story lines (sector arrivals, capital-ship sequences, Overtime) stand out, rare barks are standard, common barks are small and quiet. Dims to 30% while a threat or ship is underneath, never hides. Never takes pointer input. Setting **Crew chatter**: All / Important only / Off | `src/ui/comms.ts`, `src/story/runlink.ts` |
| Results | A game-over quip (rotation persisted in the save), or the capital ship's victory taunt when the run ended during a boss fight; newly unlocked log entries with a Read button | `src/ui/ui.ts` |
| Victory | The ending card ("The Light Holds"), then the Overtime choice; continuing plays the post-credits comms | `src/ui/ui.ts` |
| Title menu | **Ship's Log**: 14 entries that unlock across the meta arc (with hints and progress), unread badges, briefing replay, the cast and the vessel classes | `src/ui/ui.ts`, `src/story/logbook.ts` |

Pacing is the director's job. Everyday lines (level-ups, combos, milestones, surges,
elites, caches) are said on the spot after five seconds of quiet, or not at all, so nobody
comments on something that is long over. Lines about something special (signals, relics, a
rival overtaken) queue briefly, and story lines, a rescued wingmate among them, cut in. `StoryRunLink` feeds it from the
simulation each frame: events go through with their own `pid` (so co-op lines
resolve per pilot's captain), `sector`/`downed`/`revived` events become
signals, and it detects low-HP crossings per pilot and the boss crossing 50%.

**They remember you.** After the first run the grand tour of each sector makes way for something about the
player (words in `src/story/scenes.ts`, choice in `src/story/memory.ts`, facts in `save.story`: how the last run
ended, who won the last duel with each captain, scenes told).

- A launch opens with one short scene, each told once: a captain coming aboard with a new ship, a win, a near miss,
  a new wingmate on the wing, or what finished the last run, with a hint in it.
- With nothing to bring up, the next part of one of three running stories plays: *The Case of the Missing Mug*,
  *Getting on the List* (which pays off at the Warden's gate) and *Mabel's Big Day*. They take turns. Squads get
  these too; the Daily Run keeps its orders.
- Capital ships greet you as somebody who beat them, or whom they beat, and work through their lines before going
  back to the usual speech.
- A scene counts as told once its last line has been on screen, so switching the chatter off loses nothing. All of
  them can be read again under **Ship's Log → Overheard**.

The crew never blames or guilts: coming back after a week is met with a warm chair, not a lost streak.

**Lantern Week.** From 18 December to 2 January, by the player's own clock, the fleet is dressed for winter: snow
falls behind the arena, every pilot and every captain of the armada wears a bobble hat (over the crown, if need be),
caches come with a bow, lights hang over the title, and about every other run opens with a line about it. Looks
only: no quests, no prizes, no countdown, nothing to miss. Settings can keep it up all year or take it down for good
(`src/meta/winter.ts`, `src/render/winterfx.ts`). With reduced flashing the lights hold still.

### 5.7 Signals

Optional mid-run objectives (`SIGNALS`), dealt from a shuffled bag so every kind comes
up before one repeats. The channel stays quiet from 22 s before a capital ship until
it falls. A strip under the timer shows progress and time left, and an arrow at the
screen edge points to a target that is out of view.

| Signal | Objective | Reward |
| --- | --- | --- |
| Distress Beacon | reach the circle and hold it for 6.5 s while a wave closes in | Cache |
| Kill Order | destroy a number set from your recent kill rate within 20 s; it brings its own prey | 8 s of Overdrive, cores, a quarter of the ultimate meter |
| Meteor Shower | dodge marked strikes for 13 s; they hit aliens too | repairs and cores, doubled for a clean dodge |
| Slipstream | fly through six gates; each one buys time, speed and a dash | magnet, shards, cores |
| Loot Courier | shoot it down before it bolts | Cache, cores and shards (some just for hitting it) |
| Stranded Pod | dash through the crystal three times | a wingmate (see 5.11) and cores |

Signals run on their own seeded stream and never touch the spawn timeline. In co-op
several captains hold a beacon faster, and the courier's hull grows with the squad. The Stranded
Pod is not in the bag: it takes the first free slot after 1:45, once per run.

### 5.8 Routes

Four seconds after the last captain in the sky falls, two jump gates open on either side of the squad for
18 seconds (`src/game/routes.ts`). Each says what it pays and what it costs. The first pilot through decides
for everyone, gets a burst of speed, and the jump shoves the crowd back. The rules hold until the next captain
falls, so that fight is flown under them too. Ignoring both gates is a real answer and changes nothing.

| Route | Pays | Costs |
| --- | --- | --- |
| Rubble Belt | shards worth 40% more | a rock falls near a pilot every 1.4 s (it hits aliens too) |
| Rush Hour | 60% more score | 30% more aliens |
| Thin Ice | weapons deal 40% more | pilots take 40% more |
| Tailwind | pilots fly 25% faster | aliens fly 15% faster |
| Officers' Mess | twice the gold crates | twice the elites |
| Scrap Yard | cores count three times | alien hulls 25% tougher |
| Quiet Lane | 30% fewer aliens | 40% less score |
| Live Wire | ultimates charge 60% faster | alien shots 40% faster |

All eight come out of a shuffled bag before any repeats. Signals wait while the gates are open. Captains keep
their own hull and speed on every route. The Daily Run and Trials have no routes: there everyone meets the same
storm. Routes flown are listed on the results screen and collected in the Field Guide.

Bots flew every route from the first captain on: a strong one on Storm Level 6 wins 4–9 runs of 14 whichever it
takes (7 without one), and a new pilot 0–5 of 20 (3 without one). Rush Hour and Thin Ice are the risky pair.

### 5.9 Modules

The Workshop costs 11,239 cores in all, which a strong pilot earns in about ten runs. After that cores buy **modules**
(`content/modules.ts`, `meta/modules.ts`): parts from Gasket's back room that change how a run is flown instead of
only making it easier. The first bay opens at rank 5, the second at rank 9. A module is bought once, fits in any
bay, and applies to every pilot in normal and co-op runs. The Daily Run and Trials ignore them.

| Module | Cores | Gives | Takes |
| --- | --- | --- | --- |
| Grabby Beam | 1,200 | shards come from twice as far | you fly 5% slower |
| Spare Tank | 1,200 | one more dash | dashes refill 50% slower |
| Glass Canopy | 1,800 | weapons hit 40% harder | 35% less hull |
| Battering Ram | 1,800 | dashes hit three times as hard | weapons hit 10% softer |
| Drum Machine | 2,400 | combos last 2 seconds longer | 20% less hull |
| Salvage Licence | 2,400 | cores count 50% more | alien hulls 15% tougher |
| Big Breakfast | 3,200 | launch with three upgrades | shards worth 15% less |
| Loudspeaker | 3,200 | shards worth 15% more | aliens fly 15% faster |
| Loaded Dice | 4,400 | 10% extra critical chance | no rerolls, no jettisons |
| Stage Amp | 4,400 | ultimates charge 60% faster | weapons fire 10% slower |
| Two Big Guns | 6,000 | weapons hit 40% harder | room for only two of them |
| Lucky Shelf | 6,000 | launch with a cache to open | 15% less hull |

Percentages apply after the whole build. Bots flew each one: a strong one on Storm Level 6 wins 25–55% of its
runs whichever it carries (36% without, 16–36 runs each), and a rank 5 pilot on a normal run 8–17 of 20 (11 without).
Loaded Dice looks better in that table than it is, because the bot never misses a reroll.

### 5.10 Overlord Facetius

A minute into Overtime (11:00) the overlord arrives in person, once, having finished the poem he left to write
(`src/game/facetius.ts`, words in `content/verses.ts`). The first ordinary rematch waits until 13:00.

- **A reading.** Two lanes light up, A and B, and he stands between them. Every line of verse sweeps down over the
  whole width with one break in it. **Lines that rhyme break in the same lane**, so the rhyme scheme printed under
  him (ABAB, AABB, ABBA) is the flight plan. The next lane is lit, and each lane has its own note, so it can be flown by
  eye, by ear or by reading ahead. The stage follows the squad up and down: lines cannot be outrun and always
  land on the beat. Breaks are wider for bigger squads.
- **Heckling.** A dash through the words is a perfect dash and interrupts him. Two in one reading end it: he
  turns his back and **sulks** for 4.5 s, with no armour and taking 50% more. Hearing him out ends in applause, and
  the audience joins in.
- **Below half hull** he reads limericks: five lines, faster.
- Other aliens move at under half speed during a reading, and fewer arrive while he is on stage.
- **Rewards.** 100 cores, a log entry, two achievements, and his crown, which every pilot then wears (it can be taken off in Settings).

60,000 hull before run scaling. Of the bots who reached him, 8 of 12 rank 5 pilots, 11 of 13 strong ones and 3 of 5 pairs beat
him, usually in 40–60 seconds.

---

### 5.11 Wingmates

Eight friends are stuck in crystal pods somewhere in the storm (`content/mates.ts`, `game/mates.ts`,
`meta/mates.ts`, `story/mates.ts`). A pod turns up as a signal in every normal and co-op run, no earlier
than 1:45. **Dash through it three times** (one more per extra captain) and whoever is inside flies along for
the rest of the run, and can be picked in the Hangar for every run after that. A missed pod drifts off, costs
nothing and comes round once more after 4:15. The first rescue is always Crumb, the kitten, who stays aboard
unless you choose otherwise. After that it is anyone still missing, and once all eight are safe, a friend who
got stuck again and flies along as a guest: from then on most runs have two.

| Wingmate | Who | Helps by |
| --- | --- | --- |
| Crumb | a kitten in a fishbowl | fetching loot you flew past, every 6 / 5 / 4 s |
| Pip | cadet gunner | shooting at whoever is closest, 16 / 20 / 25 damage that grows with the run |
| Dot | retired repair drone | 6 / 8 / 10 HP when you are below 65%, every 22 / 18 / 14 s |
| Big Marge | tugboat captain | shoving a crowd of five or more back, every 9 / 7.5 / 6 s, no damage |
| Nana Purl | knits force fields | catching a shot about to hit you, every 7 / 6 / 5 s |
| Old Moss | prospector | digging up two cores every 48 / 40 / 32 s |
| DJ Halflight | pirate radio | saving a combo that is about to break, every 75 / 60 / 45 s |
| Kevin | a swarmling who changed sides | pointing out the toughest alien, which takes 20 / 28 / 36% more damage |

**Stars come from flying together**: the second after 25 minutes, the third after 80. Each one makes the wingmate
better and adds a line to their file. There is no rarity, no duplicates and nothing to buy, and time apart never
costs a star. They are small help on purpose, never a second gun: in 32 bot runs a weak pilot with Crumb reached
10:00 fourteen times instead of six, and a fair one 21 times instead of 19. The Daily Run and Trials fly without them.

### 5.12 Stray comets

From 1:00 a lump of old ice drifts past every 20 to 30 seconds, and every 11 to 16 while a captain holds the gate
(`COMET` in `content/comets.ts`, `game/comets.ts`). It belongs to nobody and hurts nobody. **Dash into it** and it is
yours:

- **It bowls.** A pilot keeps the swarm behind them, so a throw does not have to be aimed: the comet leaves along the
  dash, then bends round to the next hull it can see for 1.1 s and shatters. Every hull is a note up the scale. Ten or
  more with one comet is a **Strike**, twenty-five a **Perfect Game**.
- **It bounces off what it cannot break** (elites, haulers, domes, captains) and flies back to whoever threw it, with a
  ring closing in on it. Dash again and it goes back harder: +50% a hit, or 2% of a captain's hull times the hits so
  far. The fifth hit shatters it. A squadmate can take the return.
- The dash that throws one is given back, so a volley never leaves a pilot standing. A missed return cools down and
  drifts on for another try.
- No comets in Trials but Ten-Pin Alley, which hands out ten, one at a time. They draw from their own random stream, so
  nothing else in a run depends on them.

In bot runs a throw takes about 7 enemies, and one in three is a strike. New players' wins did not move (24% to 25%),
but the first captain falls more often (85% to 91%) and the median run lasts 7:45 instead of 6:29.

### 5.13 Weather

The sectors used to differ only in their backdrop. Now each one past the first gate has something of its own in the
sky (`content/weather.ts`, `game/weather.ts`, `render/weatherfx.ts`). Leaving it alone costs nothing. The Turquoise
Whorl stays clear: new pilots have enough to look at.

| Sector | Weather | What to do with it |
| --- | --- | --- |
| Garnet Nebula | **Gas clouds**, one every 13 to 18 s | Dash through one. It draws breath for 0.6 s, which takes every alien nearby along, then goes up, and lights the next cloud if that is close. Twelve or more in one cloud is a **Flashover** |
| Amethyst Abyss | **Sinkholes**, every 25 to 32 s, open for 9 s | Lead the swarm past: it swallows them, and throws back the rest as it closes. Skim within 150 px and out again for a burst of speed and a dash. The orange middle costs 12 hull |
| Gilded Throne | **Lightning**, every 6 to 8.5 s | A ring marks the place 2.3 s ahead. It hits aliens and never pilots; whoever stands in it carries the charge and throws sparks for 6 s |

- A cloud makes its own crowd. Aliens follow the pilot and not the gas, so a cloud that only burnt what was inside it
  killed nothing in bot runs.
- Weather waits while a captain holds the gate or the route gates are open. Trials fly under a clear sky.
- It draws from its own random stream, so the Daily Run has the same weather for everyone who flies it the same way.
- Colours follow the usual rules: a cool ring for "dash here" and "stand here", orange only for the part that hurts.

With weather, new pilots in bot runs win 28% (25% before) and two captains 31% (32% before).

### 5.14 Paw prints

A page in the Ship's Log holds nine riddles from the start (`src/meta/paws.ts`, `src/ui/paws.ts`). Each is about something
the game already allows and nobody would think to try, and most ask for the opposite of good play. What a print wanted
is only written down once it is found.

| Print | What it takes |
| --- | --- |
| Finally | pet Biscuit's card in the crew list five times |
| The One That Got Away | let a Loot Courier go |
| Loaf | hold still for 10 s, any time after 1:00 |
| Whiskers | three close shaves within 3 s |
| Not Your Roof | sit under a Parasol's dome for 3 s |
| Gravity Works | 45 aliens with one bomb |
| Ball of Yarn | hit one comet four times |
| A Cat Does Not Run | beat the first captain without a single dash |
| The Sunny Spot | catch lightning four times in one run |

- The Hangar shows a card marked "???" and how many prints are found. Nothing else names the ship: the crew list, the
  Vessels page and the Storm ladder leave it out until it is there.
- Prints only watch a run, they never change it. Trials do not count, a squad's do, and none of them can be missed for good.
- The Box is a different way to fly, not a stronger one. It dies easily and gets up at once, so it can afford the risks
  that pay. Over 40 bot runs per ship and skill it wins 88% to 95% against the Glimmer's 90%, using about four lives.

## 6. Balance targets

Bots at skill 0.6 with a rank 1 save, on seeds from 1000 up. One and two pilots were measured on 2026-12-25 with everything
in this document on board, three and four on 2026-12-24, before the card changes and the parades. A run is stopped at 660 s, so more than half of the runs ending there reads as "the ceiling".

| Squad | Median survival (s) | Warden killed | Reached 10:00 | Level at 1:00 | Warden fight (s) | Downs / revives |
|---|---|---|---|---|---|---|
| 1P | 660 (the ceiling) | 118/120 (98.3%) | 93/120 (77.5%) | 7 | not measured | 0 / 0 |
| 2P | 660 (the ceiling) | 60/60 (100%) | 41/60 (68.3%) | 7 | 58.6 | 2 / 1 |
| 3P | 598 | 47/48 (97.9%) | 24/48 (50.0%) | 6 | 62.0 | 4.5 / 3 |
| 4P | 660 (the ceiling) | 47/48 (97.9%) | 27/48 (56.3%) | 7 | 65.4 | 6.5 / 5 |

Before the card changes and the parades a lone bot reached 10:00 in 62.5% of 48 runs, and in 43.8% without Engine overboard. Read the solo row
as an upper bound: bots at this skill hardly ever miss the engine, people will. Squads do without it, because they revive
each other. All four rows are far above the first targets (Warden 40 to 75%): the first captain is now a
door and not a wall, and the difficulty that stays lives in the Storm Levels. The original table and its acceptance
gaps are in [task 4 verification](verification/04-verify-and-ship.md).

| Performance target | Measured result |
|---|---|
| 1080p 400-enemy storm, all layers: ≤7 ms mean / 14 ms p95 JS | 30.246 / 44.4 ms on a loaded SwiftShader host: fails; texture upload dominates |
| Same storm, plain 2D: ≤7 ms mean | 2.953 ms mean / 3.9 ms p95: passes |
| Background ≤2 ms; grid ≤1 ms | 0.106 / 0.214 ms mean: passes |
| Midrange laptop and Steam Deck hardware | Not done; software-renderer timings do not establish hardware FPS |

See [task 4 verification](verification/04-verify-and-ship.md) for all layers, the final co-op recheck, heap growth, host load, and known readability findings.

**Storm Levels**, veteran bot (rank 10, Workshop at 3/3/3/2/3), 48 runs per level on seeds 5000 to 5047, so give or
take 7 points: level 0 wins 98%, 3 wins 100%, 6 wins 71%, 8 wins 60%, 10 wins 40%.

### Lessons from tuning

- **Rules alone made a flat ladder.** With only the named rules the bot still won 60% at level
  10, because strong builds absorb any single twist. A steady hull and damage step under the
  rules gave it a slope. At 6% per level the top was over by 3:00, hence 4.5%. Many new toys and a second chance
  later the ladder had gone flat again (levels 6 and 8 won 83% and 77%), and 6.5% gives it back its slope.
- **A head start belongs late.** Level 9 first moved the spawn clock from second one and most
  runs died to the first captain. Building it up over five minutes lifted wins from 0 to 42%.
- **The cap binds in large squads.** More spawn budget does little once the live-enemy cap is full. Ordinary HP and boss HP are the useful difficulty controls; fight duration guards against a spongy Warden. Small multiplier changes can change targeting, drops and upgrades, so compare matched seeds and confirm on a second seed block. Bots revive more reliably than many human squads; real 3–4-player playtesting remains required.
- **Cheap enemies starved expensive ones.** The first director spent its budget
  on whatever it rolled, so brutes and shooters almost never spawned. It now
  commits to the next enemy and saves up for it, so the mix follows the weights.
- **Shards dropped out of reach.** Enemies died at the screen edge, so a new
  player was still level 1 after ten kills. A shorter Pulse Blaster lock-on
  range and an opening wave close to the player fixed the first ten seconds.
- **Pure-passive offers stalled builds.** Each offer now includes at least
  one weapon card when one is available, which smooths the power curve.
- **The Warden was a cliff.** Survival clustered within 30 s of 3:00, so its
  bullets became slower and lighter, and damage scaling was eased.
- **The Hydra was one too.** 26 of 54 bot newcomers who met it were lost within 40 s, 20 of them rammed. Setting
  its aim just before each charge took new pilots from 30% to 43% reaching 10:00 (120 runs) and the median run from
  6:29 to 9:26, with upgraded saves unmoved (85% to 87%). A cliff in the survival times is worth a look at what kills.
- **How a first run really ends.** The bots above react at once. With human reflexes (they see everything 0.2 to 0.4 s late
  and change their mind five times a second or less) a first run ends at a median of 5:01 to 5:28 for a novice, about 6:10 for a
  casual player and 7:25 to 8:02 for a practised one: past the first captain, short of the light, and most often at a
  captain, who then keeps the bell. Between one in sixty and one in six reach 10:00.
- **Not every lump is a bug.** A third of those pilots who meet the Hydra in good health are gone within 25 s. Opening with its
  spiral and ramming a third softer looked like the cure over 60 storms (8 of 19 down to 5) and did nothing over the next 180
  (20 of 68 against 18), so the Hydra stayed as it was.
- **Bots are too good at a chase.** The first draft of Engine overboard (470 units, 4.5 s) was caught by every bot
  with half the time left, and took clumsy ones from 37% to 83% reaching 10:00. They now react late, dash late and
  wobble by skill, and the throw is longer and the clock shorter: four in five defeats are caught, typically with half
  a second to spare. At 15% hull most caught runs were over again within 20 seconds, which made the catch feel like a
  waste; from 30% on it is a second wind.
- **Every new toy is power.** Ultimates, signals, jackpots and evened-out weapons took
  bot newcomers from 58% to 92% Warden wins. Steeper hulls brought 48 runs back to 73%,
  23% reaching 10:00 and a 7:45 median; squads got their own steeper row.
- **Auto-aim beats facing.** The lance fired where the ship was heading, which for a
  fleeing player is away from everything. It now aims at the nearest enemy.
- **Small samples lie.** An 8-run batch suggested a 4:40 median; 16 runs
  showed 9:00, because surviving the Warden snowballs. Late enemy HP now
  grows faster (`(t/220)^2.4`) so 10:00 needs meta progression or real skill.
  Because outcomes are bimodal, the Warden win rate is tracked instead of
  the median.

Difficulty curve: the spawn budget is `1.2 + 0.03t + 0.45(t/60)²` threat points per
second; enemy HP scales by `1 + t/75 + (t/180)^2.5`, thickens by up to 80% more between 5:30 and 10:00
to keep up with refits, and doubles every 100 s in Overtime
(an uncapped build once outgrew it for good, so the run never ended). From 15:00 on, hits double every three
minutes too: a ship that killed fast enough could repair itself for ever (one recorded run was still flying after 41 minutes). Player power grows faster than
that early (to create the power fantasy) and slower late (to create tension
toward 10:00).

---

## 7. Feel and feedback spec

| Event | Visual | Audio |
| --- | --- | --- |
| Arena grid | spring-mesh lattice: kills ripple it, capital-ship deaths and bombs send one front, wells funnel it, dashes leave a wake; faint and cool in every sector, dims in busy fights | none |
| Enemy hit | white flash 60 ms, knockback, damage number | soft tick (rate-limited) |
| Kill | hull fragments flash hot, then cool into dim debris below enemies; score popups gated by crowd density | pop, random pitch |
| Shard pickup | XP bar pulse | chime rising through a pentatonic scale |
| Level-up | time freeze, radial burst, cards stagger in | rising arpeggio |
| Combo tier | big call-out "×3" | whoosh + chord |
| Dash | vessel afterimages, engine flames and exhaust ribbon | whoosh |
| Perfect dash | 0.3 s slow-mo, ring, "PERFECT" | bright chime |
| Ultimate ready / fired | gold orbiting arcs and HUD ring; name call-out, one shockwave, a per-ship field (steady with reduced flashing) | rising triad / deep hit plus a per-ship signature |
| Elite twist | icon over the hull and one tell each: hex shell, orange ticks, magenta aura, gold vortex; steady with reduced flashing | shield: glassy crack; escort: falling horn |
| Jackpot / resonance | JACKPOT ×2 or ×3 title and confetti / named call-out in violet with what the pair does | reels then bells / slow open chord |
| Marked blast | orange circle that fills as the fuse runs down; meteors streak in from the upper left | thud, louder for a Volatile elite |
| Signal starts / step / ends | name call-out, HUD strip, edge arrow; gate count; "SIGNAL ANSWERED" with confetti, or a small "SIGNAL LOST" | radio pips / rising note per gate / fanfare or a falling note |
| Player hurt | solo red edge; co-op panel and ship HP arc, smaller screen flash; shake, brief colour fringe with enhanced graphics | crunch |
| Captain down (co-op) | ghost hull, dashed revive circle, marked P# DOWN callout and panel; screen-reader announcement | three falling notes over a thud |
| Revived | coloured ring, marked P# BACK IN THE FIGHT, reviving captain credited; screen-reader announcement | the same notes climbing back |
| Last captain standing | LAST CAPTAIN STANDING, marked captain, halo and panel border; steady with reduced flashing | three slow heartbeats |
| Captain comes in | the run holds its breath, the arena goes dark, the captain lands and its name slams across (Entrances, below) | a long fall, a thud, then the siren |
| Evolution / fusion | the run holds its breath while two parts wind in; shock wave, name in gold (§5.4) | two notes slide into one, then the song starts over |
| Cache | cards face down, turned over one by one | a card flick each, on a note as good as the card |
| Crowded screen | at most three call-outs (two on phones), warnings push applause out; our own bolts dim to 55% past 20 on screen; the dark pocket under the hull deepens; toasts wait until the upgrade is picked. Blasts, rings and burning ground share a budget of light instead of adding up to white, and beams start off the hull. A reward that keeps coming (PERFECT, MAGNET, BOMB, SHIELD, CACHE, combo rewards) is a call-out once, then a word over the ship until it has been away for 45 s | the crew comments on everyday rewards at most once in 90 to 120 s, and leaves 8 s of silence after a line |
| Boss death | hit-stop, slow-mo, huge burst; two refracting shockwaves, bloom surge and lens streaks with enhanced graphics | boom + fanfare |
| Sector change | spool, tunnel, soft punch and arrival; sector card stays clear of boss callouts | rising warp tone, arrival boom |
| Death | 1 s slow-mo, ship shatters | descending tone |
| The last ten seconds | the number on the floor of the arena, brighter every second (steady with reduced flashing) | a tick per second, higher for the last three, over a rising wind |
| 10:00 | the light rolls out from the ship and takes the swarm; THE LIGHT HOLDS, confetti, bloom | a bright chord, then the brass |
| New best | gold stamp, confetti | fanfare |

**Music** is procedural (WebAudio) and answers the run. `src/audio/score.ts` writes it as plain data that tests can
read, `src/audio/music.ts` plays it.

- Every sector has a song of its own, from 118 to 128 beats a minute. Captains get darker chords, the Metronome a waltz
  whose bar is exactly its own beat, and the Overlord a harpsichord.
- **The combo hires the band.** Bass, pad and drums start alone. The full run of the arpeggio joins at ×2, open hats at
  ×3, the tune at ×4, the tune all the way through at ×5, chords off the beat at ×6 and a second voice at ×8. Losing a
  combo of 40 or more dims everything for a moment.
- With the tune playing, every sixteen bars end in a build-up without bass or kick, and land together. An ultimate
  is a drop: a breath of silence, then the song from the top.
- A kill plays the next note of the current chord, on the next sixteenth, so a good streak climbs. Outside a captain's
  fight everything is in A minor, and so are the pickup, combo and level-up jingles.
- While the player picks a card or pauses, the band goes on under water.

Reduced flashing also freezes decorative galaxy motion and limits the warp
punch to 0.09 alpha. Screen shake 0 disables warp shake. Warp and card clocks
freeze under pause, level-up and victory dialogs, but continue through hitstop.

**Danger marks.** Warm colours are the enemy's and cool ones are yours, which says nothing to one man in twelve: with red-green colour
blindness a hot red shot is a small pale dot, just like a star, a shard or your own missile. *Settings → Danger marks* (off at first, kept per
captain) gives danger a shape of its own instead (`src/render/marksfx.ts`): a yellow ring with a dark heart on every alien shot, and black
and yellow hazard tape along beams, charge lanes, blasts, the middle of a sinkhole and Facetius' lines. Yellow on black is the strongest
pair for every kind of eye, nothing else in the game is striped, and it is drawn after the bloom, so nothing outshines it. Whoever loses one of their
first eight runs to a shot, a beam or a blast reads about it on the results screen. Anything new that hurts belongs in there too.

**Smooth on any screen.** The simulation takes sixty steps a second, but a picture can fall anywhere in between: on
every other frame of a 120 Hz screen, and on most frames in slow motion. `src/game/between.ts` notes where
everything was one tick ago; the app shows the world part of the way from there to now and puts it back bit for bit, so the
simulation never notices (`tests/between.test.ts`). What it did to the ship's movement from one picture to the next, flying
straight at full speed (`e2e/smooth.spec.ts`):

| Screen | Pictures in which nothing moved, before | Now |
| --- | --- | --- |
| 60 Hz | 0% | 0% |
| 90 Hz | 33% | 0% |
| 120 Hz | 50% | 0% |
| 144 Hz | 59% | 0% |
| 60 Hz, a perfect dash's slow motion | 70% | 0% |

The price is that the picture is up to one tick (17 ms) behind. On a 60 Hz screen the loop settles so that it is
about 2 ms, and one tick falls on every picture, never two or none. Highlights and the postcard camera do the same.

**How loud it is** was measured, not guessed: `e2e/sound.spec.ts` renders the real engine without a speaker and
checks the numbers (loudness in LUFS, at the volumes a new player starts with).

- Menu and quiet songs sit around -26, the full band around -22, the heaviest fight around -18. Nothing clips: a limiter
  sits behind everything.
- **The crowd.** Shots, hits, kills, pickups and small blasts share one compressed channel. A single shot is lifted
  by it, and seven hundred a second are held down, so the end of a run is not a wall of noise.
- **What has to be heard makes room for itself.** A hit on the hull, a lost shield, an ultimate, a level or a captain's
  arrival (`CUES` in `src/audio/audio.ts`) pushes the crowd back for a fifth of a second up to two seconds. Losing hull in the
  busiest second of a run stands about 10 dB above it; before, it was drowned by 7.

**Vibration** (`src/core/haptics.ts`, a slider in the settings) goes to whatever a pilot is holding: the phone, or
their own gamepad in co-op. It marks what a pilot does, takes or must not miss: dashes, perfect dashes, comets, hits,
ultimates, a captain's arrival and end, and the Metronome's heavy beat. Kills and pickups never vibrate, only the
strongest thump of a moment plays, and it never adds up to a steady buzz. Old saves with screen shake at 0 start with
it off.

Reduced flashing also keeps nav lights and invulnerability alpha steady, softens
hit tints, dims shatter flashes and caps large blast discs at 0.15 alpha.
Enemy plasma draws above ships and effects. Downed co-op pilots retain a dim
grey-violet hull without engines, lights, shields or dash afterimages.

---

### The light holds

Ten minutes used to end with a box over a full fight. Now they end with the thing the crew has been promising all along
(`DAWN` in `src/game/dawn.ts`, `src/render/dawnfx.ts`): at 9:30 a word from the crew and a call-out, from 9:50 the seconds
stand on the floor of the arena, and at 10:00 the beacon's light rolls out from the ships for 2.2 seconds.

- **What it takes along:** every alien but the captains, their shots, and the sting of whatever was about to go off. Nobody can
  be hurt in it, a captain who was down gets up, an engine that was still out there comes home, and everything on the floor
  flies to the ship. Level-ups and the way to the last sector wait until it has settled. Then the victory screen asks the
  old question: Overtime, or home?
- **It is part of the simulation**, so highlights, ghosts, dares and *Finish later* all have it, and it is the same light every
  time. A Coffee Break has it at 4:00. Captains' Row has its own bow; Trials and party games have neither.
- **It is nobody's feat.** The aliens it takes count as downed and pay as ever, but never make the highlights' "most at once".

### Entrances

A capital ship used to drift in from the side under the word WARNING. Now it is the event the last three minutes led up to
(`ENTRANCE` in `content/enemies.ts`, `src/render/entrance.ts`): the run stands still for 1.15 s, everything but the ships goes dark,
the camera leans over and closer, the captain comes down from above, and its name slams across the screen with its title and
the score between the two of you (*FIRST MEETING*, *HEAD TO HEAD 4 : 2*, *HAS YOUR BELL*). Its hull bar fills as it lands.
Half a second of slow motion gives the camera time to go home.

- **Nobody is held up.** The clock stands still, so it costs no time against a best or a ghost, and from 0.65 s on a dash
  cuts the rest short and still counts as a dash. An earlier press waits, because everybody is hammering on dash at 3:00.
- **The ship stays in the picture.** The camera goes 60% of the way. The card takes the half of the screen the captain is not
  in and is gone 0.45 s after the run moves again. Two captains at once get two cards from opposite sides, and no close-up.
- **It has the stage.** Tips, the crew and the sector card wait until it is over.
- Pictures only: the rules of a run know nothing about it, and the golden runs did not change.

## 8. Controls

| Action | Keyboard / mouse | Gamepad | Touch |
| --- | --- | --- | --- |
| Move | WASD / arrows | left stick / d-pad | drag anywhere (floating stick) |
| Dash | Space / Shift / right-click | A / RB | dash button, a second finger, or with one thumb: lift it and flick (that way) or tap (straight on) |
| Ultimate | Q / E / F / middle-click (co-op: Q or F, and /) | Y / X | gold ring above DASH |
| Pause | Esc / P | Start | ⏸ button |
| Pick card | 1 / 2 / 3, arrows + Enter, click | d-pad + A | tap |
| Reroll | R | X | tap |

**Every hand.** A phone needs one thumb: a finger that is off the glass again within 0.22 s was not there to steer and dashes instead
(`tapped` in `src/core/touch.ts`), so nobody has to reach for the button. *Buttons on the left* puts DASH and the gold ring under the
other thumb. On a keyboard, each of the six solo actions can have one more key of the captain's own (`src/core/keys.ts`), which then does
nothing else; the usual keys stay, pausing cannot be given away, and hints name the captain's keys. Letters are shown as this keyboard
prints them where the browser knows (a French one says ZQSD). All of it belongs to the captain and moves with them.

**Co-op (local, 1 screen, 2–4 captains).** Solo merges every device into P1; in co-op each pilot owns one device (`src/core/bindings.ts`). Touch is solo-only, so the title's Co-op button is hidden on touch-only devices unless a gamepad is connected.

| Action | kbA (left hand) | kbB (right hand) | Gamepad *n* |
| --- | --- | --- | --- |
| Move | WASD (mouse steers kbA too) | arrows | left stick / d-pad |
| Dash | Space / LeftShift | RightShift / Numpad0 (RightCtrl in the desktop build only) | A / LB / RB / LT / RT |
| Lobby join · ready | Space or E | Enter | A |
| Lobby ship ◀ ▶ · leave | A / D · Q | ← / → · Backspace | d-pad · B |
| Lobby 10:00 / 4:00 | R | Delete | X |
| Level-up choose · take · direct · reroll | A / D · E · 1 2 3 · R | ← / → · Enter · Num1–3 · Backspace | d-pad · A · — · X |
| Pause (anyone) | Esc / P | Esc / P | Start |

Enter is never a dash key, so no pilot's dash key can confirm a card (anti-mash); the 350 ms grace restarts for every picker. RightCtrl is opt-in because in a browser RightCtrl+W closes the tab. Every game key is `preventDefault`ed during co-op play.

---

## 9. Technical architecture

- **TypeScript + Vite**, no runtime dependencies in the web client; Electron and
  Steamworks are desktop-only.
- **WarpGrid:** render-only spring mesh, fixed 60/30 Hz, typed arrays, budgeted
  kicks and travelling fronts; never touches the simulation. Co-op reserves the
  maximum zoom view with at most 1,800 points. Post-FX quality controls its rate
  and optional 2D halo; reduced flashing removes flare and beat brightening.
- **Fixed-timestep simulation (60 Hz)** in `src/game/` that has no DOM or
  canvas access, so it runs headless in tests and the balance simulator.
- **Deterministic math** (`src/core/dmath.ts`): the simulation uses fdlibm-based
  replacements built from exactly specified operations instead of approximated
  `Math` functions (`sin`, `cos`, `atan2`, `exp`, `pow`, `hypot`, etc.) or `**`.
  A seed and input sequence therefore compute identical bits across CPUs, OSes
  and browsers. `tests/determinism.guard.test.ts` enforces the boundary with
  static scanning and runtime traps. CI checks Windows/Linux x64 and macOS arm64;
  Firefox and Safari have not been exercised in CI.
- The simulation emits **events** (kill, hit, levelup…) that the renderer and
  audio consume, which keeps feedback separate from game rules.
- **Seeded RNG streams** (spawns, loot) so the Daily Run is the same for
  everyone on a given day.
- **Spatial hash grid** rebuilt each tick (counting sort into typed arrays)
  for collisions with hundreds of entities.
- **Canvas 2D renderer** with baked vessel sprites, additive particles and a
  structure-of-arrays shard pool capped at 1,400 pieces. Debris density and life
  decrease in large kill storms. Shared drawing helpers keep menu and in-run
  vessels consistent; glow and cost hooks allow later post-processing.
- **Galaxy backdrops** generate in an inline worker, with a budgeted main-thread
  fallback. Only the current and prewarmed next sector remain cached; repeated
  tiles cover co-op zoom-out without changing the simulation.
- **Co-op camera:** one shared world/screen transform follows the team and applies
  simulation zoom. Screen-space pilot marks and revive feedback sit above post-FX;
  input and comms projection use the same camera without cosmetic shake.
- **DOM overlay** for menus (crisp text, accessible focus, keyboard nav),
  the in-run comms panel and the opening crawl.
- **WebGL2 post-processing** uploads an offscreen world canvas; the native-resolution
  HUD, damage numbers, callouts and sector cards stay on the input canvas above it.
  Near-white cores bloom while saturated crystal facets retain their shape. An
  automatic ladder reduces quality from q3 through q0, then world resolution to
  0.75, then uses plain 2D. Context loss and the Enhanced graphics toggle also use
  the 2D path. Sprite glow is 0.15 under bloom and 1 in 2D.
- **Flash limits:** galaxy punch scale is 0.6 under post-processing, 1 in 2D.
  Punch plus whole-screen flash is capped at 0.35 / 0.45 respectively, or 0.15
  with reduced flashing. Reduced flashing disables aberration, surges, streaks
  and wavefront brightening and softens refraction; shake 0 disables screen
  warping. The shared minor-wave budget is three per second, burst three, with
  at most eight live waves; major deaths and bombs always receive a slot.
- **Story layer** (`src/story/`): a deterministic `StoryDirector` on its own
  cosmetic RNG stream turns simulation events into paced comms lines; it never
  affects the simulation.

- **Versioned save** with migration, guarded by try/catch. It goes through the
  platform layer (`src/platform/`): localStorage in the browser; on desktop
  also an atomic JSON file that Steam Auto-Cloud syncs (the file wins at boot).
- **Platform layer** (`src/platform/`): one interface for the web and the
  Electron/Steam build. The game reports achievements, rich presence (menus,
  shipyard, run with sector and clock, boss fight, victory, Overtime, results)
  and run ends to it; everything is a no-op in the browser. The desktop build
  adds "Quit to desktop" on the title screen and a Fullscreen setting.
- **Bundled fonts** (Tektur, Chakra Petch, Kode Mono; latin WOFF2, SIL OFL):
  no third-party requests, and the desktop and single-file builds work offline.

### Evolution planning (task 6a)

Upgrade cards explain an offered weapon's evolution using the content table's
name, description, current level and partner passive. A collapsible evolution
guide on upgrades and solo pause lists all owned weapons, requirements, eligible
and completed states, and full-passive-slot blockers. Solo players may pin one
goal for the current run. It changes neither offers nor RNG and resets on a new
run. Co-op upgrade guidance uses the current picking pilot and their controller;
pinning is solo-only. Combat HUD and simulation remain unchanged.

### Results and next-run planning (task 6b)

Results lead with outcome and an explicit retry mode. The rest comes in the order
of how much it makes somebody want to fly again: new ships first, with a picture
and *Fly it now* (`src/ui/news.ts`), then the bell, the highlights, a new wingmate
and the other news, the Fleet Board, the numbers, and at the end the final solo
build with one next-run goal, missions and achievements. Everything is said in one
place only. An unfinished pinned evolution takes priority;
otherwise an active mission shows real best-run or cumulative progress. Builds
start fresh and the guide never promises a particular random offer. Change Ship
opens the hangar with an explicitly normal solo launch; Daily retry remains
Daily and co-op retains its existing roster flow. Results keep the 900ms grace
period and run settlement is guarded against repeated calls.

Lethal-hit text comes from the final damaging collision: named enemy contact or
a hostile projectile. Projectile shooter identity is not tracked. Co-op names
the last pilot lost; shield breaks and self-revives do not count as defeat.
Victory and retreat omit the panel, and unknown sources are labelled unavailable.
Boss dialogue remains story flavour, separate from damage attribution. Weather
(a sinkhole's middle) and blasts are named like any other cause.

### Optional intercepted transmission (task 6d prototype)

One fragment unlocks after a normal solo defeat or victory, including Nightmare;
retreat, Daily and co-op do not earn it. Results and the title offer an optional
six-letter clue puzzle. Combat never opens it and has no letter pickups or
puzzle-dependent upgrades. The player can retry immediately or return later.
Touch tiles, letter keys, Undo/Clear, a hint and immediate reveal all work without
a timer. Solving restores one original Relay Seven message and grants no cores,
power, achievements or other gameplay rewards. This is a prototype, not a campaign.

The additive optional `transmission` save block stores the draft, hint usage and
solved/revealed states. Older saves receive locked defaults without changing the
save key/version or other progress. Results can be revisited without reapplying
run rewards. See `docs/PLAYTEST.md` for the action-only versus optional-puzzle
comparison and physical-phone acceptance plan; no player outcomes are claimed.

### Solo phone presentation

On a coarse primary pointer with a short viewport side at most 600 CSS pixels,
the renderer uses a phone budget. It retains every enemy and hostile bullet,
the original ship art and q3 shader pipeline (12 normal / 15 surge GL draws).
The world buffer targets at most 1.25 pixels per CSS pixel under post-FX;
the HUD/output retain the existing device-pixel ratio cap of 2. This budget does
not overwrite saved graphics settings, and the auto-quality ladder can still
reduce effects further. Plain 2D keeps native world resolution.

Phone hit feedback keeps coloured hulls instead of solid white flashes. Dark
bullet separation and a stronger pilot shadow/locator preserve silhouettes.
Decorative particles use 45% density (27% with reduced flashing), shards at most
half density, and the decorative grid integrates at 30 Hz. The game simulation
still runs at 60 Hz. In solo, decorative particles and floating numbers clear the
immediate pilot area; compact numbers are spatially spaced and limited to 24.
At most two callouts are displayed, prioritizing boss and survival warnings.
Portrait score/combo information sits below the timer; status text gets a dark
gradient behind it. Co-op rules, balance and deterministic RNG are unchanged.

The floating stick radius is 52 CSS pixels with an 18% radial dead zone and
continuous strength above it. DASH is 76 CSS pixels across and respects the
safe area of its side. A second finger can dash while steering; cancellation,
blur and rotation clear queued touch actions. Physical-phone comfort, thermal
behaviour and sustained frame rate remain player/device acceptance gates.
