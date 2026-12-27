/** The pause screen. */
import { SHIPS } from "../../sim/meta/meta.ts";
import { TRAITS } from "../../sim/traits/traits.ts";
import type { World } from "../../sim/types.ts";
import { damageList, modifierList } from "../build.ts";
import { button, el } from "../dom.ts";
import { upgradeDetails, weaponDetails } from "../item-cards.ts";
import { threatList } from "../meta.ts";
import { heading, section } from "../pieces.ts";
import { recipeList } from "../recipes.ts";
import { statList, statRows } from "../stats.ts";
import { runLabel } from "../threat.ts";
import type { UiCallbacks } from "../types.ts";
import { tabbed } from "./tabs.ts";

const ENDLESS_HINT =
  "Your win is already counted. Save & quit lets you carry on later. Restart gives up what endless has earned.";

/** The numbers, and what this run was started with. */
function statsPage(world: World): HTMLElement {
  const { threat } = world.loadout;
  return el(
    "div",
    "vs-section",
    statList(statRows(world)),
    section("Damage dealt", damageList(world)),
    ...(threat ? [section(`Threat ${threat}`, threatList(threat))] : []),
    ...(world.modifiers.length ? [section("Modifiers", modifierList(world.modifiers, "text"))] : []),
    el("p", "vs-seed-line", "Seed ", el("code", "", world.seed)),
  );
}

export function pausePanel(
  world: World,
  settings: HTMLElement,
  callbacks: UiCallbacks,
): { panel: HTMLElement; resume: HTMLButtonElement } {
  const resume = button("vs-button vs-primary", () => callbacks.onResume(), "Resume");
  const { stage, threat, ship } = world.loadout;
  const trait = TRAITS[ship];
  const panel = tabbed(
    el(
      "div",
      "vs-panel vs-pause",
      heading("h2", "Paused"),
      el("p", "vs-muted", `${runLabel(stage, threat)}${world.endless ? " · Endless" : ""}`),
      el("p", "vs-hint", el("b", "", `${SHIPS[ship].name} · ${trait.name}: `), trait.description),
      el(
        "div",
        "vs-row",
        resume,
        button("vs-button", () => callbacks.onRestart(""), "Restart"),
        button("vs-button", () => callbacks.onMenu(), "Save & quit"),
      ),
      ...(world.endless ? [el("p", "vs-muted vs-hint", ENDLESS_HINT)] : []),
    ),
    [
      ["Weapons", weaponDetails(world)],
      ["Upgrades", upgradeDetails(world)],
      ["Evolutions", recipeList(world)],
      ["Stats", statsPage(world)],
      ["Settings", settings],
    ],
  );
  return { panel, resume };
}
