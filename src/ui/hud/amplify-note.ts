/** Says by the ship that an Amplify was given without stopping the game. */
import "./amplify-note.css";
import type { WeaponId, World } from "../../sim/types.ts";
import { el } from "../dom.ts";
import { icon } from "../icons.ts";
import { weaponName } from "../mod-text.ts";
import type { Point } from "../types.ts";
import { AmplifyTally } from "./amplify-tally.ts";

export function amplifyNote() {
  const root = el("div", "vs-amplified");
  root.setAttribute("role", "status");
  root.hidden = true;
  const tally = new AmplifyTally();
  /** The number on each weapon's line. Only it changes as gains add up, so the note never blinks. */
  const values = new Map<WeaponId, HTMLElement>();

  function valueFor(world: World, id: WeaponId): HTMLElement {
    const known = values.get(id);
    if (known) return known;
    const value = el("b");
    const art = world.weapons.find((w) => w.id === id)?.evolved ?? id;
    root.append(el("span", "vs-amplified-line", icon(art), el("span", "", `${weaponName(world, id)} damage`), value));
    values.set(id, value);
    return value;
  }

  function redraw(world: World): void {
    root.hidden = tally.gains.size === 0;
    if (root.hidden) {
      values.clear();
      root.replaceChildren();
    }
    for (const [id, gain] of tally.gains) valueFor(world, id).textContent = `+${Math.round(gain * 100)}%`;
  }

  return {
    root,
    /** `dt` is real seconds, 0 while the run stands still. */
    update(world: World, dt: number, ship: Point): void {
      if (tally.update(world, dt)) redraw(world);
      // It would show through behind the cards. The clock stands still meanwhile, so no time is lost.
      root.classList.toggle("vs-behind-cards", world.status === "levelup" || world.status === "chest");
      // The camera leans away from the ship as a boss arrives.
      if (!root.hidden) root.style.translate = `calc(-50% + ${Math.round(ship.x)}px) ${Math.round(ship.y)}px`;
    },
  };
}
