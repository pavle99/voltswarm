/** Elites arrive on a timer; each leaves a chest holding free upgrades. */
import { ARENA_HALF, BOSS_SECONDS, ELITE_GAP_MAX, ELITE_GAP_MIN } from "./constants.ts";
import { addEnemy, makeElite } from "./enemies.ts";
import { clampToArena } from "./player.ts";
import { hpScale } from "./scaling.ts";
import { pickKind } from "./spawner.ts";
import type { World } from "./types.ts";

/** Just past the view, so the arrow has a moment to announce it. */
const SPAWN_DISTANCE = 880;
/** How close the player's centre must get to a chest. */
const OPEN_DISTANCE = 44;
/** Elites are drawn from the kinds this far ahead, so they also preview what is coming. */
const KIND_LEAD = 120;
/** None this close to the boss: its chest would come too late to matter. */
const LAST_CALL = 30;

export function updateElites(world: World): void {
  if (world.bossSpawned || world.time < world.nextElite || world.time > BOSS_SECONDS - LAST_CALL) return;
  const rng = world.rng.elite;
  const angle = rng.range(0, Math.PI * 2);
  const kind = pickKind(world.time + KIND_LEAD, rng.next(), world.loadout.stage);
  const gap = rng.range(ELITE_GAP_MIN, ELITE_GAP_MAX) * world.rules.eliteGap;
  const { x, y } = world.player;
  let dx = Math.cos(angle) * SPAWN_DISTANCE;
  let dy = Math.sin(angle) * SPAWN_DISTANCE;
  if (Math.abs(x + dx) > ARENA_HALF) dx = -dx;
  if (Math.abs(y + dy) > ARENA_HALF) dy = -dy;
  world.nextElite = world.time + gap;
  const e = addEnemy(world, kind, x + dx, y + dy, hpScale(world.time));
  if (!e) return;
  makeElite(e);
  world.events.push("elite", e.x, e.y, 0, e.kind);
}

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

export function dropChest(world: World, x: number, y: number, rich = false): void {
  const chest = world.chests.acquire();
  if (!chest) return;
  chest.x = chest.px = clampToArena(x, 24);
  chest.y = chest.py = clampToArena(y, 24);
  chest.rich = rich;
  // Rolled now, so the chest can show what it holds.
  chest.size = chestSize(world.rng.chest.next(), rich);
  chest.dead = false;
  world.events.push("eliteDown", chest.x, chest.y);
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
