/** The Evolutions page: what each weapon needs, and the forms to choose from. */
import type { EvolutionId, WeaponId, World } from "../sim/types.ts";
import { canReach, EVOLUTION_PASSIVE, EVOLUTIONS, formsOf } from "../sim/upgrades/evolutions.ts";
import { PASSIVE_INFO } from "../sim/upgrades/passive-info.ts";
import { WEAPON_INFO } from "../sim/upgrades/weapon-info.ts";
import { el } from "./dom.ts";
import { icon } from "./icons.ts";
import { ownedPassives, WEAPON_IDS } from "./ids.ts";
import { evolutionBlock } from "./progress.ts";

const need = (met: boolean, text: string): HTMLElement =>
  el("span", met ? "vs-need vs-met" : "vs-need", `${met ? "✓" : "○"} ${text}`);

/** The two halves of a recipe not yet taken. */
function recipeNeeds(world: World, id: WeaponId, level: number, blocked: string | null): HTMLElement[] {
  const passive = EVOLUTION_PASSIVE[id];
  const max = WEAPON_INFO[id].maxLevel;
  return [
    need(level >= max, `Lv ${max}${level && level < max ? ` (now ${level})` : ""}`),
    need(ownedPassives(world).includes(passive), PASSIVE_INFO[passive].name),
    el("span", "vs-recipe-pick", blocked ? `✕ ${blocked}` : "then choose one"),
  ];
}

function formState(path: EvolutionId, taken: EvolutionId | null | undefined, blocked: boolean): string {
  if (!taken) return blocked ? " vs-passed" : "";
  return taken === path ? " vs-taken" : " vs-passed";
}

function recipeForm(path: EvolutionId, taken: EvolutionId | null | undefined, blocked: boolean): HTMLElement {
  const { name, description } = EVOLUTIONS[path];
  return el(
    "div",
    `vs-form${formState(path, taken, blocked)}`,
    icon(path),
    el("b", "", name),
    el("p", "", description),
  );
}

function recipe(world: World, id: WeaponId): HTMLElement {
  const { evolved: taken, level = 0 } = world.weapons.find((w) => w.id === id) ?? {};
  const blocked = evolutionBlock(world, id);
  return el(
    "li",
    "",
    el(
      "div",
      "vs-recipe-head",
      el("b", "", WEAPON_INFO[id].name),
      ...(taken ? [el("span", "vs-need vs-met", "★ Evolved")] : recipeNeeds(world, id, level, blocked)),
    ),
    el("div", "vs-forms", ...formsOf(world.loadout, id).map((path) => recipeForm(path, taken, blocked !== null))),
  );
}

/** Every recipe the run can reach, and how far along it is. An owned weapon that can't evolve says why. */
export function recipeList(world: World): HTMLElement {
  const ids = WEAPON_IDS.filter((id) => canReach(world, id) || world.weapons.some((w) => w.id === id));
  return el("ul", "vs-recipes", ...ids.map((id) => recipe(world, id)));
}
