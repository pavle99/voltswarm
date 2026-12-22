# Voltswarm

A neon survivors-like for the browser. One arena, one run of up to 10 minutes. Move, let your weapons fire, pick upgrades, and destroy the boss that arrives at 9:00. If it is still standing at 10:00, the arena overloads and you lose.

## Run it

Needs Node 24.11+ and pnpm.

```bash
pnpm install
```

```bash
pnpm dev
```

Then open http://localhost:5173.

| Script | What it does |
| --- | --- |
| `pnpm dev` | dev server |
| `pnpm typecheck` | typecheck the game and the tests |
| `pnpm test` | tests with `node --test` |
| `pnpm build` | typecheck, then production build into `dist/` |
| `pnpm preview` | serve the production build |

## Controls

| Key | Action |
| --- | --- |
| WASD / arrows | move |
| 1 / 2 / 3 or click | pick an upgrade |
| R / B / C | at level-up: reroll the cards / banish one / lock one |
| Tab | show or hide your current stats |
| Esc / P | pause |
| F or the HUD button | game speed: 1×, 2×, 3×, 5× |
| M | mute |
| K | screen shake on/off |
| N | damage numbers on/off |
| H | health bars on tough enemies on/off |
| L | flashing on/off |
| F3 | debug panel: FPS, sim time, entity counts, seed |
| F4 | spawn 2,000 enemies (also makes you invulnerable for that run) |
| F6 | debug: drop one of each pickup around you |

## The game

- **Weapons** (5 levels): Arc, chain lightning. Orbit, circling blades. Pulse, expanding shockwave.
- **Passives**: Thrusters (speed), Plating (max HP), Magnet (pickup radius), Capacitor (cooldown), Overcharge (damage), Splitter (extra jump, blade and ring).
- **Enemies**: Drifter (slow, common), Dart (telegraphs, then lunges), Bulwark (slow, tanky).
- **Boss**: a telegraphed dash and a telegraphed ring of shots.
- **Pickups**: walk over them to use them. One drops near you every 45 seconds (first at 0:20), and kills sometimes drop one, Bulwarks most often. They vanish after 30 seconds.
  - Repair: 30% of max HP back.
  - Magnet: pulls in every gem.
  - Surge: double damage for 10 seconds.
  - Overload: blasts everything nearby.
  - Stasis: freezes the swarm and all shots for 5 seconds. The boss is not affected.
- Enemies get tougher, faster and more numerous over time. From 2:00 a ring of Drifters closes in every 45 seconds.

## Level-up tools

Every run starts with one reroll, one banish and one lock; the Workshop sells more. A locked card stays through rerolls and later level-ups until you take it or unlock it.

## Saved runs

An unfinished run is saved in the browser every few seconds, on every level-up choice and when you leave. **Continue** on the start screen picks it up, paused. Starting a new run discards it. A game update that changes the save format drops old saved runs.

## Mythic upgrades

From level 5, a card can rarely come up Mythic (Luck raises the odds). Each can be taken once per run.

| Mythic | What it does |
| --- | --- |
| Chain Reaction | destroyed enemies explode, and those kills explode too |
| Conductor | critical hits arc lightning to two more enemies |
| Phoenix Core | once, come back at full HP and blast the swarm |
| Twin Core | two more jumps, blades, rings and beams |
| Glass Reactor | 2.5× damage, half max HP |

## Critical hits

Every weapon hit can be critical: 10% chance for double damage to start with. Targeting adds 8% chance per level and Breaker adds 30% damage, both scaled by rarity; the Optics Workshop upgrade adds 2% chance per rank. Chance stops at 75%. Crit numbers are pink with a `!`. The Overload pickup can't crit.

## Rarities

Each upgrade offered rolls a rarity. A rarer passive is worth more of a level, and a rarer weapon pick adds damage. Splitter adds whole projectiles, so it is always Epic.

| Rarity | Chance | Passive | Weapon damage |
| --- | --- | --- | --- |
| Common | 68% | ×1 | +0% |
| Rare | 22% | ×1.5 | +15% |
| Epic | 8% | ×2 | +30% |
| Legendary | 2% | ×3 | +60% |

## Between runs

Every finished run, won or lost, pays 1 Charge per 1,000 score. Quitting or restarting mid-run pays nothing, and so does a run that used F4 or F6. Progress is saved in the browser's `localStorage`.

**Workshop:** Hull (+5% max HP), Coils (+3% damage), Drive (+2% speed), Collector (+10% pickup radius), Optics (+2% crit chance), Luck (rarity odds), Reroll, Banish and Lock. Everything can be refunded at full price.

| Unlock | How |
| --- | --- |
| Start with Orbit / Pulse | take that weapon to level 5 |
| Wisp (faster, less HP) | survive 5 minutes |
| Bastion (more HP, slower) | destroy 3,000 enemies in one run |
| Lance (fourth weapon, a piercing beam) | win with a modifier on |
| Matriarch (second boss) | win with two modifiers on |

## Modifiers

Pick any on the start screen. Each raises the score multiplier shown in the run summary. Scores are not saved.

| Modifier | Effect | Bonus |
| --- | --- | --- |
| Overclock | the whole game runs 30% faster | +0.25 |
| Hardened | enemies have 50% more health (boss 25%) | +0.25 |
| Swarm | 50% more enemies | +0.25 |
| Frenzy | enemies 25% faster and 25% harder-hitting (boss: damage only) | +0.30 |
| Fragile | half max HP | +0.30 |
| Famine | no Repair, half as many pickups | +0.20 |

## Seeds

Type a seed on the start screen, or retry one from the run summary. A seed fixes the sequence of spawns (kind, angle, distance, timing), the timed pickup drops and the upgrade offers for the same picks, modifiers, ship, weapon, boss and Workshop ranks. Spawns are placed around the player, so their positions also depend on how you move.

## Layout

| Path | Contents |
| --- | --- |
| `src/sim/` | game logic: fixed 60 Hz step, no DOM or PixiJS, testable in Node |
| `src/render/` | PixiJS drawing, textures generated in code |
| `src/audio/` | Web Audio effects and music, no audio files |
| `src/ui/` | DOM HUD and screens |
