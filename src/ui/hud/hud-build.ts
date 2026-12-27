/** The build in the corner of the HUD: weapons, passives and mythics as icons with hover cards. */
import { MOD_INFO } from "../../sim/mods/info.ts";
import type { MythicId, PassiveId, WeaponId, WeaponState, World } from "../../sim/types.ts";
import { MYTHIC_INFO } from "../../sim/upgrades/mythics.ts";
import { SLOTS, slotsUsed } from "../../sim/upgrades/slots.ts";
import { PASSIVE_INFO } from "../../sim/upgrades/upgrades.ts";
import { pips } from "../build.ts";
import { el } from "../dom.ts";
import { icon } from "../icons.ts";
import { ownedPassives } from "../ids.ts";
import { itemCard } from "../item-cards.ts";
import { weaponProgress, type EvolveState } from "../progress.ts";

const tip = (world: World, id: WeaponId | PassiveId | MythicId): HTMLElement =>
  el("div", "vs-tip", itemCard(world, id));

/** One icon in the HUD; its name and the rest are in the hover card. */
function hudTile(world: World, id: WeaponId | PassiveId | MythicId, className: string, label: string): HTMLElement {
  const tile = el("li", className, tip(world, id));
  tile.setAttribute("aria-label", label);
  return tile;
}

function weaponMarks(state: EvolveState, level: number, max: number): Node[] {
  if (state === "evolved") return [el("b", "", "★")];
  return [pips(level, max), ...(state === "ready" ? [el("b", "", "●")] : [])];
}

const modNames = ({ mods = [] }: WeaponState): string =>
  mods.length ? `. Mods: ${mods.map((id) => MOD_INFO[id].name).join(", ")}` : "";

/** A small mark for each mod, down the tile's other corner. */
function modMarks({ mods = [] }: WeaponState): Node[] {
  return mods.length ? [el("span", "vs-hud-weapon-mods", ...mods.map((id) => icon(id)))] : [];
}

function hudWeapon(world: World, w: WeaponState): HTMLElement {
  const { state, name, level, max, note } = weaponProgress(world, w);
  const tile = hudTile(
    world,
    w.id,
    `vs-hud-weapon vs-weapon vs-state-${state}`,
    `${name}, level ${level}. ${note}${modNames(w)}`,
  );
  tile.prepend(icon(w.evolved ?? w.id), ...weaponMarks(state, level, max), ...modMarks(w));
  return tile;
}

function hudPassive(world: World, id: PassiveId): HTMLElement {
  const level = world.passives[id]!;
  const { name, maxLevel } = PASSIVE_INFO[id];
  const tile = hudTile(world, id, "vs-hud-item vs-passive", `${name}, level ${level} of ${maxLevel}`);
  tile.prepend(icon(id), el("b", "", level < maxLevel ? String(level) : "✓"));
  return tile;
}

function hudMythic(world: World, id: MythicId): HTMLElement {
  const tile = hudTile(world, id, "vs-hud-item vs-mythic", MYTHIC_INFO[id].name);
  tile.prepend(icon(id));
  return tile;
}

/** Faint outlines for the slots still free. */
function emptySlots(world: World, kind: keyof typeof SLOTS, className: string): HTMLElement[] {
  return Array.from({ length: Math.max(0, SLOTS[kind] - slotsUsed(world, kind)) }, () => {
    const slot = el("li", `${className} vs-empty`);
    slot.setAttribute("aria-label", `Empty ${kind} slot`);
    return slot;
  });
}

/** The HUD's build as icons: weapons, passives and mythics, a row each, with their free slots. */
export function hudBuild(world: World): HTMLElement[] {
  const weapons = el(
    "ul",
    "vs-hud-weapons",
    ...world.weapons.map((w) => hudWeapon(world, w)),
    ...emptySlots(world, "weapon", "vs-hud-weapon"),
  );
  const items = el(
    "ul",
    "vs-hud-items",
    ...ownedPassives(world).map((id) => hudPassive(world, id)),
    ...emptySlots(world, "passive", "vs-hud-item"),
  );
  const mythics = el(
    "ul",
    "vs-hud-mythics",
    ...world.mythics.map((id) => hudMythic(world, id)),
    ...emptySlots(world, "mythic", "vs-hud-item"),
  );
  return [weapons, items, mythics];
}
