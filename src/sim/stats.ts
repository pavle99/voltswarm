/** The player's numbers: base values, then ship, Workshop ranks and passives. */
import { SCAR_MOST, SCAR_STEP } from "./constants.ts";
import { SHIPS, UPGRADES, type Loadout } from "./meta/meta.ts";
import type { Rules } from "./meta/rules.ts";
import { HORIZON, REACTOR, TWIN } from "./mythics/tuning.ts";
import { REGENERATOR, TARGETING_CRIT } from "./passives/tuning.ts";
import type { PassiveId, World } from "./types.ts";
import { boonStats, ENDLESS_HP_PER_LEVEL } from "./upgrades/boon-info.ts";

/** Derived from passives. */
export interface Stats {
  moveSpeed: number;
  maxHp: number;
  pickupRadius: number;
  cooldownMul: number;
  damageMul: number;
  /**
   * How many times a weapon hit is critical on average: every full 1 is a sure crit and the rest the chance
   * of one more. Each crit adds `critMul - 1` times the hit.
   */
  critChance: number;
  critMul: number;
  extraProjectiles: number;
  /** HP repaired a second, by Nanites and Regenerator together. */
  regen: number;
}

export const BASE_STATS: Readonly<Stats> = {
  moveSpeed: 220,
  maxHp: 100,
  pickupRadius: 80,
  cooldownMul: 1,
  damageMul: 1,
  critChance: 0.1,
  critMul: 2,
  extraProjectiles: 0,
  regen: 0,
};

/** How many crits a hit with this much chance gets. `roll` is from 0 to 1. */
export function critTier(chance: number, roll: number): number {
  const sure = Math.floor(chance);
  return sure + (roll < chance - sure ? 1 : 0);
}

const TIMES = ["", "", " twice", " three times", " four times"];
const times = (n: number): string => TIMES[n] ?? ` ${n} times`;

/** What crit chance from 100% up does, or an empty string below that. */
export function overcritText(chance: number): string {
  const whole = Math.round(100 * chance);
  if (whole < 100) return "";
  const sure = Math.floor(whole / 100);
  const rest = whole % 100;
  const always = `every hit crits${times(sure)}`;
  return rest === 0 ? always : `${always}, ${rest}%${times(sure + 1)}`;
}

/** What Scarred has left of max HP: 1 without it, and never less than its floor. */
export const scarShare = (scars: number): number => 1 - Math.min(SCAR_MOST, SCAR_STEP * scars);

/** Applied on top of any HP gained, so ship, Hull and Fragile scale it alike. */
export function hpMultiplier(loadout: Loadout, rules: Rules): number {
  return (1 + 0.05 * loadout.ranks.hull) * SHIPS[loadout.ship].hp * rules.playerHp;
}

export function computeStats(
  world: Pick<World, "loadout" | "rules" | "power" | "passives" | "mythics" | "boons" | "scars">,
): Stats {
  const { loadout, rules } = world;
  const { ranks } = loadout;
  const boons = boonStats(world);
  const power = (id: PassiveId) => world.power[id] ?? 0;
  const glass = world.mythics.includes("reactor");
  const twin = world.mythics.includes("twin");
  const maxHp = Math.round(
    (BASE_STATS.maxHp + 20 * power("plating") + boons.maxHp) *
      hpMultiplier(loadout, rules) *
      (glass ? REACTOR.hp : 1) *
      ENDLESS_HP_PER_LEVEL ** (world.boons.grown ?? 0) *
      scarShare(world.scars),
  );
  // A run saved before Nanites has no rank for it.
  const regen = UPGRADES.nanites.step * (ranks.nanites ?? 0) + REGENERATOR.share * power("regenerator") * maxHp;
  return {
    moveSpeed:
      BASE_STATS.moveSpeed *
      SHIPS[loadout.ship].speed *
      (1 + 0.02 * ranks.drive) *
      (1 + 0.08 * power("thrusters")) *
      (world.mythics.includes("horizon") ? HORIZON.speed : 1) *
      boons.moveSpeed,
    maxHp,
    pickupRadius:
      BASE_STATS.pickupRadius *
      (1 + (UPGRADES.collector.step / 100) * ranks.collector) *
      (1 + 0.4 * power("magnet")) *
      boons.pickupRadius,
    cooldownMul: BASE_STATS.cooldownMul * 0.92 ** power("capacitor") * boons.recharge,
    damageMul:
      BASE_STATS.damageMul *
      (1 + 0.03 * ranks.coils) *
      (1 + 0.12 * power("overcharge")) *
      (glass ? REACTOR.damage : 1) *
      (twin ? 1 + TWIN.damage : 1),
    critChance: BASE_STATS.critChance + 0.02 * ranks.optics + TARGETING_CRIT * power("targeting") + boons.critChance,
    critMul: BASE_STATS.critMul + 0.3 * power("breaker") + boons.critMul,
    extraProjectiles: (world.passives.splitter ?? 0) + (twin ? TWIN.projectiles : 0),
    regen: rules.healDrops ? regen : 0,
  };
}
