/** Scarred: a hit that costs health takes some max HP with it, for the rest of the run. */
import { shieldCap } from "./repair.ts";
import { computeStats } from "./stats.ts";
import type { World } from "./types.ts";

export function scar(world: World): void {
  if (!world.rules.scarring) return;
  world.scars++;
  world.stats = computeStats(world);
  const p = world.player;
  p.maxHp = world.stats.maxHp;
  p.hp = Math.min(p.hp, p.maxHp);
  p.shield = Math.min(p.shield, shieldCap(world));
}
