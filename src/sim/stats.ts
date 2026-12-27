/** The player's numbers: base values, then ship, Workshop ranks and passives. */
import { SHIPS, type Loadout } from "./meta/meta.ts";
import { HORIZON, REACTOR, TWIN } from "./mythics/tuning.ts";
import type { PassiveId, Rules, Stats, World } from "./types.ts";
import { boonStats } from "./upgrades/boon-info.ts";

/** However much is stacked, some hits stay ordinary. */
export const MAX_CRIT_CHANCE = 0.75;

export const BASE_STATS: Readonly<Stats> = {
  moveSpeed: 220,
  maxHp: 100,
  pickupRadius: 80,
  cooldownMul: 1,
  damageMul: 1,
  critChance: 0.1,
  critMul: 2,
  extraProjectiles: 0,
};

/** Applied on top of any HP gained, so ship, Hull and Fragile scale it alike. */
export function hpMultiplier(loadout: Loadout, rules: Rules): number {
  return (1 + 0.05 * loadout.ranks.hull) * SHIPS[loadout.ship].hp * rules.playerHp;
}

export function computeStats(
  world: Pick<World, "loadout" | "rules" | "power" | "passives" | "mythics" | "boons">,
): Stats {
  const { loadout, rules } = world;
  const { ranks } = loadout;
  const boons = boonStats(world);
  const power = (id: PassiveId) => world.power[id] ?? 0;
  const glass = world.mythics.includes("reactor");
  const twin = world.mythics.includes("twin");
  return {
    moveSpeed:
      BASE_STATS.moveSpeed *
      SHIPS[loadout.ship].speed *
      (1 + 0.02 * ranks.drive) *
      (1 + 0.08 * power("thrusters")) *
      (world.mythics.includes("horizon") ? HORIZON.speed : 1) *
      boons.moveSpeed,
    maxHp: Math.round(
      (BASE_STATS.maxHp + 20 * power("plating") + boons.maxHp) *
        hpMultiplier(loadout, rules) *
        (glass ? REACTOR.hp : 1),
    ),
    pickupRadius:
      BASE_STATS.pickupRadius * (1 + 0.1 * ranks.collector) * (1 + 0.4 * power("magnet")) * boons.pickupRadius,
    cooldownMul: BASE_STATS.cooldownMul * 0.92 ** power("capacitor") * boons.recharge,
    damageMul:
      BASE_STATS.damageMul *
      (1 + 0.03 * ranks.coils) *
      (1 + 0.12 * power("overcharge")) *
      (glass ? REACTOR.damage : 1) *
      (twin ? 1 + TWIN.damage : 1),
    critChance: Math.min(MAX_CRIT_CHANCE, BASE_STATS.critChance + 0.02 * ranks.optics + 0.08 * power("targeting")),
    critMul: BASE_STATS.critMul + 0.3 * power("breaker"),
    extraProjectiles: (world.passives.splitter ?? 0) + (twin ? TWIN.projectiles : 0),
  };
}
