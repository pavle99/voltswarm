/** The line that says an Amplify was given without stopping the game. */
import { DT } from "../../sim/constants.ts";
import type { World } from "../../sim/types.ts";
import { el } from "../dom.ts";
import { icon } from "../icons.ts";
import { weaponName } from "../mod-text.ts";

const SHOWN_SECONDS = 2.5;

export function quietLine() {
  const root = el("div", "vs-quiet");
  root.setAttribute("role", "status");
  root.hidden = true;
  let shown = "";
  return {
    root,
    update(world: World): void {
      const { quiet } = world;
      const fresh = quiet !== null && (world.tick - quiet.tick) * DT < SHOWN_SECONDS;
      const next = fresh ? `Amplify ${weaponName(world, quiet.id)} +${Math.round(quiet.bonus * 100)}%` : "";
      if (next === shown) return;
      shown = next;
      root.hidden = !fresh;
      if (fresh) root.replaceChildren(icon(world.weapons.find((w) => w.id === quiet.id)?.evolved ?? quiet.id), next);
    },
  };
}
