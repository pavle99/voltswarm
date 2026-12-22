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
| Esc / P | pause |
| M | mute |
| K | screen shake on/off |
| L | flashing on/off |
| F3 | debug panel: FPS, sim time, entity counts, seed |
| F4 | spawn 2,000 enemies (also makes you invulnerable for that run) |

## The game

- **Weapons** (5 levels): Arc, chain lightning. Orbit, circling blades. Pulse, expanding shockwave.
- **Passives**: Thrusters (speed), Plating (max HP), Magnet (pickup radius), Capacitor (cooldown), Overcharge (damage), Splitter (extra jump, blade and ring).
- **Enemies**: Drifter (slow, common), Dart (telegraphs, then lunges), Bulwark (slow, tanky).
- **Boss**: a telegraphed dash and a telegraphed ring of shots.
- Enemies get tougher, faster and more numerous over time. From 2:00 a ring of Drifters closes in every 45 seconds.

## Seeds

Type a seed on the start screen, or retry one from the run summary. A seed fixes the sequence of spawns (kind, angle, distance, timing) and the upgrade offers for the same picks. Spawns are placed around the player, so their positions also depend on how you move.

## Layout

| Path | Contents |
| --- | --- |
| `src/sim/` | game logic: fixed 60 Hz step, no DOM or PixiJS, testable in Node |
| `src/render/` | PixiJS drawing, textures generated in code |
| `src/audio/` | Web Audio effects and music, no audio files |
| `src/ui/` | DOM HUD and screens |
