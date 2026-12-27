/** A weapon's mods, wherever the weapon is shown. */
import { MOD_INFO } from "../sim/mods/info.ts";
import type { WeaponId, WeaponState, World } from "../sim/types.ts";
import { EVOLUTIONS } from "../sim/upgrades/evolutions.ts";
import { WEAPON_INFO } from "../sim/upgrades/weapon-info.ts";
import { el } from "./dom.ts";
import { icon } from "./icons.ts";

/** The name the weapon goes by now. */
export function weaponName(world: World | null, id: WeaponId): string {
  const evolved = world?.weapons.find((w) => w.id === id)?.evolved;
  return evolved ? EVOLUTIONS[evolved].name : WEAPON_INFO[id].name;
}

/** One line per mod, or nothing. */
export function modLines(weapon: WeaponState): HTMLElement[] {
  if (!weapon.mods?.length) return [];
  const lines = weapon.mods.map((id) => {
    const { name, description } = MOD_INFO[id];
    return el("li", "", icon(id), el("b", "", name), el("span", "", description));
  });
  return [el("ul", "vs-weapon-mods", ...lines)];
}
