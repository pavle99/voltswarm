/** The cards that explain an owned weapon, passive or mythic, on the pause screen and on hover in the HUD. */
import { LUCK_BRINGS, LUCK_PER_CARD } from "../sim/luck.ts";
import { CRACK, MOMENTUM, SHOCKWAVE } from "../sim/passives/tuning.ts";
import { critGain, hpMultiplier } from "../sim/stats.ts";
import type { EvolutionId, MythicId, PassiveId, Rarity, WeaponId, WeaponState, World } from "../sim/types.ts";
import { BOON_INFO, type BoonId, BULKHEAD_HP } from "../sim/upgrades/boon-info.ts";
import { EVOLUTION_PASSIVE, EVOLUTIONS, formsOf } from "../sim/upgrades/evolutions.ts";
import { MYTHIC_INFO } from "../sim/upgrades/mythics.ts";
import { PASSIVE_INFO } from "../sim/upgrades/passive-info.ts";
import { RARITIES } from "../sim/upgrades/rarity.ts";
import { WEAPON_INFO } from "../sim/upgrades/weapon-info.ts";
import { arcStats } from "../sim/weapons/arc.ts";
import { droneStats } from "../sim/weapons/drones.ts";
import { harpoonStats } from "../sim/weapons/harpoon.ts";
import { lanceStats } from "../sim/weapons/lance.ts";
import { mineStats } from "../sim/weapons/mines.ts";
import { orbitStats } from "../sim/weapons/orbit.ts";
import { pulseStats } from "../sim/weapons/pulse.ts";
import { wakeStats } from "../sim/weapons/wake.ts";
import { el } from "./dom.ts";
import { icon } from "./icons.ts";
import { ownedBoons, ownedPassives } from "./ids.ts";
import { modLines } from "./mod-text.ts";
import { mythicStatus } from "./mythic-status.ts";
import { evolutionBlock } from "./progress.ts";

type Numbers = Record<string, number>;

const WEAPON_NUMBERS: Record<WeaponId, (level: number) => Numbers> = {
  arc: arcStats,
  orbit: orbitStats,
  lance: lanceStats,
  pulse: pulseStats,
  wake: wakeStats,
  mines: mineStats,
  drones: droneStats,
  harpoon: harpoonStats,
};

const count = (n: number, one: string): string => `${n} ${one}${n === 1 ? "" : "s"}`;

/** How each weapon number reads, as a gain over the level before. */
const GAIN: Record<string, (n: number) => string> = {
  damage: (n) => `+${n} dmg`,
  targets: (n) => `+${n} target`,
  blades: (n) => `+${n} blade`,
  sparks: (n) => `+${n} spark`,
  mines: (n) => `+${count(n, "mine")}`,
  drones: (n) => `+${count(n, "drone")}`,
  blast: (n) => `+${n} blast`,
  flight: (n) => `+${n.toFixed(1)}s flight`,
  hold: (n) => `+${n.toFixed(1)}s hold`,
  radius: (n) => `+${n} reach`,
  width: (n) => `+${n} width`,
  life: (n) => `+${n.toFixed(2)}s burn`,
  cooldown: () => "faster",
  recharge: () => "faster",
};

/** How the numbers read in a weapon's total, after the damage. */
const TOTAL: Record<string, (n: number) => string> = {
  targets: (n) => `${n} targets`,
  blades: (n) => `${n} blades`,
  sparks: (n) => `${n} sparks`,
  mines: (n) => count(n, "mine"),
  drones: (n) => count(n, "drone"),
  flight: (n) => `flies ${n.toFixed(1)}s`,
  hold: (n) => `holds ${n.toFixed(1)}s`,
  cooldown: (n) => `every ${n.toFixed(2)}s`,
  recharge: (n) => `recharges ${n.toFixed(1)}s`,
  life: (n) => `burns ${n.toFixed(1)}s`,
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

/** Max HP as this ship gets it. */
const hullGain = (world: World, hp: number): string =>
  `+${Math.round(hp * hpMultiplier(world.loadout, world.rules))} max HP`;

/** What a passive is worth at a summed rarity multiplier. */
function passiveGain(world: World, id: PassiveId, power: number, levels: number): string {
  const percent = (n: number) => `+${Math.round(n)}%`;
  const text: Record<PassiveId, () => string> = {
    thrusters: () => `${percent(8 * power)} move speed · ${percent(100 * MOMENTUM.damage * power)} momentum damage`,
    plating: () => hullGain(world, 20 * power),
    magnet: () => `${percent(40 * power)} pickup radius · ${Math.round(SHOCKWAVE.damage * power)} shockwave damage`,
    capacitor: () => `${percent(100 * (1 - 0.92 ** power))} faster recharge`,
    overcharge: () => `${percent(12 * power)} damage`,
    targeting: () => `${percent(8 * power)} crit chance`,
    breaker: () => `${percent(30 * power)} crit damage · ${percent(100 * CRACK.damage * power)} on cracked`,
    fortune: () => `+${Math.round(LUCK_PER_CARD * power)} Luck`,
    splitter: () => `+${levels} projectiles`,
  };
  return text[id]();
}

/** What the passive gives now, which for Targeting is partly critical damage once crit chance is at its cap. */
function passiveTotal(world: World, id: PassiveId, level: number): string {
  const power = world.power[id] ?? level;
  if (id !== "targeting") return passiveGain(world, id, power, level);
  const gain = critGain({ loadout: world.loadout, power: {} }, 0.08 * power);
  const chance = `+${Math.round(100 * gain.chance)}% crit chance`;
  return gain.damage < 0.005 ? chance : `${chance} · +${Math.round(100 * gain.damage)}% crit damage`;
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

function mythicCard(world: World, id: MythicId): HTMLElement {
  const { name, description } = MYTHIC_INFO[id];
  const status = el("p", "vs-item-total", mythicStatus(world, id));
  status.dataset.mythic = id;
  return el("div", "vs-item vs-r-mythic", cardHead(id, name, "Mythic"), el("p", "vs-item-text", description), status);
}

/** Brings the numbers on the Mythic cards inside `root` up to date. */
export function refreshMythics(root: HTMLElement, world: World): void {
  for (const status of root.querySelectorAll<HTMLElement>("[data-mythic]")) {
    status.textContent = mythicStatus(world, status.dataset.mythic as MythicId);
  }
}

/** What rarities and Amplify cards have added, or nothing. */
function boostText(weapon: WeaponState): string[] {
  const percent = Math.round((weapon.boost - 1) * 100);
  return percent > 0 ? [`+${percent}% bonus damage`] : [];
}

function weaponTotal(weapon: WeaponState): HTMLElement {
  const now = WEAPON_NUMBERS[weapon.id](weapon.level);
  const stats = [`${Math.round(now.damage * weapon.boost)} dmg`];
  for (const [key, text] of Object.entries(TOTAL)) if (now[key]) stats.push(text(now[key]));
  stats.push(...boostText(weapon));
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
  const blocked = evolutionBlock(world, id);
  if (blocked) return el("p", "vs-item-evolve", `✕ Can't evolve: ${blocked}`);
  const partner = EVOLUTION_PASSIVE[id];
  const owned = !!world.passives[partner];
  const paths = formsOf(world.loadout, id)
    .map((path) => EVOLUTIONS[path].name)
    .join(" or ");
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
    ...boostText(weapon).map((text) => el("p", "vs-item-total", text)),
    ...modLines(weapon),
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
    ...modLines(weapon),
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
    el("p", "vs-item-total", passiveTotal(world, passive, level)),
    ...(passive === "fortune" ? [el("p", "vs-item-text", `Luck brings ${LUCK_BRINGS}.`)] : []),
    levelRows(info.maxLevel, level, (at) => {
      const rarity = history[at - 1] ?? null;
      const mult = rarity ? RARITIES[rarity].passive : 1;
      // The card's total names the stat, so a row only needs the number.
      const numbers = passiveGain(world, passive, mult, 1).split(" · ");
      return [rarity, rarityName(rarity), numbers.map((part) => part.split(" ", 1)[0]).join(" · ")];
    }),
  );
}

function boonCard(world: World, id: BoonId): HTMLElement {
  const { name, role, max, total } = BOON_INFO[id];
  const level = world.boons.taken[id] ?? 0;
  return el(
    "div",
    "vs-item vs-boon",
    cardHead(id, name, `Lv ${level}/${max}`),
    el("p", "vs-item-text", `Endless upgrade, ${role}.`),
    el("p", "vs-item-total", id === "bulkhead" ? hullGain(world, BULKHEAD_HP * level) : total(level)),
  );
}

/** An owned weapon, passive, mythic or endless upgrade: what it does, and what each level gave. */
export function itemCard(world: World, id: WeaponId | PassiveId | MythicId | BoonId): HTMLElement {
  if (id in MYTHIC_INFO) return mythicCard(world, id as MythicId);
  if (id in BOON_INFO) return boonCard(world, id as BoonId);
  const weapon = world.weapons.find((w) => w.id === id);
  return weapon ? weaponCard(world, weapon) : passiveCard(world, id as PassiveId);
}

const cardGrid = (world: World, kind: string, ids: (WeaponId | PassiveId | MythicId | BoonId)[]) =>
  el("ul", `vs-build-details ${kind}`, ...ids.map((id) => el("li", "", itemCard(world, id))));

/** A full-width card for each weapon. */
export function weaponDetails(world: World): HTMLElement {
  return cardGrid(
    world,
    "vs-build-weapons",
    world.weapons.map((w) => w.id),
  );
}

/** Passives, Mythics and endless upgrades, side by side. */
export function upgradeDetails(world: World): HTMLElement {
  const ids = [...ownedPassives(world), ...world.mythics, ...ownedBoons(world)];
  return ids.length ? cardGrid(world, "vs-build-rest", ids) : el("p", "vs-muted", "No upgrades yet.");
}
