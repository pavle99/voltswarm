import { MODIFIERS } from "../sim/meta/modifiers.ts";
import { hpMultiplier } from "../sim/stats.ts";
import type {
  DamageSource,
  EvolutionId,
  ModifierId,
  MythicId,
  PassiveId,
  Rarity,
  WeaponId,
  WeaponState,
  World,
} from "../sim/types.ts";
import { EVOLUTION_PASSIVE, EVOLUTIONS, PATHS } from "../sim/upgrades/evolutions.ts";
import { MYTHIC_IDS, MYTHIC_INFO } from "../sim/upgrades/mythics.ts";
/** The build and modifier chips shared by the HUD, pause and summary screens. */
import { RARITIES } from "../sim/upgrades/rarity.ts";
import { PASSIVE_INFO } from "../sim/upgrades/upgrades.ts";
import { WEAPON_INFO } from "../sim/upgrades/weapon-info.ts";
import { arcStats } from "../sim/weapons/arc.ts";
import { lanceStats } from "../sim/weapons/lance.ts";
import { orbitStats } from "../sim/weapons/orbit.ts";
import { pulseStats } from "../sim/weapons/pulse.ts";
import { wakeStats } from "../sim/weapons/wake.ts";
import { el } from "./dom.ts";
import { icon } from "./icons.ts";
import { weaponProgress, type EvolveState } from "./progress.ts";

const WEAPON_IDS = Object.keys(WEAPON_INFO) as WeaponId[];
const PASSIVE_IDS = Object.keys(PASSIVE_INFO) as PassiveId[];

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

type Numbers = Record<string, number>;

const WEAPON_NUMBERS: Record<WeaponId, (level: number) => Numbers> = {
  arc: arcStats,
  orbit: orbitStats,
  lance: lanceStats,
  pulse: pulseStats,
  wake: wakeStats,
};

/** How each weapon number reads, as a gain over the level before. */
const GAIN: Record<string, (n: number) => string> = {
  damage: (n) => `+${n} dmg`,
  targets: (n) => `+${n} targets`,
  blades: (n) => `+${n} blade`,
  radius: (n) => `+${n} reach`,
  width: (n) => `+${n} width`,
  cooldown: () => "faster",
};

function weaponGain(id: WeaponId, level: number, rarity: Rarity | null): string {
  const now = WEAPON_NUMBERS[id](level);
  const before = WEAPON_NUMBERS[id](level - 1);
  const gains = Object.keys(now)
    .filter((key) => GAIN[key] && Math.abs(now[key] - before[key]) > 0.001)
    .map((key) => GAIN[key](now[key] - before[key]));
  const bonus = rarity ? RARITIES[rarity].weapon : 0;
  if (bonus) gains.push(`+${Math.round(bonus * 100)}% bonus`);
  return gains.join(" · ");
}

/** What a passive is worth at a summed rarity multiplier. */
function passiveGain(world: World, id: PassiveId, power: number, levels: number): string {
  const percent = (n: number) => `+${Math.round(n)}%`;
  const text: Record<PassiveId, () => string> = {
    thrusters: () => `${percent(8 * power)} move speed`,
    plating: () => `+${Math.round(20 * power * hpMultiplier(world.loadout, world.rules))} max HP`,
    magnet: () => `${percent(40 * power)} pickup radius`,
    capacitor: () => `${percent(100 * (1 - 0.92 ** power))} faster recharge`,
    overcharge: () => `${percent(12 * power)} damage`,
    targeting: () => `${percent(8 * power)} crit chance`,
    breaker: () => `${percent(30 * power)} crit damage`,
    splitter: () => `+${levels} projectiles`,
  };
  return text[id]();
}

type Rank = [Rarity | null, string, string];

function rankRow(at: number, level: number, [rarity, label, gain]: Rank): HTMLElement {
  const taken = rarity ? `vs-r-${rarity}` : "vs-rank-plain";
  // One span a gain, so a column can stack them.
  const gains = el("span", "vs-gains", ...gain.split(" · ").map((part) => el("span", "", part)));
  return el(
    "li",
    at > level ? "vs-rank-next" : taken,
    el("b", "", String(at)),
    el("span", "vs-rank-rarity", label),
    gains,
  );
}

/** One line per possible level, so every card has the same shape. */
function levelRows(maxLevel: number, level: number, rows: (at: number) => Rank): Node {
  const list = el("ol", "vs-ranks");
  for (let at = 1; at <= 5; at++) {
    list.append(at > maxLevel ? el("li", "vs-rank-none") : rankRow(at, level, rows(at)));
  }
  return list;
}

const rarityName = (rarity: Rarity | null): string => (rarity ? RARITIES[rarity].name : "");

function cardHead(iconId: Parameters<typeof icon>[0], name: string, tag: string): Node {
  return el("div", "vs-item-head", icon(iconId), el("b", "", name), el("span", "vs-item-tag", tag));
}

const historyOf = (world: World, id: WeaponId | PassiveId): (Rarity | null)[] => world.history[id] ?? [];

function mythicCard(id: MythicId): HTMLElement {
  const { name, description } = MYTHIC_INFO[id];
  return el("div", "vs-item vs-r-mythic", cardHead(id, name, "Mythic"), el("p", "vs-item-text", description));
}

function weaponTotal(weapon: WeaponState): HTMLElement {
  const now = WEAPON_NUMBERS[weapon.id](weapon.level);
  const stats = [`${Math.round(now.damage * weapon.boost)} dmg`];
  if (now.targets) stats.push(`${now.targets} targets`);
  if (now.blades) stats.push(`${now.blades} blades`);
  if (now.cooldown) stats.push(`every ${now.cooldown.toFixed(2)}s`);
  return el("p", "vs-item-total", stats.join(" · "));
}

function weaponRank(id: WeaponId, at: number, rarity: Rarity | null): Rank {
  if (at === 1) return [rarity, rarityName(rarity) || "Start", "New weapon"];
  return [rarity, rarityName(rarity), weaponGain(id, at, rarity)];
}

function weaponRows(world: World, weapon: WeaponState): Node {
  const history = historyOf(world, weapon.id);
  return levelRows(WEAPON_INFO[weapon.id].maxLevel, weapon.level, (at) =>
    weaponRank(weapon.id, at, history[at - 1] ?? null),
  );
}

/** What the weapon still needs before it can evolve. */
function evolveLine(world: World, id: WeaponId): HTMLElement {
  const partner = EVOLUTION_PASSIVE[id];
  const owned = !!world.passives[partner];
  const paths = PATHS[id].map((path) => EVOLUTIONS[path].name).join(" or ");
  return el(
    "p",
    owned ? "vs-item-evolve vs-met" : "vs-item-evolve",
    `${owned ? "✓" : "○"} Lv ${WEAPON_INFO[id].maxLevel} + ${PASSIVE_INFO[partner].name} → choose ${paths}`,
  );
}

function evolvedCard(world: World, weapon: WeaponState, evolved: EvolutionId): HTMLElement {
  const form = EVOLUTIONS[evolved];
  return el(
    "div",
    "vs-item vs-item-weapon vs-evolved",
    cardHead(evolved, form.name, "Evolved"),
    el("p", "vs-item-text", form.description),
    weaponRows(world, weapon),
  );
}

function plainCard(world: World, weapon: WeaponState): HTMLElement {
  const info = WEAPON_INFO[weapon.id];
  return el(
    "div",
    "vs-item vs-item-weapon vs-weapon",
    cardHead(weapon.id, info.name, `Lv ${weapon.level}/${info.maxLevel}`),
    el("p", "vs-item-text", info.describe(1, 1)),
    weaponTotal(weapon),
    weaponRows(world, weapon),
    evolveLine(world, weapon.id),
  );
}

const weaponCard = (world: World, weapon: WeaponState): HTMLElement =>
  weapon.evolved ? evolvedCard(world, weapon, weapon.evolved) : plainCard(world, weapon);

function passiveCard(world: World, passive: PassiveId): HTMLElement {
  const history = historyOf(world, passive);
  const info = PASSIVE_INFO[passive];
  const level = world.passives[passive] ?? 0;
  return el(
    "div",
    "vs-item vs-passive",
    cardHead(passive, info.name, `Lv ${level}/${info.maxLevel}`),
    el("p", "vs-item-total", passiveGain(world, passive, world.power[passive] ?? level, level)),
    levelRows(info.maxLevel, level, (at) => {
      const rarity = history[at - 1] ?? null;
      const mult = rarity ? RARITIES[rarity].passive : 1;
      // The card's total names the stat, so a row only needs the number.
      return [rarity, rarityName(rarity), passiveGain(world, passive, mult, 1).split(" ", 1)[0]];
    }),
  );
}

/** An owned weapon, passive or mythic: what it does, and what each level gave. */
function itemCard(world: World, id: WeaponId | PassiveId | MythicId): HTMLElement {
  if (id in MYTHIC_INFO) return mythicCard(id as MythicId);
  const weapon = world.weapons.find((w) => w.id === id);
  return weapon ? weaponCard(world, weapon) : passiveCard(world, id as PassiveId);
}

const ownedPassives = (world: World): PassiveId[] => PASSIVE_IDS.filter((id) => world.passives[id]);

const cardGrid = (world: World, kind: string, ids: (WeaponId | PassiveId | MythicId)[]) =>
  el("ul", `vs-build-details ${kind}`, ...ids.map((id) => el("li", "", itemCard(world, id))));

/** A full-width card for each weapon. */
export function weaponDetails(world: World): HTMLElement {
  return cardGrid(
    world,
    "vs-build-weapons",
    world.weapons.map((w) => w.id),
  );
}

/** Passives and Mythics, side by side. */
export function upgradeDetails(world: World): HTMLElement {
  const ids = [...ownedPassives(world), ...world.mythics];
  return ids.length ? cardGrid(world, "vs-build-rest", ids) : el("p", "vs-muted", "No upgrades yet.");
}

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

function hudWeapon(world: World, w: WeaponState): HTMLElement {
  const { state, name, level, max, note } = weaponProgress(world, w);
  const tile = hudTile(world, w.id, `vs-hud-weapon vs-weapon vs-state-${state}`, `${name}, level ${level}. ${note}`);
  tile.prepend(icon(w.evolved ?? w.id), ...weaponMarks(state, level, max));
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

/** The HUD's build as icons: weapons, then passives and mythics. */
export function hudBuild(world: World): HTMLElement[] {
  const weapons = el("ul", "vs-hud-weapons", ...world.weapons.map((w) => hudWeapon(world, w)));
  const items = el(
    "ul",
    "vs-hud-items",
    ...ownedPassives(world).map((id) => hudPassive(world, id)),
    ...world.mythics.map((id) => hudMythic(world, id)),
  );
  return [weapons, items];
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

const namedChip = (className: string, id: EvolutionId | MythicId, name: string): HTMLElement =>
  el("li", className, icon(id), el("span", "vs-chip-name", name));

function weaponChip(w: WeaponState): HTMLElement {
  if (!w.evolved) return levelChip("weapon", w.id, WEAPON_INFO[w.id], w.level);
  const { id, name } = EVOLUTIONS[w.evolved];
  return namedChip("vs-chip vs-evolved", id, name);
}

export function buildList(world: World): HTMLElement {
  return el(
    "ul",
    "vs-build",
    ...world.weapons.map(weaponChip),
    ...ownedPassives(world).map((id) => levelChip("passive", id, PASSIVE_INFO[id], world.passives[id]!)),
    ...world.mythics.map((id) => namedChip("vs-chip vs-mythic", id, MYTHIC_INFO[id].name)),
  );
}

function weaponKey(world: World, id: WeaponId): number {
  let level = 0;
  // Evolved weapons count past the top level.
  for (const w of world.weapons) if (w.id === id) level = w.level + (w.evolved ? 8 : 0);
  return level;
}

/** Numeric fingerprint of the build, so the HUD can detect changes without allocating. */
export function buildKey(world: World): number {
  let key = 0;
  for (const id of WEAPON_IDS) key = key * 16 + weaponKey(world, id);
  for (const id of PASSIVE_IDS) key = key * 16 + (world.passives[id] ?? 0);
  let owned = 0;
  MYTHIC_IDS.forEach((id, i) => (owned |= world.mythics.includes(id) ? 1 << i : 0));
  return key * 32 + owned;
}

/** The Lance's recipe only counts once the Lance is unlocked. */
export const reachable = (world: World, id: WeaponId): boolean => id !== "lance" || world.loadout.lance;

const need = (met: boolean, text: string): HTMLElement =>
  el("span", met ? "vs-need vs-met" : "vs-need", `${met ? "✓" : "○"} ${text}`);

/** The two halves of a recipe not yet taken. */
function recipeNeeds(world: World, id: WeaponId, level: number): HTMLElement[] {
  const passive = EVOLUTION_PASSIVE[id];
  const max = WEAPON_INFO[id].maxLevel;
  const owned = (world.passives[passive] ?? 0) > 0;
  return [
    need(level >= max, `Lv ${max}${level && level < max ? ` (now ${level})` : ""}`),
    need(owned, PASSIVE_INFO[passive].name),
    el("span", "vs-recipe-pick", "then choose one"),
  ];
}

function formState(path: EvolutionId, taken: EvolutionId | null | undefined): string {
  if (!taken) return "";
  return taken === path ? " vs-taken" : " vs-passed";
}

function recipeForm(path: EvolutionId, taken: EvolutionId | null | undefined): HTMLElement {
  const { name, description } = EVOLUTIONS[path];
  return el("div", `vs-form${formState(path, taken)}`, icon(path), el("b", "", name), el("p", "", description));
}

function recipe(world: World, id: WeaponId): HTMLElement {
  const { evolved: taken, level = 0 } = world.weapons.find((w) => w.id === id) ?? {};
  return el(
    "li",
    "",
    el(
      "div",
      "vs-recipe-head",
      el("b", "", WEAPON_INFO[id].name),
      ...(taken ? [el("span", "vs-need vs-met", "★ Evolved")] : recipeNeeds(world, id, level)),
    ),
    el("div", "vs-forms", ...PATHS[id].map((path) => recipeForm(path, taken))),
  );
}

/** Every recipe the run can reach, and how far along it is. */
export function recipeList(world: World): HTMLElement {
  const ids = WEAPON_IDS.filter((id) => reachable(world, id));
  return el("ul", "vs-recipes", ...ids.map((id) => recipe(world, id)));
}

function modifierChip(id: ModifierId, explain?: "hover" | "text"): HTMLElement {
  const { name, description, bonus } = MODIFIERS[id];
  const effect = `${description} +${Math.round(bonus * 100)}% score.`;
  const chip = el("li", "vs-chip vs-mod-chip", icon(id), name);
  if (explain === "hover") chip.append(el("div", "vs-tip", effect));
  return explain === "text" ? el("li", "", chip.firstChild!, el("b", "", name), el("span", "", effect)) : chip;
}

/** Chips for the active modifiers. `explain` says what each does, on hover or written out. */
export function modifierList(modifiers: readonly ModifierId[], explain?: "hover" | "text"): HTMLElement {
  const list = el("ul", explain === "text" ? "vs-mod-lines" : "vs-mods-active");
  list.setAttribute("aria-label", "Active modifiers");
  for (const id of modifiers) list.append(modifierChip(id, explain));
  return list;
}

/** Weapons and Mythics go by their own names. */
const SOURCE_NAMES: Partial<Record<string, string>> = {
  ...Object.fromEntries(Object.entries({ ...MYTHIC_INFO, ...WEAPON_INFO }).map(([id, { name }]) => [id, name])),
  bomb: "Overload",
  dash: "Dash",
};

function sourceName(world: World, id: DamageSource): string {
  const form = world.weapons.find((w) => w.id === id && w.evolved)?.evolved;
  return form ? EVOLUTIONS[form].name : SOURCE_NAMES[id]!;
}

/** Damage dealt by each source, biggest first, each bar measured against the biggest. */
export function damageList(world: World): HTMLElement {
  const rows = (Object.entries(world.damageBy) as [DamageSource, number][])
    .filter(([, v]) => v > 0)
    .toSorted((a, b) => b[1] - a[1]);
  const total = rows.reduce((sum, [, v]) => sum + v, 0);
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
