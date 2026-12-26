import { checkRunEnd, updateBoss } from "./boss.ts";
import { updateChests } from "./chests.ts";
import { removeDeadEnemies } from "./combat.ts";
import { DT } from "./constants.ts";
import { updateDash } from "./dash.ts";
import { updateElites } from "./elites.ts";
import { damagePlayerOnContact, updateEnemies } from "./enemies.ts";
import { updateGems } from "./gems.ts";
import { updateMythics } from "./mythics.ts";
import { tickBuffs, updatePickups } from "./pickups.ts";
import { movePlayer } from "./player.ts";
import { updateShots } from "./shots.ts";
import { updateSites } from "./sites.ts";
import { updateSpawner } from "./spawner.ts";
import { updateSwarms } from "./swarms.ts";
import type { Input, World } from "./types.ts";
import { openPending } from "./upgrades.ts";
import { updateWeapons } from "./weapons/index.ts";

/** Advances the simulation by one fixed tick. Does nothing unless playing. */
export function step(world: World, input: Input): void {
  if (world.status !== "playing") return;
  world.tick++;
  world.time = world.tick * DT;
  tickBuffs(world);
  movePlayer(world, input);
  updateSpawner(world);
  updateElites(world);
  updateSwarms(world);
  updateSites(world);
  updateEnemies(world);
  updateBoss(world);
  updateWeapons(world);
  updateDash(world);
  damagePlayerOnContact(world);
  updateShots(world);
  updatePickups(world);
  updateGems(world);
  updateChests(world);
  updateMythics(world);
  checkRunEnd(world);
  // Last, because the grid holds indexes into the enemy pool.
  removeDeadEnemies(world);
  if (world.status === "playing") openPending(world);
}
