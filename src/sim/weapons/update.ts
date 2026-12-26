import { DT } from "../constants.ts";
import type { World, WeaponId, WeaponState } from "../types.ts";
import { updateArc } from "./arc.ts";
import { updateLance } from "./lance.ts";
import { updateOrbit } from "./orbit.ts";
import { updatePulse, updateRings } from "./pulse.ts";
import { updateWake } from "./wake.ts";

const UPDATE: Record<WeaponId, (world: World, weapon: WeaponState) => void> = {
  arc: updateArc,
  lance: updateLance,
  orbit: updateOrbit,
  pulse: updatePulse,
  wake: updateWake,
};

export function updateWeapons(world: World): void {
  for (const weapon of world.weapons) {
    weapon.timer -= DT;
    UPDATE[weapon.id](world, weapon);
  }
  updateRings(world);
}
