/** Stand-in for mines: hits the closest enemy, so everything around it can be built. */
import { cooldown, damageEnemy } from "../combat.ts";
import type { World, WeaponState } from "../types.ts";
import { toughest } from "./focus.ts";

export function mineStats(level: number) {
  return { damage: 10 + 5 * (level - 1), mines: level, blast: 60 + 5 * level, cooldown: 1 - 0.1 * (level - 1) };
}

export function updateMines(world: World, weapon: WeaponState): void {
  if (weapon.timer > 0) return;
  const stats = mineStats(weapon.level);
  const target = toughest(world, 300);
  weapon.timer = cooldown(world, stats.cooldown);
  if (target) damageEnemy(world, target, stats.damage * weapon.boost, "mines");
}
