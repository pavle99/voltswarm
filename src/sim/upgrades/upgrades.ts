import { choosingMod, drawMods, modPairs, spareMod } from "../mods/choice.ts";
import type { ModId } from "../mods/info.ts";
import type { MythicId, Offer, PassiveId, Rarity, World, WeaponId } from "../types.ts";
import { amplifiable, amplifyOffer, weaponByDamage } from "./amplify.ts";
import { applyHeal, applyOffer } from "./apply.ts";
import { isBoon } from "./boon-info.ts";
import { boonDue, boonOffers, choosingBoon, countQuiet } from "./boon-offer.ts";
import { candidatesFor, levelOf, makeOffers, offerFor, repairOffer, spareCard } from "./deal.ts";
import { evolutionOffers } from "./evolutions.ts";
import { refreshKept, refreshLocked } from "./kept.ts";
import { choosingMythic, drawMythics, mythicMoment, mythicOffers } from "./mythic-offer.ts";
import { quietAmplify } from "./quiet.ts";
import { rarityFor } from "./rarity.ts";
import { fits } from "./slots.ts";

/** An evolution comes back by itself, and Amplify is only there when nothing better is: banishing either gains nothing. */
export const canBanish = (offer: Offer): boolean =>
  offer.kind === "weapon" || offer.kind === "passive" || offer.kind === "mythic" || offer.kind === "mod";

/** A lock would be wasted on an evolution, a Mythic, a mod or an endless upgrade. A rare Amplify card can be worth one. */
export const canLock = (offer: Offer): boolean =>
  !isBoon(offer) &&
  offer.kind !== "evolution" &&
  offer.kind !== "heal" &&
  offer.kind !== "mythic" &&
  offer.kind !== "mod";

/** Throws the unlocked cards away for new ones. Amplify cards come back with a new rarity. */
export function rerollOffers(world: World): void {
  if (world.status !== "levelup" || world.rerolls <= 0 || world.offers[0]?.kind === "heal") return;
  if (world.offers.every((o) => o.locked || o.kind === "evolution")) return;
  world.rerolls--;
  world.offers = redraw(world);
}

/** New cards of the same sort as the ones on the table. */
function redraw(world: World): Offer[] {
  const { offers } = world;
  if (choosingMod(world)) return drawMods(world, offers.length, offers);
  if (choosingBoon(world)) return boonOffers(world, offers);
  return choosingMythic(world) ? drawMythics(world, offers.length, offers) : makeOffers(world);
}

/** Keeps a card through rerolls and later level-ups until it is taken or unlocked. */
export function toggleLock(world: World, index: number): void {
  const offer = world.offers[index];
  if (world.status !== "levelup" || !offer || !canLock(offer)) return;
  if (offer.locked) {
    if (offer.locked === "new") world.locks++;
    delete offer.locked;
  } else if (world.locks > 0) {
    world.locks--;
    offer.locked = "new";
  }
}

/** Removes one card's upgrade from the rest of the run and deals a replacement. */
export function banishOffer(world: World, index: number): void {
  const offer = world.offers[index];
  if (world.status !== "levelup" || world.banishes <= 0 || !offer || !canBanish(offer)) return;
  world.banishes--;
  world.banished.add(offer.id as WeaponId | PassiveId | MythicId | ModId);
  if (offer.kind === "mod") {
    banishMod(world, index);
    return;
  }
  const others = world.offers.filter((_, i) => i !== index);
  const card = choosingMythic(world) ? spareMythic(world, others) : spareCard(world, others);
  // A new array, never a write into the old one: that is how the screen sees the cards changed.
  world.offers = card ? world.offers.map((o, i) => (i === index ? card : o)) : others;
  if (world.offers.length === 0) openCards(world);
}

/** A banished mod goes from every card. With none left to show, what was owed is paid another way. */
function banishMod(world: World, index: number): void {
  const gone = world.offers[index].id;
  const others = world.offers.filter((o) => o.id !== gone);
  for (let i = others.length; i < world.offers.length; i++) {
    const card = spareMod(world, others);
    if (card) others.splice(Math.min(index, others.length), 0, card);
  }
  world.offers = others;
  if (others.length > 0) return;
  returnHeld(world);
  world.status = "playing";
  openPending(world);
}

function spareMythic(world: World, others: Offer[]): Offer | null {
  const [card] = drawMythics(world, 1, others);
  return card && others.every((o) => o.id !== card.id) ? card : null;
}

/** Brings back the locked cards a choice of Mythics, mods or endless upgrades put aside. */
function returnHeld(world: World): void {
  world.offers.push(...world.held);
  world.held = [];
}

/** Deals the usual cards. */
function openCards(world: World): void {
  returnHeld(world);
  world.offers = makeOffers(world);
}

/** Sets the locked cards aside and shows these instead. */
function openAside(world: World, offers: Offer[], event: "mythicOffer" | "modOffer" | "boonOffer"): void {
  world.status = "levelup";
  world.held = world.offers;
  world.offers = offers;
  world.events.push(event, world.player.x, world.player.y);
}

/** A mod that can't be made is paid in damage or health. */
function payMod(world: World): void {
  world.pendingMods--;
  // A weapon's ready-made mod is a bonus: with none left to give, nothing takes its place.
  if (world.readyMods.shift()) return;
  if (!quietAmplify(world, "legendary")) applyHeal(world);
}

/** Opens a choice of mods if one is owed and any mod still fits. */
function openModChoice(world: World): boolean {
  while (world.pendingMods > 0) {
    const offers = drawMods(world);
    if (offers.length > 0) {
      if (world.endless && world.pendingLevels > 0 && world.readyMods.length === 0) world.boons.modLevels++;
      openAside(world, offers, "modOffer");
      return true;
    }
    payMod(world);
  }
  return false;
}

/** The level that is waiting becomes a choice of endless upgrades. */
function openBoonChoice(world: World): void {
  world.boons.quiet = 0;
  openAside(world, boonOffers(world), "boonOffer");
}

/** Nothing but Amplify cards could be dealt for the level that is waiting. */
const onlyAmplifyLeft = (world: World): boolean =>
  !mythicMoment(world) &&
  world.offers.every((o) => o.kind === "amplify") &&
  candidatesFor(world).length === 0 &&
  evolutionOffers(world).length === 0;

/** Takes the pending levels that leave nothing to choose. */
function takeQuietLevels(world: World): void {
  while (world.pendingLevels > 0 && onlyAmplifyLeft(world) && !boonDue(world) && quietAmplify(world)) {
    countQuiet(world);
    world.pendingLevels--;
  }
}

/** Takes the pending levels that leave nothing to choose, then offers the next that does. */
function openLevels(world: World): void {
  takeQuietLevels(world);
  if (world.pendingLevels === 0) return;
  if (onlyAmplifyLeft(world) && boonDue(world)) openBoonChoice(world);
  else openLevelUp(world);
}

export function openLevelUp(world: World): void {
  world.status = "levelup";
  if (!mythicMoment(world)) {
    openCards(world);
    return;
  }
  openAside(world, mythicOffers(world), "mythicOffer");
}

function openChest(world: World): void {
  world.reward = chestReward(world);
  world.status = "chest";
}

/** Puts the choice that was closed back on the table. */
function reopen(world: World): void {
  world.queue.shelved = false;
  world.status = "levelup";
  refreshKept(world);
}

/** A risen Phoenix's successor comes first, then chests, then a choice that was closed, mods and level-ups. */
function openNext(world: World): void {
  if (world.rebirth && !world.queue.shelved) openLevelUp(world);
  else if (world.pendingChests > 0) openChest(world);
  else if (world.queue.shelved) reopen(world);
  else if (!openModChoice(world)) openLevels(world);
}

/**
 * With level-ups waiting to be opened, only what needs no choice happens: chests open, and what can't be
 * chosen is given, unless a choice is ahead of it.
 */
function openUnasked(world: World): void {
  if (world.pendingChests > 0) {
    openChest(world);
    return;
  }
  if (world.queue.shelved || world.rebirth) return;
  while (world.pendingMods > 0 && modPairs(world).length === 0) payMod(world);
  if (world.pendingMods === 0) takeQuietLevels(world);
}

/** Opens what is due. Does nothing when there is none. */
export function openPending(world: World): void {
  if (world.queue.hold && !world.queue.opening) {
    openUnasked(world);
    return;
  }
  openNext(world);
  if (world.status === "playing") world.queue.opening = false;
}

/** How many choices are waiting. */
export const waitingCount = (world: World): number => world.pendingLevels + world.pendingMods + (world.rebirth ? 1 : 0);

/** The player asks for what is waiting. The choices then come one after another until none are left. */
export function openWaiting(world: World): void {
  if (world.status !== "playing" || !world.queue.hold || waitingCount(world) === 0) return;
  world.queue.opening = true;
  openPending(world);
}

/** Leaves the open choice for later, with the same cards, locks and banishes. */
export function closeWaiting(world: World): void {
  if (world.status !== "levelup" || !world.queue.hold) return;
  // A Phoenix may rise before these are picked, and picking them must still pay for the level.
  world.queue.keptLevel ||= !world.rebirth && !choosingMod(world);
  world.queue.shelved = true;
  world.queue.opening = false;
  world.status = "playing";
}

/** Applies the picked offer, then either offers the next pending level or resumes. */
export function chooseUpgrade(world: World, index: number): void {
  if (world.status !== "levelup") return;
  const offer = world.offers[index];
  if (!offer) return;
  applyOffer(world, offer);
  world.events.push("choose", world.player.x, world.player.y);
  // Neither a mod nor the Phoenix's successor is a level-up.
  if (offer.kind === "mod") {
    world.pendingMods--;
    // A chest may have readied another weapon since these cards were dealt.
    if (world.readyMods[0] === offer.weapon) world.readyMods.shift();
  } else if (world.rebirth && !world.queue.keptLevel) world.rebirth = false;
  else world.pendingLevels--;
  world.queue.keptLevel = false;
  // Locked cards wait for the next level-up.
  world.offers = world.offers.flatMap((o, slot) => (o !== offer && o.locked ? [{ ...o, locked: "held", slot }] : []));
  returnHeld(world);
  refreshLocked(world);
  world.status = "playing";
  openPending(world);
}

/**
 * What a chest holds: one to three different upgrades, Rare or better, all of them
 * granted. They build on what the player already has, so none is unwanted. Amplify cards make up the
 * number once there are too few, mostly for the weapons that do the most damage.
 * A ready evolution is always inside, as a card per path of which one is taken.
 * Every chest reward is decided here.
 */
export function chestReward(world: World): Offer[] {
  const rng = world.rng.chest;
  const count = world.chestSizes[0] || 1;
  const open = candidatesFor(world);
  const owned = open.filter((c) => levelOf(world, c.kind, c.id) > 0);
  let candidates = owned.length > 0 ? owned : open;
  const roll = (): Rarity => {
    const rolled = rarityFor(rng.next(), world.loadout.ranks.luck);
    return rolled === "common" || rolled === "uncommon" ? "rare" : rolled;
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

/**
 * Takes everything in the open chest, then moves on to whatever else is waiting.
 * Of the evolution cards only the one at `pick` is taken.
 */
export function claimChest(world: World, pick = 0): void {
  if (world.status !== "chest") return;
  const chosen = world.reward[pick]?.kind === "evolution" ? world.reward[pick] : null;
  for (const offer of world.reward) {
    if (offer.kind !== "evolution" || !chosen || offer === chosen) applyOffer(world, offer);
  }
  world.events.push("choose", world.player.x, world.player.y);
  world.reward = [];
  world.pendingChests--;
  world.chestSizes.shift();
  world.chestsOpened++;
  // A closed choice is brought up to date when it opens again.
  if (!world.queue.shelved) refreshLocked(world);
  world.status = "playing";
  openPending(world);
}
