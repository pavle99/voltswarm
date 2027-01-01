import { checkRunEnd, updateBosses } from "./bosses/boss.ts";
import { settleMiniBoss, updateMiniBoss } from "./bosses/reaver.ts";
import { removeDeadEnemies } from "./combat.ts";
import { DT } from "./constants.ts";
import { updateDash } from "./dash.ts";
import { updateDecoys } from "./decoy/decoy.ts";
import { updateEliteBlasts } from "./enemies/affixes.ts";
import { updateElites } from "./enemies/elites.ts";
import { damagePlayerOnContact, updateEnemies } from "./enemies/enemies.ts";
import { updateSpawner } from "./enemies/spawner.ts";
import { updateSwarms } from "./enemies/swarms.ts";
import { updateFloor } from "./floor/discharge.ts";
import { updateChests } from "./loot/chests.ts";
import { updateGems } from "./loot/gems.ts";
import { tickBuffs, updatePickups } from "./loot/pickups.ts";
import { updateMods } from "./mods/update.ts";
import { updateShockwave } from "./passives/shockwave.ts";
import { movePlayer } from "./player.ts";
import { regen } from "./repair.ts";
import { updateShots } from "./shots.ts";
import { updateSites } from "./sites.ts";
import { updateReactors } from "./terrain/reactors.ts";
import { updateTrait } from "./traits/traits.ts";
import type { Input, World } from "./types.ts";
import { updateMythics } from "./upgrades/mythics.ts";
import { openPending, openWaiting } from "./upgrades/upgrades.ts";
import { updateWeapons } from "./weapons/update.ts";

/** Advances the simulation by one fixed tick. Does nothing unless playing. */
export function step(world: World, input: Input): void {
  if (world.status !== "playing") return;
  world.tick++;
  world.time = world.tick * DT;
  world.queue.hold = input.hold === true;
  world.queue.pick = input.pick === true;
  tickBuffs(world);
  // Before anything can hit: it never brings back a ship that just died.
  regen(world);
  movePlayer(world, input);
  updateSpawner(world);
  updateElites(world);
  updateSwarms(world);
  updateSites(world);
  updateEnemies(world);
  updateBosses(world);
  updateMiniBoss(world);
  updateFloor(world);
  updateWeapons(world);
  updateDash(world);
  updateDecoys(world);
  updateTrait(world);
  updateShockwave(world);
  damagePlayerOnContact(world);
  updateShots(world);
  updateEliteBlasts(world);
  updatePickups(world);
  updateGems(world);
  updateChests(world);
  updateMythics(world);
  updateMods(world);
  updateReactors(world);
  checkRunEnd(world);
  settleMiniBoss(world);
  // Last, because the grid holds indexes into the enemy pool.
  removeDeadEnemies(world);
  if (world.status === "playing") openPending(world);
  if (input.open) openWaiting(world);
}
