/** How far a weapon is from evolving, as the HUD words it. No DOM, so it can be tested in Node. */
import { canEvolve, EVOLUTION_PASSIVE, EVOLUTIONS } from '../sim/evolutions.ts';
import type { WeaponState, World } from '../sim/types.ts';
import { PASSIVE_INFO, WEAPON_INFO } from '../sim/upgrades.ts';

/**
 * `locked`: neither half yet. `passive`: the passive is owned, levels are missing.
 * `maxed`: the weapon is maxed, the passive is missing.
 */
export type EvolveState = 'locked' | 'passive' | 'maxed' | 'ready' | 'evolved';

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
  if (weapon.evolved) return row('evolved', `Evolved ${name}`, EVOLUTIONS[weapon.evolved].name);
  if (canEvolve(world, weapon)) return row('ready', '★ Ready to evolve: next level-up');
  if (level >= max) return row('maxed', `Needs ${needs} to evolve`);
  if ((world.passives[passive] ?? 0) > 0) return row('passive', `✓ ${needs} · evolves at Lv ${max}`);
  return row('locked', `Evolves at Lv ${max} with ${needs}`);
}
