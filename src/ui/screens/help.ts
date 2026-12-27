/** The How to play screen. */
import { PICKUP_INFO } from "../../sim/loot/pickup-info.ts";
import type { PickupKind } from "../../sim/types.ts";
import { el } from "../dom.ts";
import { icon } from "../icons.ts";
import { heading, scroller, section } from "../pieces.ts";

const CONTROLS = [
  [["WASD", "Arrows"], "Move"],
  [["Space"], "Dash, blink or leap"],
  [["Esc", "P"], "Pause"],
  [["1", "2", "3"], "Pick upgrade"],
  [["R", "B", "C"], "Reroll / banish / lock"],
  [["Tab"], "Stats"],
  [["F"], "Game speed"],
  [["M"], "Mute"],
  [["K"], "Screen shake"],
  [["N"], "Damage numbers"],
  [["H"], "Health bars"],
  [["L"], "Flashing"],
  [["F3"], "Debug panel"],
  [["F4"], "Spawn 2000 enemies"],
  [["F6"], "Drop test pickups"],
] as const;

function controlsList(): HTMLElement {
  const list = el("dl", "vs-controls");
  for (const [keys, action] of CONTROLS) {
    list.append(el("dt", "", ...keys.map((k) => el("kbd", "", k))), el("dd", "", action));
  }
  return list;
}

function pickupLegend(): HTMLElement {
  const list = el("ul", "vs-legend");
  for (const [kind, info] of Object.entries(PICKUP_INFO) as [PickupKind, { name: string; description: string }][]) {
    list.append(
      el("li", `vs-pickup-${kind}`, icon(kind), el("span", "", el("b", "", info.name), ` ${info.description}`)),
    );
  }
  return list;
}

export function helpPanel(back: HTMLElement): HTMLElement {
  return el(
    "div",
    "vs-panel vs-menu vs-help",
    heading("h2", "How to play"),
    el(
      "p",
      "vs-muted",
      "Move and let your weapons fire. Take gems to level up and pick upgrades. A level 5 weapon with its matching passive can evolve.",
    ),
    scroller(el("div", "vs-columns vs-info", section("Controls", controlsList()), section("Pickups", pickupLegend()))),
    back,
  );
}
