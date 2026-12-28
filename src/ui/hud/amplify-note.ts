/** Says by the ship that an Amplify or a Repair was given without stopping the game. */
import "./amplify-note.css";
import type { WeaponId, World } from "../../sim/types.ts";
import { el } from "../dom.ts";
import { icon } from "../icons.ts";
import { weaponName } from "../mod-text.ts";
import type { Point } from "../types.ts";
import { AmplifyTally, type Gain } from "./amplify-tally.ts";

export function amplifyNote() {
  const root = el("div", "vs-amplified");
  root.setAttribute("role", "status");
  root.hidden = true;
  const tally = new AmplifyTally();
  /** The number on each weapon's line. Only it changes as gains add up, so the note never blinks. */
  const values = new Map<WeaponId | "heal", HTMLElement>();

  function valueFor(world: World, id: WeaponId | "heal"): HTMLElement {
    const known = values.get(id);
    if (known) return known;
    const value = el("b");
    const art = id === "heal" ? id : (world.weapons.find((w) => w.id === id)?.evolved ?? id);
    const name = id === "heal" ? "Repair" : `${weaponName(world, id)} damage`;
    root.append(el("span", "vs-amplified-line", icon(art), el("span", "", name), value));
    values.set(id, value);
    return value;
  }

  const reads = (id: WeaponId | "heal", { amount, times }: Gain): string => {
    const total = id === "heal" ? `+${amount} HP` : `+${Math.round(amount * 100)}%`;
    return times > 1 ? `${total} ×${times}` : total;
  };

  function redraw(world: World): void {
    root.hidden = tally.gains.size === 0;
    if (root.hidden) {
      values.clear();
      root.replaceChildren();
    }
    for (const [id, gain] of tally.gains) valueFor(world, id).textContent = reads(id, gain);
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
