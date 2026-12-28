/**
 * Cards that wait can go stale: a chest or a shrine may level what one offers, fill the slot it needs or
 * hand over its Mythic. Only such a card changes, so putting a choice off never deals a new one for free.
 */
import { choosingMod } from "../mods/choice.ts";
import type { Offer, PassiveId, World, WeaponId } from "../types.ts";
import { amplifyOffer } from "./amplify.ts";
import { choosingBoon } from "./boon-offer.ts";
import { levelOf, makeOffers, offerFor, repairOffer, spareCard } from "./deal.ts";
import { evolutionOffers } from "./evolutions.ts";
import { choosingMythic, drawMythics, mythicSlotsFull, usefulMythics } from "./mythic-offer.ts";
import { fits } from "./slots.ts";

/**
 * What was just taken may have levelled what a locked card offers, or filled the slot it needs:
 * bring the card up to date, or hand the lock back.
 */
export function refreshLocked(world: World): void {
  world.offers = world.offers.flatMap((o) => {
    if (o.kind !== "weapon" && o.kind !== "passive") return [o];
    const id = o.id as WeaponId | PassiveId;
    if (levelOf(world, o.kind, id) >= o.maxLevel || !fits(world, o.kind, id)) {
      world.locks++;
      return [];
    }
    if (levelOf(world, o.kind, id) + 1 === o.level) return [o];
    return [{ ...offerFor(world, o.kind, id, o.rarity), locked: o.locked, slot: o.slot }];
  });
}

/** An Amplify card whose weapon has evolved, which goes by another name since. */
function renamed(world: World, offer: Offer): Offer {
  const weapon = world.weapons.find((w) => w.id === offer.id)!;
  const now = amplifyOffer(weapon, offer.rarity, offer.times);
  return now.name === offer.name ? offer : { ...now, locked: offer.locked, slot: offer.slot };
}

/** The card as it reads now: the same object if nothing about it changed, or null if it can't be taken. */
function upToDate(world: World, offer: Offer): Offer | null {
  const { kind, locked, slot } = offer;
  if (kind === "evolution") return evolutionOffers(world).some((o) => o.id === offer.id) ? offer : null;
  if (kind === "amplify") return renamed(world, offer);
  if (kind !== "weapon" && kind !== "passive") return offer;
  const id = offer.id as WeaponId | PassiveId;
  const level = levelOf(world, kind, id);
  if (level >= offer.maxLevel || !fits(world, kind, id)) return null;
  return level + 1 === offer.level ? offer : { ...offerFor(world, kind, id, offer.rarity), locked, slot };
}

/** In place of a card that can't be taken any more: a form that became ready, else what a banish would deal. */
function replacement(world: World, others: Offer[]): Offer | null {
  const ready = evolutionOffers(world).find((o) => others.every((other) => other.id !== o.id));
  return ready ?? spareCard(world, others);
}

/** The usual cards, each brought up to date on its own. A lost card hands its lock back. */
function refreshCards(world: World): void {
  const fresh = world.offers.map((o) => upToDate(world, o));
  if (fresh.every((o, i) => o === world.offers[i])) return;
  const shown = fresh.filter((o) => o !== null);
  fresh.forEach((card, i) => {
    if (card) return;
    if (world.offers[i].locked) world.locks++;
    const other = replacement(world, shown);
    if (other) shown.splice(Math.min(i, shown.length), 0, other);
  });
  world.offers = shown.length > 0 ? shown : [repairOffer()];
}

/** A shrine may have taken one of the Mythics on the table. With the slots full, the usual cards come instead. */
function refreshMythics(world: World): void {
  if (mythicSlotsFull(world) || usefulMythics(world).length === 0) {
    world.offers = world.held;
    world.held = [];
    refreshLocked(world);
    world.offers = makeOffers(world);
    return;
  }
  const useful = new Set<string>(usefulMythics(world));
  if (world.offers.every((o) => useful.has(o.id))) return;
  const shown = world.offers.filter((o) => useful.has(o.id));
  world.offers.forEach((card, i) => {
    if (useful.has(card.id)) return;
    const [other] = drawMythics(world, 1, shown);
    if (shown.every((o) => o.id !== other.id)) shown.splice(Math.min(i, shown.length), 0, other);
  });
  world.offers = shown;
}

/** Brings the cards of a choice that was put off up to date. Mods and endless upgrades can't go stale. */
export function refreshKept(world: World): void {
  if (choosingMythic(world)) refreshMythics(world);
  else if (!choosingMod(world) && !choosingBoon(world)) refreshCards(world);
}
