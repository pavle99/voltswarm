# Voltswarm

A neon survivors-like for the browser. One arena, one run of up to 10 minutes. Move, let your weapons fire, pick upgrades, and destroy the boss that arrives at 9:00 (two of them at [Threat 10](#two-bosses)). If it is still standing at 10:00, the arena overloads and you lose. [Early Boss](#modifiers) moves both two minutes up.

## Run it

Needs Node 24.11+ and pnpm.

```bash
pnpm install
```

```bash
pnpm dev
```

Then open http://localhost:5173.

For the optimized build, run `pnpm build`, then `pnpm start`. `dist/` is static and uses relative paths, so any web server can host it from any folder. It has to be served over HTTP: opening `index.html` as a file won't work.

| Script              | What it does                                    |
| ------------------- | ----------------------------------------------- |
| `pnpm dev`          | dev server                                      |
| `pnpm typecheck`    | typecheck the game and the tests                |
| `pnpm test`         | tests with Vitest                               |
| `pnpm test:watch`   | rerun tests as files change                     |
| `pnpm lint:check`   | lint with oxlint, type-aware                    |
| `pnpm lint:fix`     | apply safe lint fixes                           |
| `pnpm format:check` | check formatting with oxfmt                     |
| `pnpm format:fix`   | format with oxfmt                               |
| `pnpm fallow`       | dead code, duplication and complexity           |
| `pnpm check`        | typecheck, lint, format, fallow and tests       |
| `pnpm build`        | typecheck, then production build into `dist/`   |
| `pnpm start`        | serve the production build                      |
| `pnpm release`      | check, then tag the version ([more](#releases)) |

## Controls

| Key                 | Action                                                         |
| ------------------- | -------------------------------------------------------------- |
| WASD / arrows       | move                                                           |
| Space               | dash, blink or leap                                            |
| 1 / 2 / 3 or click  | pick an upgrade                                                |
| R / B / C           | at level-up: reroll the cards / banish one / lock one          |
| E or the HUD badge  | open the level-ups that wait, with that setting on             |
| Tab                 | show or hide your current stats                                |
| Esc / P             | pause                                                          |
| T                   | damage panel on/off                                            |
| G                   | build icons on/off                                             |
| F or the HUD button | game speed: 1×, 2×, 3×, 5×                                     |
| M                   | mute                                                           |
| K                   | screen shake and hit stop on/off                               |
| N                   | damage numbers on/off                                          |
| H                   | health bars on tough enemies on/off                            |
| L                   | flashing on/off                                                |
| F3                  | debug panel: FPS, sim time, entity counts, seed                |
| F4                  | spawn 2,000 enemies (also makes you invulnerable for that run) |
| F6                  | debug: drop one of each pickup around you                      |

Music and effects have their own volume sliders on the start and pause screens (Tab to reach one, arrow keys to adjust). M mutes everything.

## Impact and readability

- **Hit stop:** destroying an elite, setting off Overload, pushing the boss below half health and destroying it freeze the game for a split second. Minor freezes are at least 2.5 s apart. It follows the screen shake setting (K), and the sim never sees it, so seeds and saves are unaffected.
- **The boss** is announced by a warning just before 9:00, then arrives with a name card, and the camera leans towards it (also off with screen shake).
- **Telegraphs and enemy shots** are drawn above your own effects and damage numbers, and those effects dim when the screen is crowded or the boss is attacking.
- **Your ship** is drawn above the swarm and the numbers on a dark backing. Sparks, flashes and damage numbers are fainter around it.
- **Damage numbers** add up: hits close in time and place show as one total, with single, double and triple [critical hits](#critical-hits) totalled separately. Around the ship they merge over a wider area.
- **Models:** each ship has its own hull and engine trail. Enemies move in their own way (darts stretch into a lunge, spitters open their jaws before a shot) and break into pieces of themselves. The Rift and the Foundry draw their own common enemies: torn, organic ones on the first and riveted, machined ones on the second. With more than 900 enemies alive, only elites keep separate moving parts and nothing breaks into pieces.

## Screens

- **Start screen:** **Continue** (when a run is saved) and **New run**, one click each. Under them, a line saying what New run will start, with its score multiplier. Then **Run setup**, **Daily run**, **Workshop**, **Achievements**, **History** and **How to play**, the settings, and at the bottom the version, which opens **What's new**.
- **Run setup:** stage, ship, weapon, boss, threat level, modifiers and seed, with its own **Start**. The picks also apply to **New run**.
- **How to play:** the controls and the pickups.
- **What's new:** what each version brought, newest first. It opens at the oldest version you haven't seen, with the newer ones above it. A dot on the start screen marks unread notes. A new player starts with none.

Esc, **Back** or a click outside the panel returns to the start screen.

**End of a run.** A lost run, and an endless run that ended, say first what destroyed you, then list the last three hits, newest first: what each was, how much damage it did and how long before the end. A shrine's price counts as a hit. A run that runs out of time at 10:00 says the arena overloaded.

## HUD

XP along the top; the timer and boss bar top centre; kills and game speed top right, with the [damage panel](#damage-panel) under them; [waiting level-ups](#opening-level-ups-yourself) top left. A soft shade behind the timer and the kill count keeps them readable over the swarm and its damage numbers. Health and the ship ability sit under your ship. An arc around it shows Wisp's veil or Bastion's quake. Hover a weapon there (or Tab to it), in a run, on a card choice, at a chest or while paused (in a window at least 1360px wide; narrower, the pause screen's Weapons tab has the same), for its level or evolved form, damage, mods, and where its bonus damage came from: level-up cards, caches and automatic Amplifies (a run saved before 0.17 shows the part it can't tell apart as "earlier"). Bottom left shows your build as icons: weapons with a level bar (a blinking gold dot when ready to evolve, a star once evolved), then passives with their level (✓ when maxed) and Mythics. **G** or the settings hide these icons and bring them back, in a run too; they are on to begin with, and the pause screen lists the build either way. Faint outlines are the slots still empty. Every Mythic keeps its slot: three for the levels that bring one, then the [shrine's](#map-events), red while it is empty. Orange marks on a weapon are its mods. An Amplify given without stopping the game shows as a note just under your ship, for the same time at every game speed, and so does what a [cache](#the-game) gave without a screen. [Stats from the choice of three](#choice-of-three) get a row of their own once you have one, with how many of each. In the Workshop each rank can be refunded on its own, or all at once. Health is shown as current/max under your ship, with any [shield](#shield) after it. Hover any of them to see what it does and what each level gave, coloured by rarity. The HUD grows with the window, up to 4K.

The pause screen is split into Weapons, Upgrades, Evolutions, Stats (with the run's seed, threat and modifiers) and Settings (click, or press 1 to 5).

A card for a new weapon or passive says which slot it would take. On level-up, ← and → move between the cards and Space or Enter takes one. Number keys still work.

### Damage panel

Under the speed button: the run's total damage, what the whole ship does a second right now, and the six biggest sources by total, with the same two numbers and a bar for their share, measured against the biggest. Everything that does damage counts, such as Mythics, Overload, the ship's trait and the Foundry's floor. Whatever is left goes into **Other**. Damage per second covers the last 5 seconds of game time, so the game speed doesn't change it, and it starts again from nothing when a saved run is continued. The numbers change four times a second, the order once.

**T** or the settings switch it off and on, also while level-up cards are open. It is on to begin with. With the Tab card open it moves to the left side, under the XP bar, with the badge for waiting level-ups under it. Beside four cards in a window under 1440px wide it drops the names.

A weapon's hover card has the same numbers for that weapon. The pause and end screens show the total and the run's average above the list of sources.

## Ship abilities

**Space** uses your ship's ability. Spark dashes in the direction you're moving (or facing) and can't be hurt for an instant. Wisp blinks straight there, leaving an afterimage. Bastion leaps over the swarm, untouchable in the air, and lands in a shockwave that damages and throws back enemies. Mirage dashes a short way and leaves a [decoy](#mirages-decoy) behind. The HUD shows when it's ready again, and the Workshop's Reflex upgrade shortens the cooldown.

Each ship also has a trait of its own, always on. Its ship card in **Run setup** and the pause screen say which.

| Ship    | Trait      | What it does                                                                                                                                         |
| ------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Spark   | Jumpstart  | dashing through enemies zaps each one once, and each zap takes a little off the dash cooldown, up to a limit per dash                                |
| Wisp    | Slip Veil  | enemies, the boss and shots that come close and leave without hitting you fill a veil. A full one takes the next hit and keeps you safe for a second |
| Bastion | Quake      | enemies crowding around you fill a gauge, elites and the boss faster, and so does landing a slam on them. Full, it sends out a shockwave             |
| Mirage  | Afterimage | a hit that costs health throws a decoy toward where enemies press hardest, at most every 12 seconds. Standing still, you still get it                |

The veil, the quake and the afterimage show how far they are as an arc around the ship, and Bastion's also draws the ground that counts as crowded. A full veil doubles the arc. The quake and the zap grow with damage bonuses from Glass Reactor, Siege Core and the like, but can't crit.

### Mirage's decoy

A decoy is a see-through copy of the ship inside a ring that runs out. For 2.5 seconds, common enemies close to it go for it instead of you: they walk and lunge at it, shoot at it, blink next to it and wire to it. Then it explodes, damaging and throwing back everything around it, bosses included, and the enemies turn back to you a few at a time. The explosion grows as the run goes on. Elites, the Reaver and bosses are never fooled, and a swarm on the march holds its course until the march ends. A lured Siphon doesn't drag you.

## The game

- **Weapons** (5 levels): Arc, chain lightning. Orbit, circling blades. Pulse, expanding shockwave. Wake, a burning trail you leave behind, with sparks that jump from it to nearby enemies. Stand still for half a second and the fire runs out from you and circles round, so what presses against you burns too (Afterburner splashes the rest less there). Mines, dropped behind you, crawl towards enemies once armed and blow up. Drones fly out, ram enemies of their own choosing and come back. Harpoon hooks the toughest enemy in reach and swings it through the others; the bigger the catch, the harder it hits. A run starts with Arc. Orbit, Pulse, Lance, Wake, Mines, Drones and Harpoon can each be a starting weapon once you have taken that weapon to level 5 in a run. Lance only comes up in cards after a win with a modifier on, so that comes first.
- **Slots.** A run holds at most 3 weapons and 5 passives. Evolutions take no slot. Mythics have four slots of their own, one of them only for a shrine (see [Mythic upgrades](#mythic-upgrades)). Once the slots are full, only upgrades to what you own come up, so a weapon whose passive no longer fits can't evolve.
- **Passives**: Thrusters (speed and momentum), Plating (max HP), Magnet (pickup radius and a shockwave), Capacitor (cooldown), Overcharge (damage), Fortune (Luck), Regenerator (repairs 0.2% of max HP a second per level, see [Steady repair](#steady-repair); not offered where a run allows no repair), Splitter (extra jump, blade, ring, beam, spark, mine, drone and harpoon, and a 10% wider Wake), Breaker and Targeting (see [Critical hits](#critical-hits)). Numbers below are per level, and a rarer card counts for more.
  - Thrusters: +8% move speed and +6% damage. Keep moving and over 2 seconds momentum builds the damage up to +12%; standing still, it drains back to +6% over 3 seconds. A dash, blink or leap keeps it. The engine trail grows wider and whiter with it.
  - Magnet: +40% pickup radius, and a shockwave. It charges by itself in 7 seconds, and collected gems speed that up by their value. A full charge sends it out around the ship, damaging and shoving back enemies in reach. It waits until something is close, fires at most once a second and saves up no more than two charges, so a Magnet pickup gives a couple of pulses and no more. The damage breakdown lists it as Magnet shockwave.
- **Enemies**: Drifter (slow, common), Dart (telegraphs, then lunges), Bulwark (slow, tanky).
- **Late-run enemies.** From 3:00, Spitters hang back near the edge of the screen and fire a shot after showing its path, so step aside. They never fire from off screen. From 4:00, Clusters break into three shards when destroyed. From 5:00, Heralds speed up everything inside their ring, so kill them first.
- **Swarm events.** Four times a run, a banner and alarm announce a closing ring (leave through the gap), a swarm wall sweeping in from one side, or a dart rush. The seed decides which, and from where.
- **XP gems.** Destroyed enemies drop gems that give XP. Past 200 on the floor, ones lying close together combine into a bigger one worth the same total. Small gems well beyond your pickup range are drawn dimmer, so they don't hide enemies and shots. Big ones and gems flying to you stay bright.
- **Elites and chests.** About once a minute an elite arrives: a bigger, far tougher enemy with a gold ring, a health bar and a [type](#elite-types) of its own. An arrow in its type's colour points to it when it's off screen. Destroy it and it leaves a cache that never disappears. Touch the cache to get free upgrades to what you already have, all Rare or better, and [from Threat 6](#stages-and-threat-levels) more of them Epic. A bronze cache holds one, silver two and gold three, marked with as many gems. A ready evolution is always inside and counts as one of them: you choose its form first, on a screen of its own, and then collect the rest. Once there is too little left to upgrade, [Amplify](#amplify) makes up the number, most often for the weapon that has done the most damage. A cache with nothing but Amplify inside (or only Repair) doesn't stop the game: you get it at once, and it shows in the note under your ship.
- **Boss**: a telegraphed dash and a telegraphed ring of shots.
- **Mini-boss**: [the Reaver](#the-reaver), about halfway through.
- **Pickups**: walk over them to use them. One drops near you every 45 seconds (first at 0:20), and kills sometimes drop one, Bulwarks most often. They vanish after 30 seconds.
  - Repair: 30% of max HP back. Past full health it builds a [shield](#shield), so it is worth taking at full too.
  - Magnet: pulls in every gem.
  - Surge: double damage for 10 seconds (not for Chain Reaction).
  - Overload: blasts everything nearby.
  - Stasis: freezes the swarm and all shots for 5 seconds. The boss is not affected.
- Enemies get tougher, faster and more numerous over time. From 2:00 a ring of Drifters closes in every 45 seconds.
- **The second half.** From 4:00 until the boss, the swarm steps up beyond that steady growth: health, speed and damage climb faster, tougher kinds take the place of Drifters, more Spitters and Heralds can be alive at once, and the closing rings get denser, with Darts and Bulwarks in them.

### Shield

Any repair that would go past full health builds a shield instead, [steady repair](#steady-repair) aside, up to 10% of max HP: pickups, the Calm beacon, the Repair card, Leech, Salvage, max HP taken with repair, and the full repair a boss gives in [endless](#endless). Hits use it up before health, and it stays until they do. It shows as a pale rim and block on the health bar, and as a number after your health.

A hit that only takes shield is still a hit, with its moment of safety and its place on the death screen. The drop to 1× looks at health alone, and a shrine takes its price from health. Where a run allows no repair ([Famine](#modifiers)) there is no shield.

### Steady repair

The Nanites [Workshop](#between-runs) upgrade repairs 0.1 HP a second per rank, up to 0.5, and the Regenerator passive 0.2% of max HP a second per level, up to 1% from Common cards. The two add up, and the stats screen shows the total. It only fills missing health and never builds a shield. Where a run allows no repair there is none.

## Elite types

Every elite has a type, on top of whatever kind of enemy it is, and [from Threat 9](#stages-and-threat-levels) it has two. Its name is announced as it arrives, and it shows the same colour and shape around it, on the badge by its health bar and on the off-screen arrow. A gold ring means it drops a cache.

An elite doesn't turn up unannounced: its name appears with a line on what it does, and while it is on its way rings close on its off-screen arrow.

**Until the run is won, every elite makes the attack of its type before it can be destroyed.** White square brackets show this. Your hits still count, but its health stops at a fifth, marked in white on its bar, and a hit beyond that lights a white bubble. The brackets go when the first attack is over. The protection starts once the elite is within reach of the screen, and one that can't get its attack in loses it after 7 seconds.

| Type      | Colour and shape       | Its attack                                                                     | Its trait                                                                     | From |
| --------- | ---------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- | ---- |
| Shielded  | blue hexagon           | rams you behind its shield, down a blunt lane marked with curved shields       | a shield takes damage first, and refills after 3 s without a hit              | 0:00 |
| Splitting | green, three circles   | throws three pieces at marked circles, one on you and one to each side         | breaks into three small, sturdy pieces when destroyed                         | 0:00 |
| Volatile  | orange spikes          | drops a large marked blast a little ahead of the way you are facing            | leaves a marked circle behind that blows up after 1.4 s                       | 2:00 |
| Warding   | white square           | sends the enemies in its circle at the spot where you stand, marked by a ring  | enemies inside its circle take half damage, other elites with a type excepted | 3:00 |
| Hunter    | crimson triangle       | stops, marks a lane and charges down it, again and again                       | the same                                                                      | 3:00 |
| Pulling   | violet inward chevrons | drags you towards it in pulses, again and again, with closing rings before one | the same                                                                      | 5:00 |

- In endless, elites have no such brackets. Instead each takes only so much damage a second, so even the strongest build needs about 4 seconds of hits for one, and most get an attack in first. A build too weak to reach that limit notices nothing. Their attacks and their bodies do 80% less damage there.
- Every attack is marked long enough for the slowest ship to fly out of it without its ability. Only one elite attacks at a time, so two that arrive together take turns.
- Shielded, Splitting, Volatile and Warding elites attack once. Hunter and Pulling ones go on repeating theirs.
- From 5:00 two elites of different types sometimes arrive together, never a Pulling one with a Volatile one.
- From Threat 9 every elite has two different types, and both work in full. It wears the shape of one with three small shapes of the other circling it, a badge at each end of its health bar, and both names are announced. It makes their attacks in turn, about a second apart, and is protected until it has made both. The 7 seconds start over for the second. Afterwards Hunter and Pulling go on repeating. Pulling and Volatile never share an elite, and two that arrive together share no type. Where a kind has only one type open early in a run, the next one to join comes early.
- A type the living elites don't have yet is picked first. Some don't go on some kinds: a Burster is never Volatile, a Herald never Warding, a Dart, Blinker or Spitter never Hunter, a Siphon never Pulling, and a Cluster never Splitting.
- From 3:00 elites also get tougher than the swarm does, up to 30% more health at 7:00.
- A splitting elite drops one cache, when it first breaks. Cull can't finish off an elite that is still protected or whose shield holds. Harpoon's daze calls off a charge or a pull only once the protection is gone. Stasis freezes their attacks, and the 7 seconds, along with them. Bombs and reactors hurt a protected elite but stop at the same floor.

## Map events

A few times a run something appears on the map. None of them is required: walk past and it fades. Off screen, a coloured arrow points to it, and bells announce it. All of them are gone before the boss.

| When (about) | Event                                              |
| ------------ | -------------------------------------------------- |
| 1:45, 5:20   | Shrine                                             |
| 2:30, 6:40   | Hold zone                                          |
| 3:50         | A split path                                       |
| 7:45         | Shrine, if bought in the [Workshop](#between-runs) |

- **Shrine.** Stand in the circle for 2 seconds to trade 40% of your max HP, taken from your current health, for the Mythic upgrade named on the label. Its Mythic goes into the fourth slot, which is only for shrines, whenever you take it. A later shrine replaces the Mythic in that slot and never touches one you chose at a level. The label says which it is: "adds a Mythic", or the name of the one you give up. If a Phoenix Core in the shrine's slot just rose, the shrine waits until you have chosen its successor. It won't take your last hit point: with that much or less, nothing happens.
- **Hold zone.** Stay inside for 12 seconds. Extra enemies, tougher and quicker than usual, pour in, more of them the longer you hold, and the progress drains while you are outside. It pays out a cache.
- **Split path.** Two beacons appear; stand in one for a second and the other vanishes. **Onslaught** throws 14 seconds of those enemies and Bulwarks at you, then leaves a rich cache: at least two upgrades. **Calm** repairs 20% of your max HP (with Famine it pulls in every gem instead).

A shrine or zone fades after 45 seconds away from it, the beacons after 22.

## Cover and reactors

Every map has a few solid blocks and three reactors. Where they stand comes from the run's seed, so the same seed, and the daily run, always give the same map. Nothing stands near the start or the wall, and the ways between are wide.

- **Cover** stops enemy shots, the bosses' too. Neither you nor ordinary enemies can walk through it; both slide round. Your weapons are not blocked. Your ability passes over it and always lands outside. Bosses and the Reaver ride over it. A swarm ring's gap, and the Reaver's noose's, turn away from it.
- **Reactors** charge as enemies are destroyed within about 700 of them, shown by the ring filling round them (roughly 35 kills when they wake, more as the run goes on). They sleep for the first 90 seconds, while there is little to blow up. A full one pulses, and off screen a quiet arrow points to it. Touch it, or dash through it, to light a fuse of just under three seconds: the circle shows how far the blast will reach, and ordinary enemies nearby are drawn in. That is long enough for any ship to fly straight on and get clear, unless something has slowed it. The blast takes 90% of an ordinary enemy's full health, 12% of an elite's, 3% of a boss's and 6% of the Reaver's (within their usual limits), and hurts you if you are still inside and not mid-dash. Every gem lying inside the blast flies to you. The reactor then recovers for 20 seconds before it charges again.

How each stage lays them out:

| Stage       | Cover                                                            |
| ----------- | ---------------------------------------------------------------- |
| The Grid    | 9 square-set blocks of one size, on the floor's main lines       |
| The Rift    | 11 torn rocks of different sizes, scattered                      |
| The Foundry | 5 small tanks on plate corners, so no way off a plate is blocked |

## The Reaver

A mini-boss that hunts you about halfway through every normal run. A warning shows at about 4:54 (give or take four seconds, set by the seed), and it arrives three seconds later, once no swarm event, elite or Onslaught is in the way; half past four belongs to the second swarm event and the split path before it. It has its own health bar, an arrow points to it off screen, and the swarm eases off a little while it is there.

It circles you, and takes turns with three attacks, each shown before it lands:

- **Saws.** Two blades fly out along curved paths that cross where you stood, and come back. Step into the space between the paths, or out past them. Below half health a third goes straight.
- **Noose.** A ring of wire closes around you. Leave through the gap between its two posts before it draws tight. Below half health the gap is narrower and creeps round.
- **Pounce.** It leaps at where you are heading, so change course. It lands with a ring of shots; on The Foundry it charges the plates it lands on instead.

Below half health it also attacks more often. It can't be pushed or pinned, and however strong your build, the fight takes about 20 seconds or more. Destroy it and you choose a [weapon mod](#weapon-mods), well before the first one that levels bring. If it is still alive at 8:30 it leaves, with no reward, so it never meets the boss. Endless mode has none.

## Bosses

A boss can't be melted: damage above roughly a twenty-fourth of its health per second mostly glances off, so even the strongest crowd build needs about 30 seconds. Weaker builds deal their full damage. At two thirds and one third health it raises a shield for three seconds, calls in reinforcements, attacks at once and then attacks more often. The single-target evolutions (Thunderhead, Grinder, Nova, Railgun, Afterburner, Limpet, Wolfpack, Impaler) push through that limit far better than the rest, and can win in about 20.

Each boss wears two layers, and each shield breaks one off: first the outer plates, then the casing over the core, which leaves it bare and burning. The hull underneath never shrinks. Their parts also show what's coming: the Core pushes out prongs before a dash, the Matriarch's spiral shots leave from nozzles, the Sunderer points a blade down every cleave line, and the Turbine's arms slide out before they go live.

### Two bosses

At Threat 10 the boss of the run arrives together with a second one, from two sides, and both attack from then on. You win once both are down.

| Stage       | The two                        |
| ----------- | ------------------------------ |
| The Grid    | the Core and the Matriarch     |
| The Rift    | the Sunderer and the Matriarch |
| The Foundry | the Turbine and the Core       |

- Each has its own health bar, shields and limit on damage taken, and an arrow points to one that is off screen.
- Each has more health than it would have alone: 90% more on The Grid, 20% more on the other two and everywhere in [endless](#endless). What it can lose in a second stays the same, so it takes longer to bring down.
- The swarm thins out for the fight, but less than it does for one boss. In endless it thins out as much as for one.
- Their attacks take turns: one starts to show its attack only as the other's ends, so two never land together. The one exception is the Turbine's checkerboard, during which the Core may throw its ring of shots, but never dashes.
- They keep some distance from each other.
- When one falls, the other is enraged: a third faster, with much shorter pauses between attacks.
- The arena still overloads at 10:00. The record for the fastest boss counts the time until both are down.
- Weapons that pick out the boss go for one that isn't shielded, then for the one with less health left.

## Endless

Destroying the boss (both, at Threat 10) wins the run, and it is paid at once: Charge, unlocks, achievements, records and the next threat level. The end screen then offers **Keep going**: the same build in the same place, with full health and two seconds of safety. Nothing after that can take the win away. The daily run has no endless part.

- For the first minute and a half enemies are a little weaker than at the win. They gain 22% health and 13% damage every minute, without a limit, and Drifters slowly make room for tougher kinds. Their speed and numbers stay as they were at the win, and there is no overload.
- From 10:00 after the win that growth speeds up by itself, smoothly, so no build lasts forever. By 15:00 enemies have about 1.7 times the health they would otherwise have and by 20:00 about 9 times, while damage gains far less. The end is a swarm you can't clear fast enough: most builds are done by 20:00, and only the very strongest get near 25:00.
- A boss returns 1:45 after the last one fell, tougher each time. Destroying it restores your health, and it leaves a rich cache where it falls. On The Grid the bosses take turns. At Threat 10 [two come at once](#two-bosses) every time. Each leaves its own rich cache where it falls, the first without waiting for the second, and your health is restored once, when both are down. Each has 20% more health than it would alone, on every stage, and its body does half the damage. The swarm is thinner during the fight and for the first seconds after it, but comes back in full if a boss is left alive for long. No closing ring and no elite comes in the first 15 seconds after a boss: what was due then arrives at the end of them.
- Every level costs 3,000 XP, however high you are, which is four to six levels a minute.
- Every level gained adds 2% max HP, compounding, and repairs by what it added (no repair in Famine). It comes on top of whatever card you take.
- Weapons and passives [go past level 5](#past-level-5).
- The end pays 1 Charge per 3,000 of the score made since the win, with 5,000 points for each extra boss (10,000 for two at once) before the multiplier. The longest time is a record of its own; best score only counts the run up to the win.

An endless run can be saved and continued like any other. Restarting it gives up what the endless part has earned, not the win.

An endless run levels fast. **Pick level-ups for me in endless** in the settings takes those level-ups for you, so the game doesn't stop. It is off to begin with and does nothing before the win. It takes a card you locked first, and otherwise the rarest, at random between equals. In a [choice of three](#choice-of-three) with a stat card, which has no rarity, every card has the same chance. [Weapon mods](#weapon-mods) and Mythics still open for you. With [level-ups opened by you](#opening-level-ups-yourself) as well, only those two wait, and normal level-ups behind a waiting Mythic wait with it. Level-ups already waiting when you switch it on, or when endless begins, are taken too. A note under your ship says what was picked, and the levels it went through, such as `Lv 6 → 8`.

### Past level 5

Once nothing but [Amplify](#amplify) would be left to offer, every endless level brings a choice of three cards, in place of the automatic Amplify and the choice of three below. The cards are steps for the weapons and passives you own and the stats from that choice (Reticle, Bulkhead and so on, with the same limits). At least one is a weapon and at least one is not. A card shows the level it takes you to, such as "Level 7 · past 5".

- A weapon step adds 35% damage to that weapon.
- A passive step is worth half a Common card. Plating, Overcharge, Targeting and Breaker have no limit; Fortune takes 10 steps, Capacitor 6, Thrusters, Magnet and Regenerator 4, and Splitter none.

[Reroll, Banish and Lock](#choice-of-three) work as in the choice of three below, and with [level-ups opened by you](#opening-level-ups-yourself) the choices wait. Mod choices, Mythics and caches work as before.

### Choice of three

Late in a run, usually from about 7:00, nearly every level is an automatic [Amplify](#amplify). Before the boss, every third of those is a choice of three cards instead (endless has [its own](#past-level-5)). The cards mix weapons and stats: at least one is an Amplify and at least one a stat, so you get one weapon and two stats, or two weapons and one stat. A level that already opened a choice of weapon mods doesn't count towards the three. With [level-ups opened by you](#opening-level-ups-yourself) these choices wait, several at a time if need be, and the levels after them go on giving their Amplify.

| Card     | Role      | What one gives                                                                      | At most |
| -------- | --------- | ----------------------------------------------------------------------------------- | ------- |
| Amplify  | weapon    | a bigger Amplify, never below Epic: +32% to one weapon, Legendary +48%              | -       |
| Reticle  | damage    | +10% [crit chance](#critical-hits)                                                  | -       |
| Warhead  | damage    | +15% [crit damage](#critical-hits)                                                  | -       |
| Bulkhead | toughness | +30 max HP and repair 30, scaled by ship and Hull like Plating. No repair in Famine | 10      |
| Dampers  | toughness | 12% less damage taken                                                               | 5       |
| Boosters | utility   | +8% move speed                                                                      | 3       |
| Coolant  | utility   | weapons recharge 10% faster                                                         | 4       |
| Tractor  | utility   | +40% pickup radius                                                                  | 3       |
| Charm    | utility   | +10 [Luck](#rarities)                                                               | 5       |

The weapon on an Amplify card is drawn by how much damage each has done this run, and a banished weapon is never on one. Two stats are always of different roles.

The screen is called Overdrive. Its buttons use the same charges as [everywhere else](#level-up-tools):

- **Reroll** deals new cards, mixed afresh, in place of those that aren't locked.
- **Banish** keeps a stat, a passive's further steps, or a weapon's further steps and Amplify out of the rest of the run. You keep what it already gave you. The last thing a choice could show can't be banished. With every weapon banished, a level that would have given an Amplify has a Repair card instead, and every third is still a choice.
- **Lock** keeps a card for the next Overdrive, where its level is brought up to date. If it can't be taken any more by then, you get the lock back. Cards locked at a normal level-up wait for the next normal one.

## Evolutions

Take a weapon to level 5 while owning its matching passive and your next level-up offers its two evolutions, or three with [mastery](#weapon-mastery). It's guaranteed, not a lucky draw.

| Weapon  | Passive    | Evolution                                                                                                           |
| ------- | ---------- | ------------------------------------------------------------------------------------------------------------------- |
| Arc     | Capacitor  | **Stormweb**: lightning webs across dozens of enemies and slows them; light hits                                    |
| Arc     | Capacitor  | **Thunderhead**: hammers the toughest enemy, harder each strike, with sparks around it                              |
| Orbit   | Magnet     | **Maelstrom**: big blades sweep wide through the swarm; weak against one foe                                        |
| Orbit   | Magnet     | **Grinder**: tight, fast blades shred what's close and block shots; very short reach                                |
| Pulse   | Plating    | **Undertow** (control): rings drag enemies in and erase shots. Lighter hits                                         |
| Pulse   | Plating    | **Nova** (focus): a slow, huge blast for the toughest foe. Lighter on the rest                                      |
| Lance   | Targeting  | **Daybreak** (crowd): the beam sweeps all around you, fading with distance                                          |
| Lance   | Targeting  | **Railgun** (focus): charges, then one massive shot through everything in line                                      |
| Wake    | Thrusters  | **Livewire** (crowd): a long, wide trail that stays and throws sparks all along it. Lighter hits                    |
| Wake    | Thrusters  | **Afterburner** (focus): jets leap from a short, white-hot trail to the toughest enemy near it. Lighter on the rest |
| Mines   | Overcharge | **Minefield** (crowd): mines cover the ground all around you and set each other off. Lighter blasts                 |
| Mines   | Overcharge | **Limpet** (focus): charges leap onto the toughest enemy, stick and blow up together. Lighter on the rest           |
| Drones  | Splitter   | **Hive** (crowd): a cloud of small drones tears through the whole swarm. Light hits                                 |
| Drones  | Splitter   | **Wolfpack** (focus): heavy drones hunt the toughest enemy, harder the longer they stay on it. Lighter on the rest  |
| Harpoon | Breaker    | **Dragnet** (crowd): several hooks at once swing all around you, each sweeping a wide strip. Lighter hits           |
| Harpoon | Breaker    | **Impaler** (focus): pins the toughest enemy and drives charge after charge into it. Lighter on the rest            |

Each weapon has two paths and you pick one. A plain Pulse ring hits hardest up close and weakens as it spreads.

The third rank of a weapon's [mastery](#weapon-mastery) adds a third path: a different way to play the weapon, not a stronger one.

| Weapon  | Third evolution                                                                                                                                                     |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Arc     | **Faraday Cage**: a cage of lightning around you strikes whatever enters, burns up shots, and keeps 75% of floor and wire shocks and 90% of a Blinker's hit off you |
| Orbit   | **Boomerang**: blades fly out to a target and swing back, cutting both ways                                                                                         |
| Pulse   | **Aftershock**: rings start where you were a moment ago and where strong enemies die                                                                                |
| Lance   | **Prism**: the beam bounces from enemy to enemy, lighter with every bounce                                                                                          |
| Wake    | **Snare**: close a loop with your trail and everything inside it detonates. Standing still, the circle goes off by itself, but holds far less than a big loop       |
| Mines   | **Tripwire**: mines are linked by live wires that burn whatever crosses them                                                                                        |
| Drones  | **Aegis**: escorts stay close, ram what comes near and catch enemy shots                                                                                            |
| Harpoon | **Wrecking Ball**: the hooked enemy is towed behind you, smashing all it swings into                                                                                |

A weapon's hover card in the HUD says what it needs to evolve, and the pause screen shows the recipes this run can still complete. If the matching passive was banished or has no slot left, both say so for the weapons you own.

## Level-up tools

Every run starts with one reroll, one banish and one lock; the Workshop sells more. A locked card stays through rerolls and later level-ups until you take it or unlock it. Unlock or banish it on the screen where you locked it and you get the lock back; once it has come to a later level-up, the lock is used. If your slots fill up and it no longer fits, it goes away and you get the lock back.

### Opening level-ups yourself

**Open level-ups yourself** in the settings is off to begin with. With it on, level-ups no longer stop the game. They wait, and a badge under the XP bar counts them: press **E** or click it to choose them one after another, each from the usual cards, each dealt after your last pick. Mythics (the one after a Phoenix rises too), [weapon mods](#weapon-mods) and [choices of three](#choice-of-three) wait the same way, in the same order. Caches still open when you touch them, and a level with nothing to choose still gives its [Amplify](#amplify) at once, even while mods, choices of three or a Phoenix's Mythic wait. Only behind a waiting level-up or Mythic that has real cards can it wait too, since that pick decides what comes next. So the badge counts choices, not Amplifies. The game never opens the cards by itself. The badge beats harder while the Reaver is announced and during the boss warning (with flashing off it lights up solid).

A card's rarity depends on neither level nor time, so waiting gets you nothing better; you are only weaker until you pick.

**Later** or **Esc** closes the cards and keeps the rest. Esc leaves Banish or Lock first. Opening again shows the same cards, with the same locks and banishes, so closing is no free reroll. If a cache or a shrine has changed what a kept card offers in the meantime, only that card is updated or replaced. A change of the setting during a run takes effect at once: turned off, what is waiting comes up one after another.

## Amplify

When there aren't enough normal upgrades left to fill the cards, **Amplify** cards fill the gaps: more damage for one weapon you own, as many times as you like. They never replace a normal upgrade or an evolution, and one level-up never shows two for the same weapon.

A level with nothing but Amplify to offer doesn't stop the game. One is applied by itself, at a rarity rolled as usual, to the weapon that has done the most damage this run, and a note just under your ship says so for 2.5 seconds, however fast the game runs. More of them in that time add up in the same note, which says how many there were, for example `×3`. A locked Amplify card is used first. Levels of Mythics and level-ups with any real card open as always. Every third one is a [choice of three](#choice-of-three).

On a screen that is open, an Amplify card can be rerolled and locked. It can't be banished, and trying to costs nothing. A weapon you banished gets no Amplify cards. Repair only comes up when even Amplify runs out.

| Rarity        | Common | Uncommon | Rare | Epic | Legendary |
| ------------- | ------ | -------- | ---- | ---- | --------- |
| Weapon damage | +8%    | +10%     | +12% | +16% | +24%      |

## Weapon mods

A mod changes how one weapon behaves. Reaching levels 32, 37, 42, 47 and 53 (from about 5:30 to the end of a won run) opens a choice of three, each card naming the mod and the weapon it goes on. A weapon takes two, or three with the fourth rank of its [mastery](#weapon-mastery), never the same one twice, and keeps them when it evolves. Destroying [the Reaver](#the-reaver) brings one more choice. In endless another choice comes every 6 levels until every weapon is full. Reroll shows others and Banish removes a mod from the run; mod cards can't be locked, and cards you had locked wait for the next normal level-up. If no mod fits any more, what you were owed comes as a Legendary Amplify instead.

| Mod      | What it does                               |
| -------- | ------------------------------------------ |
| Echo     | hits land again a moment later for 12%     |
| Cinders  | kills leave a burning spot for 2 s         |
| Overload | hits 45% harder, fires 15% slower          |
| Repulsor | hits shove back enemies that get close     |
| Fracture | every 6th hit on an enemy bursts around it |
| Chill    | hits slow enemies down                     |
| Splinter | every 5th hit jumps to a second enemy      |
| Cull     | finishes off enemies below 7% health       |
| Leech    | every 10th kill repairs 1 HP, more if low  |
| Opener   | +35% damage to enemies above 70% health    |
| Salvage  | repairs 10% of max HP when elites fall     |

All Leech mods share one cap of 0.5% of max HP a second, so more of them fill it sooner but don't raise it. Below 40% health it repairs 4 HP at a time, up to 2% of max HP a second, and a green ring closes on the ship each time. About two seconds of the cap can be saved up (always at least one repair), and kills at full health or over the cap are lost. Salvage repairs 10% of max HP when an [elite](#elite-types) it hit in the last 4 seconds is destroyed, whatever finishes it off. Two weapons with it still repair once for one elite.

Where a run allows no repair ([Famine](#modifiers)), Salvage is not offered and repairs nothing. Leech goes on working at its ordinary rate, without the boost below 40% and without building a shield.

Four of them have to be earned first, each with an [achievement](#achievements): Fracture by winning on The Rift, Chill by winning on The Foundry, Overload by winning at Threat 3 or higher, and Echo by destroying three bosses in one endless run. The daily run has all ten.

The first rank of a weapon's [mastery](#weapon-mastery) adds a signature mod that only that weapon can take:

| Weapon  | Signature mod | What it does                                                         |
| ------- | ------------- | -------------------------------------------------------------------- |
| Arc     | Grounding     | the last enemy a bolt reaches is stopped in its tracks               |
| Orbit   | Parry         | blades catch enemy shots and throw a spark for each                  |
| Pulse   | Harvest       | rings drag the XP gems they pass over towards you                    |
| Lance   | Afterglow     | the beam leaves the ground burning for a moment                      |
| Wake    | Rekindle      | a kill on the trail lights it up again                               |
| Mines   | Lodestone     | a mine drags enemies in just before it blows                         |
| Drones  | Payload       | a drone's last bite before it returns bursts; Aegis, every sixth ram |
| Harpoon | Powder Keg    | a catch explodes when its harpoon lets go                            |

Orbit is never offered Overload or Repulsor. Marks on a weapon's HUD icon show its mods, and its hover card and the pause screen name them.

## Saved runs

An unfinished run is saved in the browser every few seconds, on every level-up choice and when you leave, waiting level-ups and cards you closed included. **Continue** on the start screen picks it up, paused. Starting a new run discards it. A game update that changes the save format drops old saved runs.

## Run history

**History** on the start screen lists the last 50 finished runs, newest first: result, stage and Threat, time, weapons, kills, score, Charge and when it ended. Click a run (or press Enter on it) for the ship, level, seed, full build, modifiers and endless part.

A run gets in when it pays: quitting, restarting or using F4 or F6 keeps it out. Going on into endless adds to the win's entry, with its time, bosses, extra score and Charge; the build and numbers shown stay those of the win. The history is saved in the browser, apart from the profile, and keeps each run's numbers as they were paid.

## Settings

Screen shake, flashing, damage numbers, the [damage panel](#damage-panel), the build icons, health bars, Slow down at low health, [Open level-ups yourself](#opening-level-ups-yourself), [Pick level-ups for me in endless](#endless), mute, the two volumes, game speed and whether the stats card is open are saved in the browser and restored on the next visit.

**Game speed** drops to 1× by itself the moment the Reaver or a boss arrives, in endless too, and the HUD button swells pink. Speed up again whenever you like: it is left alone until the next arrival, and it stays at 1× until you change it. The speed you chose stays saved, so the next run starts at it. A run continued in the middle of such a fight starts at 1×.

It drops the same way when a hit leaves you under half your max health, once: speed up again and it is left alone until your health has been back above three quarters. A hit taken like that at 1× counts too. Only a hit sets it off, not a shrine's price, a bigger max health or continuing a run. **Slow down at low health** in the settings is on to begin with. Off, only this drop stops happening: the one for the Reaver and the bosses stays.

## Daily run

**Daily run** on the start screen plays today's setup (by UTC date): the same seed and loadout for everyone. That's Spark, Arc, The Core, no Workshop ranks or mastery, and zero to two modifiers picked by the date. The button shows today's modifiers and your best score. Restarting or retrying replays the same day. A daily pays Charge and counts for unlocks, records and achievements like any other run.

## Achievements

There are 26 goals, listed by group under **Achievements** on the start screen. Each pays its Charge once: 1,225 in all. Runs that used F4 or F6 earn none.

Goals are checked when a run finishes and appear on its summary. The two endless goals are checked when the endless part ends and appear on its end screen. The screen shows how far along a goal is where the browser knows it: your longest endless, fastest boss, highest threat level won and the starting weapons you have won with.

| Group              | Goal                | How                                                 | Charge |
| ------------------ | ------------------- | --------------------------------------------------- | ------ |
| In a run           | Static Cling        | destroy 500 enemies in one run                      | 10     |
|                    | Grid Clearance      | destroy 5,000 enemies in one run                    | 50     |
|                    | High Voltage        | reach level 30                                      | 30     |
|                    | Finders Keepers     | open a cache                                        | 10     |
|                    | Big Game            | destroy 6 elites in one run                         | 40     |
|                    | Mythmaker           | own three Mythics at once in one run                | 25     |
|                    | Full Rack           | have three weapons at level 5                       | 40     |
|                    | Ascension           | evolve a weapon                                     | 30     |
|                    | Clocked In          | last 3 minutes in a daily run                       | 20     |
| Winning            | Swarm Breaker       | win a run                                           | 40     |
|                    | Featherweight       | win with Wisp                                       | 50     |
|                    | Immovable           | win with Bastion                                    | 50     |
|                    | Against the Current | win with three modifiers on                         | 80     |
|                    | Second Nature       | win a run that started with a weapon other than Arc | 30     |
|                    | Whole Armory        | win with each of the eight starting weapons         | 100    |
| Stages and threat  | Across the Rift     | win on The Rift                                     | 50     |
|                    | Cold Shutdown       | win on The Foundry                                  | 70     |
|                    | Turned Up           | win at Threat 1 or higher                           | 30     |
|                    | High Tension        | win at Threat 3 or higher                           | 60     |
|                    | Total Overrun       | win at Threat 5 or higher                           | 100    |
|                    | Past the Redline    | win at Threat 7 or higher                           | 150    |
|                    | Last One Standing   | win at Threat 10                                    | 250    |
|                    | Full Load           | win with any six modifiers on                       | 250    |
| Endless            | Overtime            | survive 8 minutes in endless                        | 70     |
|                    | Encore              | destroy 3 bosses in one endless run                 | 50     |
| Another way to win | Factory Settings    | win with no Workshop upgrades                       | 60     |
|                    | Short Circuit       | destroy the boss within 25 seconds of its arrival   | 50     |
|                    | Unrefined           | win without evolving a weapon                       | 50     |
|                    | Never Rose          | win holding a Phoenix Core that never went off      | 30     |

**Progress from before a goal existed** is credited, and paid once, when the game loads, if the saved records and unlocks prove it: a note on the start screen lists what you got, and the screen marks those goals. Nothing is guessed, so wins with a particular ship, weapon or build have to be done again. A fastest boss kill from before the boss had its guard, quicker than any kill possible now, is cleared after that credit, so the next win sets a new one.

## Mythic upgrades

Reaching levels 12, 24 and 36 (about 2:30, 5:15 and 7:15) brings a choice of three different Mythics instead of the usual cards. A run has room for four: one from each of those levels, and one that only a [shrine](#map-events) can bring. You are only shown ones you don't own, haven't banished and can still use. Reroll shows others and Banish swaps one card for another, but Mythics can't be locked; cards you had locked wait for the next normal level-up. [Luck](#rarities) can add a fourth card. A Mythic keeps its slot for the whole run. When a Phoenix Core saves you, it burns out and you choose its replacement right away, whatever your level; that one goes into the same slot.

| Mythic         | What it does                                                                                                                                |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Chain Reaction | destroyed enemies explode for 18% of their max health, whatever your damage bonuses, and those kills explode too                            |
| Conductor      | critical hits arc lightning to two more enemies                                                                                             |
| Phoenix Core   | once, come back at full HP, blast the swarm and choose another Mythic for its slot                                                          |
| Twin Core      | two more jumps, blades, rings, beams, sparks, mines, drones and harpoons, a 20% wider Wake and 20% more damage                              |
| Glass Reactor  | 2.25× damage, half max HP                                                                                                                   |
| Gem Volley     | every gem you collect fires a bolt at the nearest enemy, bigger gems more. Goes well with Magnet                                            |
| Redline        | weapons fire 30% faster, and up to 90% more the lower your HP is                                                                            |
| Slipstream     | the ship ability recharges twice as fast and leaves a rift that burns and slows for 3 seconds. Goes well with Thrusters                     |
| Event Horizon  | 60% more damage to enemies inside a ring around the ship, but you move 8% slower                                                            |
| Siege Core     | damage climbs to double over 4 seconds while you stay inside a circle; leaving it starts a new one around you                               |
| Shard Halo     | every 10 kills add a shard that circles you, up to 8 (more with Splitter and Twin Core), and explodes on the first enemy or shot it touches |
| Entangle       | critical hits slow enemies, and slowed or hooked enemies pass 30% of every hit to another one nearby                                        |

The bonuses of Event Horizon and Siege Core don't apply to Chain Reaction either.

## Critical hits

Every weapon hit can be critical: 10% chance for double damage to start with. Targeting adds 12% chance per level and Breaker adds 30% damage, both scaled by rarity; the Optics Workshop upgrade adds 2% chance per rank, and each Reticle card of the [choice of three](#choice-of-three) adds 10%, and each Warhead card 15% damage. The Overload pickup can't crit.

**Overcrit.** Crit chance has no cap. Every full 100% is one sure crit, and the rest is the chance of one more: at 130% every hit crits, and 30% crit twice. Crits add up, each worth the same again: with ×2 crit damage a double does ×3 and a triple ×4. A single crit's number is pink with one `!`, a double's orange and bigger with `!!`, a triple's or higher red and bigger still with `!!!`. Breaker, Conductor and Entangle react once to a critical hit, however many times it crit.

With Breaker, a critical hit also cracks the enemy for 4 seconds, and a cracked enemy takes 4% more damage per level from everything except Chain Reaction and the Foundry's floor. It works on the 10% base chance, and Targeting cracks more of the swarm. On the boss and the Reaver the bonus counts before their limit on damage taken, so it can't get past it. Cracked enemies show the cracks.

## Rarities

Each upgrade offered rolls a rarity. A rarer passive is worth more of a level, and a rarer weapon pick adds damage. Splitter adds whole projectiles, so it is always Epic.

**Luck** is one number, raised by the Workshop, by Fortune cards and by the Charm cards of a [choice of three](#choice-of-three). More of it means better rarities, a better chance of a fourth Mythic to choose from, more pickups from kills and bigger XP gems. A gem can be worth double (ringed diamond), triple (six-point star) or five times its XP (turning eight-point star in a ring). The timed supply and shrines don't depend on Luck. The game doesn't say by how much. The chances below are those with no Luck.

| Rarity    | Chance | Passive | Weapon damage |
| --------- | ------ | ------- | ------------- |
| Common    | 55%    | ×1      | +0%           |
| Uncommon  | 23%    | ×1.25   | +8%           |
| Rare      | 14%    | ×1.5    | +15%          |
| Epic      | 6%     | ×2      | +30%          |
| Legendary | 2%     | ×3      | +60%          |

## Between runs

Every finished run, won or lost, pays 1 Charge per 1,000 score, and achievements and [bounties](#bounties) add to it. Quitting or restarting mid-run pays nothing, and so does a run that used F4 or F6. Progress is saved in the browser's `localStorage`.

**Workshop:** Hull (+5% max HP), Nanites (repairs 0.1 HP a second, see [Steady repair](#steady-repair)), Coils (+3% damage), Drive (+2% speed), Collector (+30% pickup radius a rank, ×2.5 at its fifth), Optics (+2% crit chance), Luck (see [Rarities](#rarities)), Reroll, Banish, Lock, Reflex (-7% ability cooldown) and Shrine (150 Charge: one more [shrine](#map-events) every run, at about 7:45; not in endless). Upgrades and [mastery](#weapon-mastery) ranks can be refunded at full price.

Winning at high Threat levels opens further ranks, at about three times the usual price. A win already made on any stage counts, and the card shows what opens a locked rank.

| A win at  | Opens                              |
| --------- | ---------------------------------- |
| Threat 6  | a 6th rank of Hull, Coils and Luck |
| Threat 8  | a 7th rank of Hull and Coils       |
| Threat 10 | a 7th rank of Luck                 |

### Bounties

The first win with each starting weapon at each Threat level pays 10 Charge times the level, once. A win also pays any unpaid levels below it for that weapon, so a first win at Threat 8 pays 360. Threat 0 has no bounty, and neither daily runs nor runs that used F4 or F6 count. Run setup shows what a win would pay with the chosen weapon and level, and the run summary shows what was paid. Wins from before bounties are paid when the game loads, as far as the [match history](#screens) still holds them.

### Weapon mastery

The Workshop's **Mastery** tab sells four ranks for each weapon. A rank adds a choice, not damage. Hover one to see what it does. They are bought in order, and can be refunded at full price, one rank at a time (latest first) or all at once. A refund keeps what you've done towards the requirements, so you can buy the rank back.

| Rank | Opens                                                                                   | Needs                                         | Charge |
| ---- | --------------------------------------------------------------------------------------- | --------------------------------------------- | ------ |
| 1    | the weapon's [signature mod](#weapon-mods)                                              | a run that took the weapon to level 5         | 150    |
| 2    | **Ready-made**: when the weapon evolves you choose a mod for it at once, if it has room | a won run holding it evolved                  | 300    |
| 3    | its [third evolution](#evolutions)                                                      | rank 2, and three won runs holding it evolved | 600    |
| 4    | **Third mod**: the weapon has room for a third [mod](#weapon-mods)                      | rank 3, and five won runs holding it evolved  | 1,200  |

A weapon already unlocked as a start counts as taken to level 5. Arc starts unlocked, so its first rank needs one more run that takes it there. Wins from before mastery weren't recorded and don't count.

| Unlock                                   | How                              |
| ---------------------------------------- | -------------------------------- |
| Start with any weapon but Arc            | take that weapon to level 5      |
| Wisp (faster, less HP)                   | survive 5 minutes                |
| Bastion (more HP, slower)                | destroy 3,000 enemies in one run |
| Mirage (leaves decoys)                   | win at Threat 6 or higher        |
| Lance (one more weapon, a piercing beam) | win with a modifier on           |
| Matriarch (second boss)                  | win with two modifiers on        |

## Stages and threat levels

Pick both in **Run setup**. **The Rift**, the second stage, opens once you win a run. **The Foundry**, the third, opens once you win a run on The Rift. Both bring their own boss, so the boss picker is only there for The Grid, and only below Threat 10, where [both arrive](#two-bosses).

Threat levels make a stage harder, and each one adds to all the levels below it. Level 0 is the plain game. Winning at a level opens the next one on that stage. It also opens the other stages up to one level below the level won, so a win at Threat 5 on The Grid opens Threat 4 on The Rift and The Foundry. Those levels don't open a stage that is still locked, and only real wins count for goals. Each level raises the score multiplier, and so Charge, as the table shows. The stage raises it too, on top: The Rift by ×1.2 and The Foundry by ×1.35, since they are harder than The Grid. Bounties are the same on every stage. A win also adds 20,000 points before the multiplier, plus 10,000 for each Threat level. The daily run is always The Grid at Threat 0.

From Threat 6 caches get better too, every one of them: elites', hold zones', Onslaught's and the bosses', in endless as well. Each Rare inside has a chance to be an Epic instead: 20% at Threat 6, 40% at 7, 60% at 8, 80% at 9, and at Threat 10 nothing below Epic is left. Legendary odds don't change, and Run setup shows the chance.

Levels 1 to 5 put most of their difficulty in the second half: what one adds is small at first and grows from 4:00 until the boss arrives at 9:00 (7:00 with [Early Boss](#modifiers)). Levels 6 to 10 are in force from the first second. Levels multiply with each other. The boss hits as hard as the level says, but takes only half of the starting health bonus and none of the growth; Apex is what makes it tougher.

| Level | Name       | Adds                                                                                            | Multiplier |
| ----- | ---------- | ----------------------------------------------------------------------------------------------- | ---------- |
| 1     | Armored    | enemies have 10% more health, growing to almost double at 9:00                                  | ×1.25      |
| 2     | Crowded    | 10% more enemies, 5% faster, growing to 60% more and 15% faster                                 | ×1.5       |
| 3     | Apex       | the boss has 60% more health; enemies hit 15% harder, growing to about two thirds harder        | ×1.75      |
| 4     | Hunted     | elites arrive much more often; late enemies grow to 12% more health, 20% more damage, 3% faster | ×2         |
| 5     | Overrun    | 10% more health; late, 20% more enemies with 15% more health and 10% more damage                | ×2.25      |
| 6     | Rationed   | half as many pickups, Repair included                                                           | ×2.75      |
| 7     | Flooded    | 20% more enemies                                                                                | ×3.25      |
| 8     | Relentless | enemies 10% faster and 10% harder-hitting                                                       | ×4         |
| 9     | Warlords   | every elite has two types; 20% more enemy health                                                | ×5         |
| 10    | Last Stand | [two bosses at once](#two-bosses)                                                               | ×6         |

## Modifiers

Pick any in **Run setup**. Each multiplies the score multiplier shown in Run setup and the run summary, on top of the threat level, the [stage](#stages-and-threat-levels) and each other. A run that is lost is paid at ×3 at most, and the summary says when that limited it. Only the daily run's best score is saved.

Hardened, Swarm and Frenzy have ranks: switch the modifier on, then pick **I**, **II** or **III** under its card. Clicking the card again switches it off. A ranked modifier counts as one modifier for goals.

| Modifier    | Effect                                                                                         | Bonus                 |
| ----------- | ---------------------------------------------------------------------------------------------- | --------------------- |
| Overclock   | the whole game runs 30% faster                                                                 | ×1.35                 |
| Hardened    | enemies have 50%, 100% or 150% more health (boss half of that)                                 | ×1.25 / ×1.5 / ×1.75  |
| Swarm       | 50% or 100% more enemies                                                                       | ×1.2 / ×1.4           |
| Frenzy      | enemies 25%, 35% or 45% faster and 25%, 45% or 65% harder-hitting (boss: damage only)          | ×1.35 / ×1.65 / ×2.25 |
| Fragile     | half max HP                                                                                    | ×1.5                  |
| Famine      | no Repair, half as many pickups                                                                | ×1.5                  |
| Scarred     | every hit that costs health takes 2% of max HP for the rest of the run, down to half           | ×1.25                 |
| Shielded    | enemies ignore the first hit they take (bosses and the Reaver don't)                           | ×1.5                  |
| Short Draft | two cards instead of three: level-ups, Mythics, weapon mods and Overdrive                      | ×1.3                  |
| Early Boss  | the boss comes at 7:00 and the arena overloads at 8:00; enemies and map events keep pace       | ×1.35                 |
| Blackout    | enemies fade out away from the ship; bosses, shots, warnings, pickups and arrows stay in sight | ×1.2                  |

Swarm's extra enemies don't pay on their own: with it on, each enemy is worth as much less XP and score as there are more of them (two thirds at I, half at II), so what it pays is its bonus, and you level about as fast as without it. Only Swarm's share counts: the extra enemies that Threat levels bring are worth the full amount. The kill count you see is the true one.

## Simulated runs

`pnpm sim` plays whole runs without graphics, several at once, and reports the win rate, average health, when runs ended, how many got a fourth Mythic, damage by weapon (with `--endless`, also each weapon's damage a second there) and how each evolution fared.

```sh
pnpm sim                                     # 30 runs, Spark with Arc on the Grid
pnpm sim --runs 200 --evolve nova,railgun    # aim for particular evolutions
pnpm sim --weapon arc --evolve faraday       # a third form, which gives Arc its full mastery
pnpm sim --upgrades --mastery                # every weapon at full mastery
pnpm sim --stage rift --threat 2 --upgrades  # harder stage, maxed Workshop
pnpm sim --threat 7 --reaction 0.25          # a bot that reacts as late as a person
pnpm sim --endless --stand                   # stand still in endless, from the win on
pnpm sim --plain wake                        # leave a weapon unevolved
pnpm sim --open-at 5                         # let level-ups wait, and open them five at a time
pnpm sim --help                              # every option
```

Average health is the share of max health from the start of a run to its win or loss, counting 0 from a death to about when a won run would have ended. It shows a change in difficulty with far fewer games than the win rate does.

The same options and `--seed` give the same runs, so a change can be compared seed by seed. Save the runs once before it, then play the same seeds after it:

```sh
pnpm sim --runs 96 --upgrades --threat 8 --save /tmp/before.json
pnpm sim --runs 96 --upgrades --threat 8 --against /tmp/before.json
```

The second ends with what changed in wins, average health and, with `--endless`, endless time, each with its 95% margin and a verdict:

```
Against /tmp/before.json: 96 of 96 runs came out differently, options that differ: modifiers (none) -> frenzy
  wins            66.7% -> 49.0%    -17.7 points ± 12.0  clearly harder
  average health  88.6% -> 84.5%    -4.1 points ± 1.8  clearly harder
```

If nothing changed it says `identical in all 96 runs`, which is the check for a change that shouldn't touch balance. The options may differ on purpose, for another ship or a modifier, but the seeds and the number of runs may not.

It uses two thirds of the CPU threads at a lowered priority, and only one `pnpm sim` plays at a time on a computer: a second one waits for the first. The bot is far worse than a person at reading a crowd: trust the differences, not the win rate itself. It also says nothing about how the game looks, sounds or feels.

## Seeds

Type a seed in **Run setup**, or retry one from the run summary. A seed fixes the sequence of spawns (kind, angle, distance, timing), the timed pickup drops and the upgrade offers for the same picks, modifiers, ship, weapon, boss and Workshop ranks. Spawns are placed around the player, so their positions also depend on how you move.

## The Rift

The second stage, opened by winning a run. It has a teal floor of hexagons and cracks, its own enemies and its own boss. It has its own versions of the three common enemies, which take their places in the normal mix, the closing rings, swarm events, hold zones, onslaughts and boss reinforcements. Swarm events, elites and pickups carry over. From 4:00 Bursters, Siphons, Skitters and Burrowers steadily replace Writhers, while Blinkers stay rare.

- **Writhers** (the Drifter here, violet) sway from side to side as they come.
- **Skitters** (the Dart here, lavender, from 2:00) reach you in two short hops. Each hop shows its line first, and the second aims again.
- **Burrowers** (the Bulwark here, teal, from 3:00) stop and crack the floor, then surge along the crack. Step off it.

- **Bursters** (from 0:45) root themselves near you and explode after a fuse. The circle shows the reach: step out, or destroy them first. One that explodes leaves no gem.
- **Blinkers** (from 1:30) mark a spot ahead of you, then teleport to it. Change course when the ring appears.
- **Siphons** (from 3:30) drag you towards them while their rings close in. Walk out, dash out, or destroy them.
- **The Sunderer** replaces whichever boss you picked. It cleaves the arena along spokes through itself, and collapses circles under you one after another. Below half health each cleave is followed by a second one between the first spokes, and there are more circles, faster, each throwing shots.

## The Foundry

The third stage, opened by winning a run on The Rift. Its floor is live. The rusty plates are wired to four circuits, numbered with dots, and every 4 seconds the next circuit charges for almost 2 seconds and then discharges: 1, 2, 3, 4, and round again. A discharge hurts you and takes about a fifth of the health of any ordinary enemy on the plate, so step off late and leave the swarm standing on it. Plates of one circuit never touch, so there is always a way off. Whatever is violet is live or about to be.

It has its own versions of the three common enemies too, in the same places. Swarm events, elites and pickups carry over. From 4:00 its special enemies, Pistons and Anvils steadily replace Rollers.

- **Rollers** (the Drifter here, copper) roll in, with short bursts of speed in a straight line.
- **Pistons** (the Dart here, red, from 2:00) show their line, fire themselves far along it and rebound part of the way.
- **Anvils** (the Bulwark here, iron with a pale front plate, from 3:00) take half damage through the plate and turn slowly, so hit them from the side or behind. Bombs, floor discharges and Chain Reaction blasts ignore the plate.
- **Dynamos** (from 0:45) drink a discharge instead of being hurt. They stop, show six lines for a second, then fire a shot down each. Stand between the lines, or don't lead them onto a charging plate. In a clump only one fires.
- **Pylons** (from 1:45) string a live wire across the way ahead of you. Turn away while it is still dashed, dash through it, or destroy the Pylon to cut it.
- **Stokers** (from 3:20) keep their distance and light the plate you are standing on. Step off and leave it to the swarm, or destroy them while they aim.
- **The Turbine** is the boss. It plays the whole floor as a checkerboard, first the half you stand on, then the other, so cross over in between. Then it turns three live arms around itself: walk round with them. Below half health the board goes on for four halves, faster, and there are four arms, which slow down and swing back.

## Releases

Versions are `0.MINOR.PATCH`: minor for new content, patch for fixes, balance and polish. Each one is a git tag (`v0.9.0`). `package.json` in commits before 0.10.0 always says 0.1.0, so go by the tags there.

Every merge into `master` that a player can notice gets its own version, notes and tag right away, before the next merge, so the history shows each release next to its work. Docs and tooling need none.

Every push to `master` goes live, but a tagged version can wait there until it should. A fix for a waiting version is the next patch.

1. Merge one piece of work into `master`, straight from its branch.
2. Add the version to the top of `src/release-notes.ts`, written for players, and set the same one in `package.json`. `git log $(git describe --tags --abbrev=0)..` lists what changed. If `VERSION` in `src/sim/meta/save.ts` went up, say that saved runs can't be continued.
3. Commit, then run `pnpm release`. It runs every check and tags the commit, but doesn't push.
4. When it should go live, push with the command it prints, which sends the commit and the tag together. If several versions are waiting, `git push --atomic --follow-tags origin master` sends them all with their tags.

## Layout

| Path            | Contents                                                               |
| --------------- | ---------------------------------------------------------------------- |
| `src/sim/`      | game logic: fixed 60 Hz step, no DOM or PixiJS, testable in Node       |
| `src/render/`   | PixiJS drawing, textures generated in code                             |
| `scripts/sim/`  | Headless runs played by a bot (`pnpm sim`)                             |
| `src/audio/`    | Web Audio effects and music, no audio files                            |
| `src/ui/`       | DOM HUD and screens                                                    |
| `src/recorder/` | Records runs played on the dev server ([more](src/recorder/README.md)) |
