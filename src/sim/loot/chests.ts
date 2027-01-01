/** The chest an elite leaves behind, holding free upgrades. */
import { clampToArena } from "../arena.ts";
import { pushOut } from "../terrain/cover.ts";
import type { World } from "../types.ts";

/** How close the player's centre must get to a chest. */
const OPEN_DISTANCE = 44;
/** Odds that a chest holds three upgrades, or at least two. */
const CHEST_THREE = 0.03;
const CHEST_TWO = 0.2;
/** A rich chest always holds two, and this often three. */
const RICH_THREE = 0.25;

/** How many upgrades a chest holds. roll is uniform in [0, 1). */
function chestSize(roll: number, rich: boolean): number {
  if (roll < (rich ? RICH_THREE : CHEST_THREE)) return 3;
  return rich || roll < CHEST_TWO ? 2 : 1;
}

/** `affix` is the fallen elite's types (affixCodes), for whoever reads the event. */
export function dropChest(world: World, x: number, y: number, rich = false, affix = 0): void {
  const chest = world.chests.acquire();
  if (!chest) return;
  chest.x = clampToArena(x, 24);
  chest.y = clampToArena(y, 24);
  pushOut(world.terrain, chest, 24);
  chest.px = chest.x;
  chest.py = chest.y;
  chest.rich = rich;
  // Rolled now, so the chest can show what it holds.
  chest.size = chestSize(world.rng.chest.next(), rich);
  chest.dead = false;
  world.events.push("eliteDown", chest.x, chest.y, affix);
}

export function updateChests(world: World): void {
  const { chests, player } = world;
  for (let i = chests.count - 1; i >= 0; i--) {
    const chest = chests.items[i];
    if ((chest.x - player.x) ** 2 + (chest.y - player.y) ** 2 >= OPEN_DISTANCE ** 2) continue;
    world.events.push("chest", chest.x, chest.y);
    chests.release(i);
    world.pendingChests++;
    world.chestSizes.push(chest.size || (chest.rich ? 2 : 1));
  }
}
