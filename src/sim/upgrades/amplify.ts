/** Repeatable damage cards for owned weapons. They fill the gaps once the normal upgrades run short. */
import type { EvolutionId, Offer, Rarity, WeaponId, WeaponState, World } from "../types.ts";
import { EVOLUTIONS } from "./evolutions.ts";
import { RARITIES } from "./rarity.ts";
import { WEAPON_INFO } from "./weapon-info.ts";

/** Weapon damage a Common one adds; rarer ones add as much more as a passive would. */
const AMPLIFY = 0.08;

export const amplifyBonus = (rarity: Rarity, times = 1): number => AMPLIFY * RARITIES[rarity].passive * times;

/** The weapon a card is about, if any. */
function weaponOf(offer: Offer): WeaponId | null {
  if (offer.kind === "evolution") return EVOLUTIONS[offer.id as EvolutionId].weapon;
  return offer.kind === "weapon" || offer.kind === "amplify" ? (offer.id as WeaponId) : null;
}

/** Owned weapons that no card in `shown` is about. A banished one stays out of the cards. */
export function amplifiable(world: World, shown: readonly Offer[]): WeaponState[] {
  const taken = new Set(shown.map(weaponOf));
  return world.weapons.filter((w) => !taken.has(w.id) && !world.banished.has(w.id));
}

export function amplifyOffer(weapon: WeaponState, rarity: Rarity, times?: number): Offer {
  const name = weapon.evolved ? EVOLUTIONS[weapon.evolved].name : WEAPON_INFO[weapon.id].name;
  return {
    kind: "amplify",
    id: weapon.id,
    rarity,
    name: `Amplify ${name}`,
    description: `+${Math.round(amplifyBonus(rarity, times) * 100)}% ${name} damage.`,
    level: 1,
    maxLevel: 1,
    isNew: false,
    ...(times && { times }),
  };
}
