/** The How to play screen. */
import { PICKUP_INFO } from "../../sim/loot/pickup-info.ts";
import type { PickupKind } from "../../sim/types.ts";
import { el } from "../dom.ts";
import { icon } from "../icons.ts";
import { heading, scroller, section } from "../pieces.ts";

const CONTROLS = [
  [["WASD", "Arrows"], "Move"],
  [["Space"], "Ship ability: dash, blink, leap or decoy"],
  [["Esc", "P"], "Pause"],
  [["1", "2", "3"], "Pick upgrade"],
  [["E"], "Open waiting level-ups"],
  [["R", "B", "C"], "Reroll / banish / lock"],
  [["Tab"], "Stats"],
  [["T"], "Damage panel"],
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

const MAP_THINGS: readonly (readonly [name: string, text: string])[] = [
  [
    "Elites",
    "make the attack of their type before they can be destroyed (not in endless): white brackets show it. Watch for the mark and fly out of it.",
  ],
  ["Cover", "stops enemy shots. You and the swarm go round it, and your ability carries you over."],
  ["Reactors", "wake at 1:30 and charge as enemies die near them. Touch a full one, then get clear of the blast."],
  [
    "Shrines",
    "trade health for the Mythic they name. It goes into the fourth slot, which is only for shrines. A later shrine replaces that one, never a Mythic you chose at a level.",
  ],
];

function mapLegend(): HTMLElement {
  const list = el("ul", "vs-legend");
  for (const [name, text] of MAP_THINGS) list.append(el("li", "", el("span", "", el("b", "", name), ` ${text}`)));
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
      "Move and let your weapons fire. Take gems to level up and pick upgrades. A level 5 weapon with its matching passive can evolve. With everything built, some level-ups are an Overdrive: reroll, banish and lock work there too, and a card locked there waits for the next Overdrive. With Open level-ups yourself on in the settings, level-ups wait, caches don't: press E or click the badge to choose, and Later or Esc keeps the rest.",
    ),
    scroller(
      el(
        "div",
        "vs-columns vs-info",
        section("Controls", controlsList()),
        section("Pickups", pickupLegend()),
        section("On the map", mapLegend()),
      ),
    ),
    back,
  );
}
