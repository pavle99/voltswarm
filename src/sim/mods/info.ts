/** What the weapon mods are, and which weapon takes which. */
import type { WeaponId, WeaponState } from "../types.ts";

export type ModId =
  | "echo"
  | "cinders"
  | "overload"
  | "repulsor"
  | "fracture"
  | "chill"
  | "splinter"
  | "cull"
  | "leech"
  | "opener";

export const MOD_INFO: Record<ModId, { name: string; description: string }> = {
  echo: { name: "Echo", description: "Hits land again a moment later for 12%." },
  cinders: { name: "Cinders", description: "Kills leave a burning spot for 2 s." },
  overload: { name: "Overload", description: "Hits 45% harder, fires 15% slower." },
  repulsor: { name: "Repulsor", description: "Hits shove back enemies that get close." },
  fracture: { name: "Fracture", description: "Every 6th hit on an enemy bursts around it." },
  chill: { name: "Chill", description: "Hits slow enemies down." },
  splinter: { name: "Splinter", description: "Every 5th hit jumps to a second enemy." },
  cull: { name: "Cull", description: "Finishes off enemies below 7% health." },
  leech: { name: "Leech", description: "Every 110th kill repairs 1 HP." },
  opener: { name: "Opener", description: "+35% damage to enemies above 70% health." },
};
export const MOD_IDS = Object.keys(MOD_INFO) as ModId[];

export const MODS_PER_WEAPON = 2;

/** Orbit's blades have no recharge to slow down, and they shove already. */
const NEVER: Partial<Record<ModId, readonly WeaponId[]>> = { overload: ["orbit"], repulsor: ["orbit"] };

export const suits = (mod: ModId, weapon: WeaponId): boolean => !NEVER[mod]?.includes(weapon);

/** Whether this weapon can still take this mod. */
export const takes = (weapon: WeaponState, mod: ModId): boolean =>
  (weapon.mods?.length ?? 0) < MODS_PER_WEAPON && !weapon.mods?.includes(mod) && suits(mod, weapon.id);
