import { DT } from './constants.ts';
import { damagePlayerOnContact, updateEnemies } from './enemies.ts';
import { movePlayer } from './player.ts';
import { updateSpawner } from './spawner.ts';
import type { Input, World } from './types.ts';

/** Advances the simulation by one fixed tick. Does nothing unless playing. */
export function step(world: World, input: Input): void {
  if (world.status !== 'playing') return;
  world.tick++;
  world.time = world.tick * DT;
  movePlayer(world, input);
  updateSpawner(world);
  updateEnemies(world);
  damagePlayerOnContact(world);
}
