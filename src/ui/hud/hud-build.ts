/** The build in the corner of the HUD: weapons, passives and mythics as icons with hover cards. */
import { MOD_INFO } from "../../sim/mods/info.ts";
import type { MythicId, PassiveId, WeaponId, WeaponState, World } from "../../sim/types.ts";
import { BOON_INFO, type BoonId } from "../../sim/upgrades/boon-info.ts";
import { MYTHIC_INFO } from "../../sim/upgrades/mythics.ts";
import { PASSIVE_INFO } from "../../sim/upgrades/passive-info.ts";
import { SLOTS, slotsUsed } from "../../sim/upgrades/slots.ts";
import { pips } from "../build.ts";
import { el } from "../dom.ts";
import { icon } from "../icons.ts";
import { ownedBoons, ownedPassives } from "../ids.ts";
import { itemCard } from "../item-cards.ts";
import { weaponProgress, type EvolveState } from "../progress.ts";

const tip = (world: World, id: WeaponId | PassiveId | MythicId | BoonId): HTMLElement =>
  el("div", "vs-tip", itemCard(world, id));

/** One icon in the HUD; its name and the rest are in the hover card. */
function hudTile(
  world: World,
  id: WeaponId | PassiveId | MythicId | BoonId,
  className: string,
  label: string,
): HTMLElement {
  const tile = el("li", className, tip(world, id));
  tile.setAttribute("aria-label", label);
  tile.tabIndex = 0;
  return tile;
}

function weaponMarks(state: EvolveState, level: number, max: number): Node[] {
  // Steps taken in endless put the level past what the pips can show.
  const past = level > max ? String(level) : "";
  if (state === "evolved") return [el("b", "", `★${past}`)];
  const mark = (state === "ready" ? "●" : "") + past;
  return [pips(Math.min(level, max), max), ...(mark ? [el("b", "", mark)] : [])];
}

const stepsOf = ({ boons }: World, id: WeaponId | PassiveId): number => boons.extra?.[id] ?? 0;

const modNames = ({ mods = [] }: WeaponState): string =>
  mods.length ? `. Mods: ${mods.map((id) => MOD_INFO[id].name).join(", ")}` : "";

/** A small mark for each mod, down the tile's other corner. */
function modMarks({ mods = [] }: WeaponState): Node[] {
  return mods.length ? [el("span", "vs-hud-weapon-mods", ...mods.map((id) => icon(id)))] : [];
}

function hudWeapon(world: World, w: WeaponState): HTMLElement {
  const progress = weaponProgress(world, w);
  const { state, name, max, note } = progress;
  const level = progress.level + stepsOf(world, w.id);
  const tile = hudTile(
    world,
    w.id,
    `vs-hud-weapon vs-weapon vs-state-${state}`,
    `${name}, level ${level}. ${note}${modNames(w)}`,
  );
  // The marks sit on a face of their own: while the weapons stand in a column, the tile is not
  // positioned, so that its card is placed from the column (tooltips.css).
  const face = [icon(w.evolved ?? w.id), ...weaponMarks(state, level, max), ...modMarks(w)];
  tile.prepend(el("span", "vs-hud-face", ...face));
  return tile;
}

function hudPassive(world: World, id: PassiveId): HTMLElement {
  const steps = stepsOf(world, id);
  const level = world.passives[id]! + steps;
  const { name, maxLevel } = PASSIVE_INFO[id];
  const of = steps ? `, past ${maxLevel}` : ` of ${maxLevel}`;
  const tile = hudTile(world, id, "vs-hud-item vs-passive", `${name}, level ${level}${of}`);
  tile.prepend(icon(id), el("b", "", level < maxLevel || steps ? String(level) : "✓"));
  return tile;
}

function hudMythic(world: World, id: MythicId): HTMLElement {
  const tile = hudTile(world, id, "vs-hud-item vs-mythic", MYTHIC_INFO[id].name);
  tile.prepend(icon(id));
  return tile;
}

function hudBoon(world: World, id: BoonId): HTMLElement {
  const level = world.boons.taken[id]!;
  const { name, max } = BOON_INFO[id];
  const of = Number.isFinite(max) ? ` of ${max}` : "";
  const tile = hudTile(world, id, "vs-hud-item vs-boon", `${name}, level ${level}${of}`);
  tile.prepend(icon(id), el("b", "", level < max ? String(level) : "✓"));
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

/** The HUD's build as icons: weapons, passives and mythics, a row each, with their free slots, then endless upgrades. */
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
  // These have no slots: the row only exists once endless has given one.
  const boons = ownedBoons(world).map((id) => hudBoon(world, id));
  return [weapons, items, mythics, ...(boons.length ? [el("ul", "vs-hud-boons", ...boons)] : [])];
}
