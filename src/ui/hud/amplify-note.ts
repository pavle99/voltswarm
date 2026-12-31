/** Says by the ship what was given or picked without stopping the game. */
import "./amplify-note.css";
import type { Offer, WeaponId, World } from "../../sim/types.ts";
import { el } from "../dom.ts";
import { icon, type IconName } from "../icons.ts";
import { weaponName } from "../mod-text.ts";
import type { Point } from "../types.ts";
import { AmplifyTally, type Gain, type Line } from "./amplify-tally.ts";

/** A weapon goes by the icon of the form it has now. */
const artOf = (world: World, id: Offer["id"]): IconName => world.weapons.find((w) => w.id === id)?.evolved ?? id;

const cardTitle = (world: World, card: Offer): [IconName, string] => [artOf(world, card.id), card.name];

const gainTitle = (world: World, id: WeaponId | "heal"): [IconName, string] => [
  artOf(world, id),
  id === "heal" ? "Repair" : `${weaponName(world, id)} damage`,
];

/** As many lines as fit under the ship. */
const LINES = 8;

export function amplifyNote() {
  const root = el("div", "vs-amplified");
  root.setAttribute("role", "status");
  root.hidden = true;
  const tally = new AmplifyTally();
  /** The number on each line. Only it changes as gains add up, so the note never blinks. */
  const values = new Map<Line, HTMLElement>();
  /** How many lines there was no room for. */
  const more = el("span", "vs-amplified-more");

  function valueFor(world: World, line: Line, { card }: Gain): HTMLElement {
    const known = values.get(line);
    if (known) return known;
    const value = el("b");
    const [art, name] = card ? cardTitle(world, card) : gainTitle(world, line as WeaponId | "heal");
    root.append(el("span", "vs-amplified-line", icon(art), el("span", "", name), value));
    values.set(line, value);
    return value;
  }

  const gained = (line: Line, { amount, card }: Gain): string => {
    if (!card) return line === "heal" ? `+${amount} HP` : `+${Math.round(amount * 100)}%`;
    if (card.kind === "evolution") return "evolved";
    return card.isNew ? "new" : `Lv ${card.level}`;
  };

  const reads = (line: Line, gain: Gain): string =>
    gain.times > 1 ? `${gained(line, gain)} ×${gain.times}` : gained(line, gain);

  function redraw(world: World): void {
    root.hidden = tally.gains.size === 0;
    if (root.hidden) {
      values.clear();
      root.replaceChildren();
    }
    let left = 0;
    for (const [line, gain] of tally.gains) {
      if (!values.has(line) && values.size >= LINES) left++;
      else valueFor(world, line, gain).textContent = reads(line, gain);
    }
    more.textContent = `+${left} more`;
    if (left > 0) root.append(more);
    else more.remove();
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
