import type { WeaponId, WeaponState, World } from "../sim/types.ts";
/** How far a weapon is from evolving, as the HUD words it. No DOM, so it can be tested in Node. */
import { canEvolve, canReach, EVOLUTION_PASSIVE, EVOLUTIONS, formsOf } from "../sim/upgrades/evolutions.ts";
import { PASSIVE_INFO } from "../sim/upgrades/passive-info.ts";
import { WEAPON_INFO } from "../sim/upgrades/weapon-info.ts";

/**
 * `locked`: neither half yet. `passive`: the passive is owned, levels are missing.
 * `maxed`: the weapon is maxed, the passive is missing. `blocked`: this run can't bring the missing half.
 */
export type EvolveState = "blocked" | "locked" | "passive" | "maxed" | "ready" | "evolved";

export interface WeaponProgress {
  state: EvolveState;
  /** The evolved form's name once taken. */
  name: string;
  level: number;
  max: number;
  note: string;
}

/** Why this weapon can't evolve any more in this run, or null while it still can. */
export function evolutionBlock(world: World, id: WeaponId): string | null {
  if (canReach(world, id)) return null;
  const passive = EVOLUTION_PASSIVE[id];
  if (world.banished.has(passive) && !world.passives[passive]) return `${PASSIVE_INFO[passive].name} is banished`;
  if (world.banished.has(id)) return `${WEAPON_INFO[id].name} is banished`;
  return `no slot left for ${PASSIVE_INFO[passive].name}`;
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
  const forms = formsOf(world.loadout, weapon.id).length;
  if (canEvolve(world, weapon)) return row("ready", `★ Next level-up: choose 1 of ${forms} forms`);
  const blocked = evolutionBlock(world, weapon.id);
  if (blocked) return row("blocked", `Can't evolve: ${blocked}`);
  if (level >= max) return row("maxed", `Needs ${needs} to evolve`);
  if ((world.passives[passive] ?? 0) > 0) return row("passive", `✓ ${needs} · Lv ${max}: pick 1 of ${forms} forms`);
  return row("locked", `Lv ${max} + ${needs}: pick 1 of ${forms} forms`);
}
