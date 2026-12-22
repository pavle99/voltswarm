import { ARENA_HALF, DT } from './constants.ts';
import { addEnemy } from './enemies.ts';
import { createRng } from './rng.ts';
import { hpScale } from './scaling.ts';
import type { EnemyKind, World } from './types.ts';

/** Past the corner of the view up to roughly 21:9, so nothing pops into sight. */
const SPAWN_MIN = 1050;
const SPAWN_MAX = 1200;
/** The opening spawns arrive closer, so a run does not start on an empty screen. */
const OPENING_SECONDS = 12;
const OPENING_SCALE = 0.55;
/** Spawning pauses above this so a weak build is not buried forever. */
const MAX_ALIVE = 1100;
/** From this time on, a ring of drifters closes in every SURGE_EVERY seconds. */
const FIRST_SURGE = 120;
const SURGE_EVERY = 45;
const SURGE_RADIUS = 1000;

/** Enemies per second at a given time. */
export function spawnRate(time: number): number {
  const minutes = time / 60;
  return 1.6 + minutes * 1.8 + minutes * minutes * 0.32;
}

/** Darts join after one minute, bulwarks after two and a half. */
export function pickKind(time: number, roll: number): EnemyKind {
  const dart = time < 60 ? 0 : Math.min(0.3, 0.1 + (time - 60) / 1200);
  const bulwark = time < 150 ? 0 : Math.min(0.12, 0.02 + (time - 150) / 3000);
  if (roll < bulwark) return 'bulwark';
  if (roll < bulwark + dart) return 'dart';
  return 'drifter';
}

export function updateSpawner(world: World): void {
  // The boss fight gets a thinner swarm.
  world.spawnBudget += spawnRate(world.time) * (world.bossSpawned ? 0.3 : 1) * world.rules.spawnRate * DT;
  while (world.spawnBudget >= 1) {
    world.spawnBudget -= 1;
    spawnOne(world);
  }
  if (isSurgeTick(world.tick) && !world.bossSpawned) surge(world);
}

export function isSurgeTick(tick: number): boolean {
  const since = tick - FIRST_SURGE / DT;
  return since >= 0 && since % (SURGE_EVERY / DT) === 0;
}

/** Encircles the player, so kiting in one direction is not enough. */
function surge(world: World): void {
  const count = Math.round((40 + world.time / 6) * world.rules.spawnRate);
  const offset = world.rng.spawn.range(0, Math.PI * 2);
  const { x, y } = world.player;
  for (let i = 0; i < count; i++) {
    const a = offset + (i / count) * Math.PI * 2;
    const ex = x + Math.cos(a) * SURGE_RADIUS;
    const ey = y + Math.sin(a) * SURGE_RADIUS;
    // Points outside the arena are skipped, which leaves the wall side open.
    if (Math.abs(ex) > ARENA_HALF || Math.abs(ey) > ARENA_HALF) continue;
    addEnemy(world, 'drifter', ex, ey, hpScale(world.time));
  }
}

function spawnOne(world: World): void {
  // Always draw all three numbers so the sequence does not depend on pool state.
  const rng = world.rng.spawn;
  const angle = rng.range(0, Math.PI * 2);
  const dist = rng.range(SPAWN_MIN, SPAWN_MAX) * (world.time < OPENING_SECONDS ? OPENING_SCALE : 1);
  const kind = pickKind(world.time, rng.next());
  if (world.enemies.count >= MAX_ALIVE * world.rules.spawnRate) return;
  const { x, y } = world.player;
  let dx = Math.cos(angle) * dist;
  let dy = Math.sin(angle) * dist;
  // Outside the arena: mirror to the other side of the player.
  if (Math.abs(x + dx) > ARENA_HALF) dx = -dx;
  if (Math.abs(y + dy) > ARENA_HALF) dy = -dy;
  addEnemy(world, kind, x + dx, y + dy, hpScale(world.time));
}

/**
 * Debug: fills the view with tough enemies for performance checks, and makes the
 * player invulnerable. Uses its own RNG so the run's spawn stream is untouched.
 */
export function spawnStress(world: World, count: number): void {
  const rng = createRng(world.seed, `stress${world.tick}`);
  world.godMode = true;
  world.cheated = true;
  for (let i = 0; i < count; i++) {
    const roll = rng.next();
    const kind: EnemyKind = roll < 0.05 ? 'bulwark' : roll < 0.3 ? 'dart' : 'drifter';
    addEnemy(world, kind, world.player.x + rng.range(-750, 750), world.player.y + rng.range(-420, 420), 1000);
  }
}
