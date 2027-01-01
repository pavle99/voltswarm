/** What dealt damage in a run: names, icons and order. No DOM, so it can be used in Node. */
import { TRAITS } from "../sim/traits/traits.ts";
import type { DamageSource, EvolutionId, World } from "../sim/types.ts";
import { EVOLUTIONS } from "../sim/upgrades/evolutions.ts";
import { MYTHIC_INFO } from "../sim/upgrades/mythics.ts";
import { WEAPON_INFO } from "../sim/upgrades/weapon-info.ts";
import type { IconName } from "./icons.ts";

/** Weapons and Mythics go by their own names. */
const SOURCE_NAMES: Partial<Record<string, string>> = {
  ...Object.fromEntries(Object.entries({ ...MYTHIC_INFO, ...WEAPON_INFO }).map(([id, { name }]) => [id, name])),
  bomb: "Overload",
  dash: "Dash",
  decoy: "Decoy",
  floor: "The floor",
  magnet: "Magnet shockwave",
  reactor: "Reactors",
};

const formOf = (world: World, id: DamageSource): EvolutionId | undefined =>
  world.weapons.find((w) => w.id === id)?.evolved;

export function sourceName(world: World, id: DamageSource): string {
  if (id === "trait") return TRAITS[world.loadout.ship].name;
  const form = formOf(world, id);
  return form ? EVOLUTIONS[form].name : SOURCE_NAMES[id]!;
}

/** Those without an icon of their own borrow one that fits. */
export function sourceIcon(world: World, id: DamageSource): IconName {
  if (id === "trait") return "overcharge";
  if (id === "dash") return "thrusters";
  if (id === "floor") return "grounding";
  return formOf(world, id) ?? id;
}

/** The colour its icon has in the HUD's build. */
export function sourceKind(world: World, id: DamageSource): "evolved" | "weapon" | "mythic" | "other" {
  if (id in WEAPON_INFO) return formOf(world, id) ? "evolved" : "weapon";
  return id !== "reactor" && id in MYTHIC_INFO ? "mythic" : "other";
}

/** Everything that did damage, biggest first. */
export const damageRows = ({ damageBy }: World): [DamageSource, number][] =>
  (Object.entries(damageBy) as [DamageSource, number][]).filter(([, v]) => v > 0).toSorted((a, b) => b[1] - a[1]);

export function damageTotal(damageBy: World["damageBy"]): number {
  let total = 0;
  for (const id in damageBy) total += damageBy[id as DamageSource]!;
  return total;
}
