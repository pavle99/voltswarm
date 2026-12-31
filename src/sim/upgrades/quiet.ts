/** What is given without asking: there is nothing to decide, so the game does not stop for it. */
import { luckOf } from "../luck.ts";
import type { Offer, Rarity, WeaponState, World } from "../types.ts";
import { amplifiable, amplifyBonus, amplifyOffer } from "./amplify.ts";
import { rarityFor } from "./rarity.ts";

export function applyAmplify(world: World, offer: Offer): void {
  const weapon = world.weapons.find((w) => w.id === offer.id);
  if (weapon) weapon.boost += amplifyBonus(offer.rarity, offer.times);
}

/** Where something that came without a screen came from: the game by itself, or a cache. */
export type GivenKey = `${"quiet" | "cache"}:${WeaponState["id"] | "heal"}:${Rarity}`;

export interface GivenState {
  /** What each weapon has been amplified by without asking, levels and mods only. */
  amplified: Partial<Record<WeaponState["id"], number>>;
  /** Damage bonus each weapon got from the cards of level-ups, and of caches. */
  carded: Partial<Record<WeaponState["id"], number>>;
  cached: Partial<Record<WeaponState["id"], number>>;
  /** How often each Amplify or Repair came without a screen. The HUD and the recorder tell of each new one. */
  given: Partial<Record<GivenKey, number>>;
}

/** Counts an Amplify or a Repair that no screen showed, for whoever tells the player about it. */
export function noteGiven(world: World, from: "quiet" | "cache", { id, rarity }: Offer): void {
  const key = `${from}:${id as WeaponState["id"] | "heal"}:${rarity}` as const;
  world.given[key] = (world.given[key] ?? 0) + 1;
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
    offer = amplifyOffer(best, rarity ?? rarityFor(world.rng.rarity.next(), luckOf(world)));
  }
  applyAmplify(world, offer);
  noteGiven(world, "quiet", offer);
  const id = offer.id as WeaponState["id"];
  world.amplified[id] = (world.amplified[id] ?? 0) + amplifyBonus(offer.rarity);
  return true;
}
