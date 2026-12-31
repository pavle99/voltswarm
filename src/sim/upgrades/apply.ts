/** What a card does once it is taken. */
import { applyMod } from "../mods/choice.ts";
import { computeStats, hpMultiplier } from "../stats.ts";
import type { EvolutionId, MythicId, Offer, PassiveId, WeaponId, World } from "../types.ts";
import { type BoonId, BULKHEAD_HP, PASSIVE_STEP, WEAPON_STEP } from "./boon-info.ts";
import { evolve } from "./evolutions.ts";
import { applyAmplify } from "./quiet.ts";
import { RARITIES } from "./rarity.ts";

export const HEAL = 30;

function recomputeStats(world: World): void {
  world.stats = computeStats(world);
  world.player.maxHp = world.stats.maxHp;
}

/** Adds a Mythic, in the place of `swap` if one has to go. */
export function grantMythic(world: World, id: MythicId, swap: MythicId | null = null): void {
  const at = swap ? world.mythics.indexOf(swap) : -1;
  if (at >= 0) world.mythics[at] = id;
  else world.mythics.push(id);
  const { x, y } = world.player;
  if (id === "siege") world.mythicState.siege = { x, y, charge: 0 };
  world.events.push("mythic", x, y, 0, id);
  recomputeStats(world);
  world.player.hp = Math.min(world.player.hp, world.player.maxHp);
}

/** A new weapon, or a level and a damage boost for an owned one. */
function applyWeapon(world: World, offer: Offer): void {
  const { weapon } = RARITIES[offer.rarity];
  const id = offer.id as WeaponId;
  const owned = world.weapons.find((w) => w.id === id);
  if (owned) {
    owned.level = offer.level;
    owned.boost += weapon;
  } else world.weapons.push({ id, level: 1, boost: 1 + weapon, timer: 0 });
}

function applyPassive(world: World, offer: Offer): void {
  const p = world.player;
  const { passive } = RARITIES[offer.rarity];
  const id = offer.id as PassiveId;
  world.passives[id] = offer.level;
  world.power[id] = (world.power[id] ?? 0) + passive;
  recomputeStats(world);
  if (id === "plating")
    p.hp = Math.min(p.maxHp, p.hp + Math.round(20 * passive * hpMultiplier(world.loadout, world.rules)));
}

function applyBoon(world: World, offer: Offer): void {
  const p = world.player;
  const id = offer.id as BoonId;
  world.boons.taken[id] = offer.level;
  recomputeStats(world);
  if (id === "bulkhead" && world.rules.healDrops)
    p.hp = Math.min(p.maxHp, p.hp + Math.round(BULKHEAD_HP * hpMultiplier(world.loadout, world.rules)));
}

function applyExtra(world: World, offer: Offer): void {
  const p = world.player;
  const id = offer.id as WeaponId | PassiveId;
  const extra = (world.boons.extra ??= {});
  extra[id] = (extra[id] ?? 0) + 1;
  const weapon = world.weapons.find((w) => w.id === id);
  if (weapon) {
    weapon.boost += WEAPON_STEP;
    return;
  }
  const passive = id as PassiveId;
  world.power[passive] = (world.power[passive] ?? 0) + PASSIVE_STEP;
  recomputeStats(world);
  if (passive === "plating" && world.rules.healDrops)
    p.hp = Math.min(p.maxHp, p.hp + Math.round(20 * PASSIVE_STEP * hpMultiplier(world.loadout, world.rules)));
}

export function applyHeal({ player }: World): void {
  player.hp = Math.min(player.maxHp, player.hp + HEAL);
}

const APPLY: Record<Offer["kind"], (world: World, offer: Offer) => void> = {
  weapon: applyWeapon,
  passive: applyPassive,
  mythic: (world, offer) => grantMythic(world, offer.id as MythicId),
  evolution: (world, offer) => evolve(world, offer.id as EvolutionId),
  amplify: applyAmplify,
  heal: applyHeal,
  mod: applyMod,
  boon: applyBoon,
  extra: applyExtra,
};

const boostOf = (world: World, id: Offer["id"]): number => world.weapons.find((w) => w.id === id)?.boost ?? 1;

/** Gives the player what one card says. `from` is where the card was, to tell later what a weapon's bonus came from. */
export function applyOffer(world: World, offer: Offer, from: "carded" | "cached" = "carded"): void {
  // Only levels go into the history: the build cards show one line for each.
  if (offer.kind === "weapon" || offer.kind === "passive") {
    (world.history[offer.id as WeaponId | PassiveId] ??= [])[offer.level - 1] = offer.rarity;
  }
  const before = boostOf(world, offer.id);
  APPLY[offer.kind](world, offer);
  const added = boostOf(world, offer.id) - before;
  const id = offer.id as WeaponId;
  if (added > 0) world[from][id] = (world[from][id] ?? 0) + added;
}
