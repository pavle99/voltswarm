/** Stand-in for drones: hits the closest enemy, so everything around it can be built. */
import { cooldown, damageEnemy } from "../combat.ts";
import type { World, WeaponState } from "../types.ts";
import { toughest } from "./focus.ts";

export function droneStats(level: number) {
  return { damage: 10 + 5 * (level - 1), drones: 1 + level, flight: 1 + 0.2 * level, cooldown: 1 - 0.1 * (level - 1) };
}

export function updateDrones(world: World, weapon: WeaponState): void {
  if (weapon.timer > 0) return;
  const stats = droneStats(weapon.level);
  const target = toughest(world, 300);
  weapon.timer = cooldown(world, stats.cooldown);
  if (target) damageEnemy(world, target, stats.damage * weapon.boost, "drones");
}
