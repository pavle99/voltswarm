import type { WeaponState, World } from "../sim/types.ts";
/** How far a weapon is from evolving, as the HUD words it. No DOM, so it can be tested in Node. */
import { canEvolve, EVOLUTION_PASSIVE, EVOLUTIONS } from "../sim/upgrades/evolutions.ts";
import { PASSIVE_INFO } from "../sim/upgrades/upgrades.ts";
import { WEAPON_INFO } from "../sim/upgrades/weapon-info.ts";

/**
 * `locked`: neither half yet. `passive`: the passive is owned, levels are missing.
 * `maxed`: the weapon is maxed, the passive is missing.
 */
export type EvolveState = "locked" | "passive" | "maxed" | "ready" | "evolved";

export interface WeaponProgress {
  state: EvolveState;
  /** The evolved form's name once taken. */
  name: string;
  level: number;
  max: number;
  note: string;
}

export function weaponProgress(world: World, weapon: WeaponState): WeaponProgress {
  const { name, maxLevel: max } = WEAPON_INFO[weapon.id];
  const { level } = weapon;
  const passive = EVOLUTION_PASSIVE[weapon.id];
  const needs = PASSIVE_INFO[passive].name;
  const row = (state: EvolveState, note: string, shown = name): WeaponProgress => ({
    state,
    name: shown,
    level,
    max,
    note,
  });
  if (weapon.evolved) return row("evolved", `Evolved ${name}`, EVOLUTIONS[weapon.evolved].name);
  if (canEvolve(world, weapon)) return row("ready", "★ Next level-up: choose 1 of 2 forms");
  if (level >= max) return row("maxed", `Needs ${needs} to evolve`);
  if ((world.passives[passive] ?? 0) > 0) return row("passive", `✓ ${needs} · Lv ${max}: pick 1 of 2 forms`);
  return row("locked", `Lv ${max} + ${needs}: pick 1 of 2 forms`);
}
