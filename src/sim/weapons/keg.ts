/** Powder Keg: the Harpoon's signature mod. A catch explodes when its harpoon lets go of it. */
import { modDamage } from "../combat.ts";
import { touches } from "../enemies/enemy-core.ts";
import { eachNear } from "../near.ts";
import type { World, WeaponState } from "../types.ts";
import type { Hook } from "./hook-state.ts";

/** The blast does `share` of one of the harpoon's hits to everything within `radius`, plus the catch's size. */
const KEG = { radius: 80, share: 1 };

/**
 * Sets off the keg if this harpoon holds, or has just lost, a catch. `damage` is one hit of the weapon.
 * It goes off where the harpoon is: by then the enemy itself may be gone.
 */
export function letGo(world: World, weapon: WeaponState, h: Hook, damage: number): void {
  if (h.size <= 0 || !weapon.mods?.includes("keg")) return;
  const radius = KEG.radius + h.size;
  const { x, y } = h;
  eachNear(world, x, y, radius, (e) => {
    if (!e.dead && touches(e, x, y, radius)) modDamage(world, e, damage * h.share * KEG.share, "harpoon");
  });
  world.events.push("fire", x, y, radius, "kegblast");
}
