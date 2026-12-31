/** Where a weapon's bonus damage came from, for its build card. */
import type { WeaponState, World } from "../sim/types.ts";

/** "Bonus from: level-up cards +64% · caches +32%", or nothing for a weapon without a bonus. */
export function bonusSources(world: World, weapon: WeaponState): string {
  const known: [string, number][] = [
    ["level-up cards", world.carded[weapon.id] ?? 0],
    ["caches", world.cached[weapon.id] ?? 0],
    ["automatic Amplifies", world.amplified[weapon.id] ?? 0],
  ];
  // A run saved before these were noted has a bonus that can't be told apart.
  const earlier = weapon.boost - 1 - known.reduce((sum, [, added]) => sum + added, 0);
  const parts = [...known, ["earlier", earlier] as const]
    .filter(([, added]) => Math.round(added * 100) > 0)
    .map(([name, added]) => `${name} +${Math.round(added * 100)}%`);
  return parts.length ? `Bonus from: ${parts.join(" · ")}` : "";
}
