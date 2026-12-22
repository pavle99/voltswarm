import { ARENA_HALF, DT } from './constants.ts';
import { addEnemy } from './enemies.ts';
import { createRng } from './rng.ts';
import type { EnemyKind, World } from './types.ts';

/** Past the corner of the view up to roughly 21:9, so nothing pops into sight. */
const SPAWN_MIN = 1050;
const SPAWN_MAX = 1200;
/** Spawning pauses above this so a weak build is not buried forever. */
const MAX_ALIVE = 900;

/** Enemies per second at a given time. */
export function spawnRate(time: number): number {
  const minutes = time / 60;
  return 1.4 + minutes * 1.3 + minutes * minutes * 0.12;
}

export function hpScale(time: number): number {
  return 1 + time / 200;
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
  world.spawnBudget += spawnRate(world.time) * (world.bossSpawned ? 0.3 : 1) * DT;
  while (world.spawnBudget >= 1) {
    world.spawnBudget -= 1;
    spawnOne(world);
  }
}

function spawnOne(world: World): void {
  // Always draw all three numbers so the sequence does not depend on pool state.
  const rng = world.rng.spawn;
  const angle = rng.range(0, Math.PI * 2);
  const dist = rng.range(SPAWN_MIN, SPAWN_MAX);
  const kind = pickKind(world.time, rng.next());
  if (world.enemies.count >= MAX_ALIVE) return;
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
  for (let i = 0; i < count; i++) {
    const roll = rng.next();
    const kind: EnemyKind = roll < 0.05 ? 'bulwark' : roll < 0.3 ? 'dart' : 'drifter';
    addEnemy(world, kind, world.player.x + rng.range(-750, 750), world.player.y + rng.range(-420, 420), 1000);
  }
}
