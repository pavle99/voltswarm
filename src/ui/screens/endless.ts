/** The end of the endless part of a won run. */
import type { EndlessResult } from "../../sim/meta/endless.ts";
import type { World } from "../../sim/types.ts";
import { button, el, formatTime } from "../dom.ts";
import { heading } from "../pieces.ts";
import type { UiCallbacks } from "../types.ts";

export function endlessPanel(world: World, result: EndlessResult, callbacks: UiCallbacks): HTMLElement {
  return el(
    "div",
    "vs-panel vs-summary vs-lost",
    heading("h2", "Swarm prevails"),
    el("p", "vs-muted", `${formatTime(result.seconds)} past the boss, level ${world.player.level}`),
    el(
      "div",
      "vs-row",
      button("vs-button vs-primary", () => callbacks.onRestart(""), "Play again"),
      button("vs-button", () => callbacks.onMenu(), "Main menu"),
    ),
  );
}
