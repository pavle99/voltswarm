/** Amplify given without asking: there is nothing to decide, so the game does not stop for it. */
import type { Offer, Rarity, WeaponState, World } from "../types.ts";
import { amplifiable, amplifyBonus, amplifyOffer } from "./amplify.ts";
import { rarityFor } from "./rarity.ts";

/** Gains this close together on one weapon are shown as one. */
const SHOWN_TICKS = 180;

export function applyAmplify(world: World, offer: Offer): void {
  const weapon = world.weapons.find((w) => w.id === offer.id);
  if (weapon) weapon.boost += amplifyBonus(offer.rarity);
}

const dealt = (world: World, weapon: WeaponState): number => world.damageBy[weapon.id] ?? 0;

/**
 * Amplifies the weapon that has done the most damage this run, or takes a locked Amplify card if one is
 * waiting. False when there is no weapon to amplify.
 */
export function quietAmplify(world: World, rarity?: Rarity): boolean {
  const held = rarity ? undefined : world.offers.find((o) => o.kind === "amplify" && o.locked);
  let offer: Offer;
  if (held) {
    world.offers.splice(world.offers.indexOf(held), 1);
    offer = held;
  } else {
    const [first, ...rest] = amplifiable(world, []);
    if (!first) return false;
    const best = rest.reduce((a, b) => (dealt(world, b) > dealt(world, a) ? b : a), first);
    offer = amplifyOffer(best, rarity ?? rarityFor(world.rng.rarity.next(), world.loadout.ranks.luck));
  }
  applyAmplify(world, offer);
  const id = offer.id as WeaponState["id"];
  const last = world.quiet;
  const joins = last !== null && last.id === id && world.tick - last.tick < SHOWN_TICKS;
  world.quiet = { id, bonus: amplifyBonus(offer.rarity) + (joins ? last.bonus : 0), tick: world.tick };
  return true;
}
