/** What a cache holds. */
import { luckOf } from "../luck.ts";
import { cacheEpicChance } from "../meta/threat.ts";
import type { Offer, Rarity, World } from "../types.ts";
import { amplifiable, amplifyOffer, weaponByDamage } from "./amplify.ts";
import { candidatesFor, levelOf, offerFor, repairOffer } from "./deal.ts";
import { evolutionOffers } from "./evolutions.ts";
import { rarityFor } from "./rarity.ts";
import { fits } from "./slots.ts";

/** The evolution cards among them: one is chosen before the rest of the cache is given. */
export const cacheForms = (reward: readonly Offer[]): Offer[] => reward.filter((o) => o.kind === "evolution");

/**
 * What a chest holds: one to three different upgrades, Rare or better (more of them Epic from Threat 6), all
 * of them granted. They build on what the player already has, so none is unwanted. Amplify cards make up the
 * number once there are too few, mostly for the weapons that do the most damage.
 * A ready evolution is always inside, as a card per path, of which one is chosen first (see claimChest).
 * Every chest reward is decided here.
 */
export function chestReward(world: World): Offer[] {
  const rng = world.rng.chest;
  const count = world.chestSizes[0] || 1;
  const open = candidatesFor(world);
  const owned = open.filter((c) => levelOf(world, c.kind, c.id) > 0);
  let candidates = owned.length > 0 ? owned : open;
  const epic = cacheEpicChance(world.loadout.threat);
  const roll = (): Rarity => {
    const rolled = rarityFor(rng.next(), luckOf(world));
    if (rolled === "epic" || rolled === "legendary") return rolled;
    // Below Threat 6 no number is drawn, so those runs play as they always have.
    return epic > 0 && rng.next() < epic ? "epic" : "rare";
  };
  const reward: Offer[] = evolutionOffers(world);
  // The paths together count as one of the chest's upgrades.
  const size = reward.length > 0 ? count + reward.length - 1 : count;
  while (reward.length < size && candidates.length > 0) {
    const { kind, id } = candidates.splice(rng.int(candidates.length), 1)[0];
    reward.push(offerFor(world, kind, id, roll()));
    // Two new ones may be after the same last slot.
    candidates = candidates.filter((c) => fits(world, c.kind, c.id, reward));
  }
  while (reward.length < size) {
    const weapons = amplifiable(world, reward);
    if (weapons.length === 0) break;
    reward.push(amplifyOffer(weaponByDamage(world, weapons, rng.next()), roll()));
  }
  if (reward.length === 0) reward.push(repairOffer());
  return reward;
}
