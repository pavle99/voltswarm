import { DT } from "../constants.ts";
import { OVERLOAD } from "../mods/tuning.ts";
import type { World, WeaponId, WeaponState } from "../types.ts";
import { updateArc } from "./arc.ts";
import { updateDrones } from "./drones.ts";
import { updateHarpoon } from "./harpoon.ts";
import { updateLance } from "./lance.ts";
import { updateMines } from "./mines.ts";
import { updateOrbit } from "./orbit.ts";
import { updatePulse, updateRings } from "./pulse.ts";
import { updateWake } from "./wake.ts";

const UPDATE: Record<WeaponId, (world: World, weapon: WeaponState) => void> = {
  arc: updateArc,
  drones: updateDrones,
  harpoon: updateHarpoon,
  lance: updateLance,
  mines: updateMines,
  orbit: updateOrbit,
  pulse: updatePulse,
  wake: updateWake,
};

export function updateWeapons(world: World): void {
  for (const weapon of world.weapons) {
    // Overload stretches every recharge the weapon waits out.
    weapon.timer -= weapon.mods?.includes("overload") ? DT * OVERLOAD.rate : DT;
    UPDATE[weapon.id](world, weapon);
  }
  updateRings(world);
}
