/** The build, damage and modifier lists shared by the HUD, pause and summary screens. */
import { modifierInfo } from "../sim/meta/modifiers.ts";
import type { ModifierPick } from "../sim/meta/rules.ts";
import { MOD_INFO } from "../sim/mods/info.ts";
import type { EvolutionId, MythicId, PassiveId, WeaponId, WeaponState, World } from "../sim/types.ts";
import { BOON_INFO, type BoonId } from "../sim/upgrades/boon-info.ts";
import { EVOLUTIONS } from "../sim/upgrades/evolutions.ts";
import { MYTHIC_INFO } from "../sim/upgrades/mythics.ts";
import { PASSIVE_INFO } from "../sim/upgrades/passive-info.ts";
import { ownedMythics } from "../sim/upgrades/slots.ts";
import { WEAPON_INFO } from "../sim/upgrades/weapon-info.ts";
import { damageRows, damageTotal, sourceName } from "./damage-sources.ts";
import { el, formatShort } from "./dom.ts";
import { icon } from "./icons.ts";
import { ownedBoons, ownedPassives } from "./ids.ts";
import { section } from "./pieces.ts";

function pipClass(i: number, level: number, next: boolean): string {
  if (i <= (next ? level - 1 : level)) return "vs-on";
  return i === level ? "vs-next" : "";
}

/** `level - 1` filled pips plus the new one when `next`, out of `max`. */
export function pips(level: number, max: number, next = false): HTMLElement {
  const row = el("span", "vs-pips");
  row.setAttribute("role", "img");
  row.setAttribute("aria-label", `Level ${level} of ${max}`);
  for (let i = 1; i <= max; i++) row.append(el("i", pipClass(i, level, next)));
  return row;
}

function levelChip(
  kind: "weapon" | "passive",
  id: WeaponId | PassiveId,
  { name, maxLevel }: { name: string; maxLevel: number },
  level: number,
): HTMLElement {
  return el(
    "li",
    `vs-chip vs-${kind}`,
    icon(id),
    el("span", "vs-chip-body", el("span", "vs-chip-name", name), pips(level, maxLevel)),
  );
}

const namedChip = (className: string, id: EvolutionId | MythicId | BoonId, name: string): HTMLElement =>
  el("li", className, icon(id), el("span", "vs-chip-name", name));

function weaponChip(w: BuildData["weapons"][number]): HTMLElement {
  const form = w.evolved && EVOLUTIONS[w.evolved];
  const chip = form
    ? namedChip("vs-chip vs-evolved", form.id, form.name)
    : levelChip("weapon", w.id, WEAPON_INFO[w.id], w.level);
  if (w.mods?.length) chip.append(el("small", "vs-chip-mods", w.mods.map((id) => MOD_INFO[id].name).join(", ")));
  return chip;
}

/** What a build list shows: a run's World, or what the history kept of one. */
export interface BuildData extends Pick<World, "passives" | "mythics"> {
  weapons: readonly Pick<WeaponState, "id" | "level" | "evolved" | "mods">[];
  boons: Pick<World["boons"], "taken">;
}

export function buildList(world: BuildData): HTMLElement {
  return el(
    "ul",
    "vs-build",
    ...world.weapons.map(weaponChip),
    ...ownedPassives(world).map((id) => levelChip("passive", id, PASSIVE_INFO[id], world.passives[id]!)),
    ...ownedMythics(world).map((id) => namedChip("vs-chip vs-mythic", id, MYTHIC_INFO[id].name)),
    ...ownedBoons(world).map((id) =>
      namedChip("vs-chip vs-boon", id, `${BOON_INFO[id].name} ×${world.boons.taken[id]}`),
    ),
  );
}

function modifierChip(pick: ModifierPick, explain?: "hover" | "text"): HTMLElement {
  const { id, name, description, factor } = modifierInfo(pick);
  const effect = `${description} ×${factor} score.`;
  const chip = el("li", "vs-chip vs-mod-chip", icon(id), name);
  if (explain === "hover") chip.append(el("div", "vs-tip", effect));
  return explain === "text" ? el("li", "", chip.firstChild!, el("b", "", name), el("span", "", effect)) : chip;
}

/** Chips for the active modifiers. `explain` says what each does, on hover or written out. */
export function modifierList(modifiers: readonly ModifierPick[], explain?: "hover" | "text"): HTMLElement {
  const list = el("ul", explain === "text" ? "vs-mod-lines" : "vs-mods-active");
  list.setAttribute("aria-label", "Active modifiers");
  for (const pick of modifiers) list.append(modifierChip(pick, explain));
  return list;
}

/** Damage dealt by each source, biggest first, each bar measured against the biggest. */
function damageList(world: World): HTMLElement {
  const rows = damageRows(world);
  const total = damageTotal(world.damageBy);
  const list = el("ul", "vs-damage");
  for (const [id, value] of rows) {
    const bar = el("i");
    bar.style.transform = `scaleX(${value / rows[0][1]})`;
    list.append(
      el(
        "li",
        "",
        el("span", "", sourceName(world, id)),
        el("span", "vs-damage-bar", bar),
        el(
          "span",
          "vs-damage-value",
          `${Math.round(value).toLocaleString("en-US")} · ${Math.round((100 * value) / total)}%`,
        ),
      ),
    );
  }
  return list;
}

/** The run's damage: the total, the average a second, and what each source did. */
export function damageSection(world: World): HTMLElement {
  const total = damageTotal(world.damageBy);
  const average = world.time > 0 ? total / world.time : 0;
  return section(
    "Damage dealt",
    el(
      "p",
      "vs-damage-sum",
      el("b", "", formatShort(total)),
      " total · ",
      el("b", "", formatShort(average)),
      " DPS on average",
    ),
    damageList(world),
  );
}
