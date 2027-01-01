import { choosingMod, drawMods, dropUnfitMods, modPairs, spareMod, uncountModLevel } from "../mods/choice.ts";
import type { ModId } from "../mods/info.ts";
import type { MythicId, Offer, PassiveId, World, WeaponId } from "../types.ts";
import { applyHeal, applyOffer } from "./apply.ts";
import { autoPicks, notePicked, pickCard, takenForYou } from "./auto-pick.ts";
import { type BoonId, isBoon } from "./boon-info.ts";
import { boonDue, boonOffers, canBanishBoon, choosingBoon, dealBoons, openedMods, takeKept } from "./boon-offer.ts";
import { cacheForms, chestReward } from "./cache.ts";
import { makeOffers, spareCard } from "./deal.ts";
import { refreshKept, refreshLocked } from "./kept.ts";
import { choosingMythic, drawMythics, mythicLevel, mythicMoment, mythicOffers } from "./mythic-offer.ts";
import { giveQuiet, onlyAmplifyLeft, takeQuietLevels } from "./quiet-levels.ts";
import { noteGiven, quietAmplify } from "./quiet.ts";

/**
 * An evolution comes back by itself, and a normal level-up's Amplify is only there when nothing better is: banishing
 * either gains nothing. The last thing a choice of endless upgrades could show has to stay.
 */
export function canBanish(world: World, offer: Offer): boolean {
  if (isBoon(offer)) return canBanishBoon(world, offer);
  return offer.kind === "weapon" || offer.kind === "passive" || offer.kind === "mythic" || offer.kind === "mod";
}

/** A lock would be wasted on an evolution, a Mythic or a mod. A rare Amplify card can be worth one. */
export const canLock = (offer: Offer): boolean =>
  offer.kind !== "evolution" && offer.kind !== "heal" && offer.kind !== "mythic" && offer.kind !== "mod";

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
  if (choosingBoon(world))
    return boonOffers(
      world,
      offers,
      offers.filter((o) => o.locked),
    );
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
  if (world.status !== "levelup" || world.banishes <= 0 || !offer || !canBanish(world, offer)) return;
  world.banishes--;
  // As unlocking it first would: one that came from an earlier level-up was used.
  if (offer.locked === "new") world.locks++;
  world.banished.add(offer.id as WeaponId | PassiveId | MythicId | ModId | BoonId);
  if (offer.kind === "mod") {
    banishMod(world, index);
    return;
  }
  if (isBoon(offer)) {
    banishBoon(world, index);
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
  // The one being chosen stays owed, to be paid another way if nothing is left.
  if (world.queue.hold) dropUnfitMods(world, 1);
  if (others.length > 0) return;
  returnHeld(world);
  world.status = "playing";
  openPending(world);
}

/** An endless upgrade goes, and another takes its place if there is one. */
function banishBoon(world: World, index: number): void {
  const { id } = world.offers[index];
  const others = world.offers.filter((_, i) => i !== index);
  world.offers = others.toSpliced(index, 0, ...dealBoons(world, [], others));
  // A banished weapon gets no Amplify, so one locked at a normal level-up is no use any more.
  const held = world.held.filter((o) => o.id !== id);
  world.locks += world.held.length - held.length;
  world.held = held;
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
  // A choice that is taken at once opens no screen, so it makes no sound.
  if (event !== "boonOffer" || !autoPicks(world)) world.events.push(event, world.player.x, world.player.y);
}

/** A mod that can't be made is paid in damage or health. */
function payMod(world: World): void {
  world.pendingMods--;
  // A weapon's ready-made mod is a bonus: with none left to give, nothing takes its place.
  if (world.readyMods.shift()) return;
  uncountModLevel(world);
  if (!quietAmplify(world, "legendary")) applyHeal(world);
}

/**
 * A level that opens a choice of mods doesn't count towards the choice of three. With level-ups opened by the
 * player it was noted as it was gained, since the level may be given before the mods are chosen.
 */
function noteModLevel(world: World): void {
  if (world.readyMods.length > 0) return;
  if (world.queue.counted > 0) world.queue.counted--;
  else if (!world.queue.hold && world.pendingLevels > 0) world.boons.modLevels++;
}

/** Opens a choice of mods if one is owed and any mod still fits. */
function openModChoice(world: World): boolean {
  while (world.pendingMods > 0) {
    const offers = drawMods(world);
    if (offers.length > 0) {
      noteModLevel(world);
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
  openAside(world, boonOffers(world, [], takeKept(world)), "boonOffer");
}

/** Opens an endless choice that was put by. */
function openBanked(world: World): boolean {
  if (world.queue.banked === 0) return false;
  const offers = boonOffers(world, [], takeKept(world));
  if (offers.length > 0) {
    openAside(world, offers, "boonOffer");
    return true;
  }
  // The choices before it took the last there was, so it is a level like any other.
  world.queue.banked--;
  world.pendingLevels++;
  return false;
}

/** Takes the pending levels that leave nothing to choose, then offers the next that does. */
function openLevels(world: World): void {
  takeQuietLevels(world);
  if (openBanked(world) || world.pendingLevels === 0) return;
  const nothingElse = onlyAmplifyLeft(world);
  if (nothingElse && boonDue(world)) {
    openBoonChoice(world);
    return;
  }
  // With every weapon banished a level has only Repair to give. The choice of three still comes in its turn.
  if (nothingElse && !openedMods(world)) world.boons.quiet++;
  openLevelUp(world);
}

export function openLevelUp(world: World): void {
  // Handed out by hand, so its mod choice is no longer owed against an automatic Amplify.
  if (!world.rebirth && openedMods(world)) world.boons.modLevels--;
  world.status = "levelup";
  if (!mythicMoment(world)) {
    openCards(world);
    return;
  }
  openAside(world, mythicOffers(world), "mythicOffer");
}

function takeReward(world: World, reward: readonly Offer[]): void {
  for (const offer of reward) applyOffer(world, offer, "cached");
  world.events.push("choose", world.player.x, world.player.y);
}

/** The open chest has given everything it held. */
function closeChest(world: World): void {
  world.pendingChests--;
  world.chestSizes.shift();
  world.chestsOpened++;
  // A closed choice is brought up to date when it opens again.
  if (!world.queue.shelved) refreshLocked(world);
}

/** Opens the chests in turn. One with nothing to choose or to build on is given as it is. True at one to show. */
function openChests(world: World): boolean {
  while (world.pendingChests > 0) {
    const reward = chestReward(world);
    if (!reward.every((o) => o.kind === "amplify" || o.kind === "heal")) {
      world.reward = reward;
      world.status = "chest";
      return true;
    }
    for (const offer of reward) noteGiven(world, "cache", offer);
    takeReward(world, reward);
    closeChest(world);
  }
  return false;
}

/** Puts the choice that was closed back on the table. */
function reopen(world: World): void {
  world.queue.shelved = false;
  world.status = "levelup";
  refreshKept(world);
}

/** A risen Phoenix's successor comes first, then chests, then a choice that was closed, mods and level-ups. */
function openNext(world: World): void {
  if (world.rebirth && !world.queue.shelved) {
    openLevelUp(world);
    return;
  }
  if (openChests(world)) return;
  if (world.queue.hold) giveQuiet(world);
  if (world.queue.shelved) reopen(world);
  else if (!openModChoice(world)) openLevels(world);
}

/**
 * With level-ups waiting to be opened, only what needs no choice happens: chests open, and what can't be
 * chosen is given.
 */
function openUnasked(world: World): void {
  if (openChests(world)) return;
  while (!world.queue.shelved && world.pendingMods > 0 && modPairs(world).length === 0) payMod(world);
  giveQuiet(world);
}

function openDue(world: World): void {
  if (world.queue.hold && !world.queue.opening) {
    openUnasked(world);
    return;
  }
  openNext(world);
  if (world.status === "playing") world.queue.opening = false;
}

/** With level-ups waiting to be opened, deals the next one that can be taken for the player. */
function dealUnasked(world: World): void {
  const { queue } = world;
  if (queue.shelved) {
    if (takenForYou(world.offers)) reopen(world);
    else if (choosingMod(world)) pickBehindMods(world);
    return;
  }
  // A Phoenix's successor or a Mythic waits for the player, and so do the levels behind it.
  if (world.rebirth || (queue.banked === 0 && (world.pendingLevels === 0 || mythicLevel(world)))) return;
  openLevels(world);
}

/** A closed choice of mods stays as it is while the levels behind it are taken. */
function pickBehindMods(world: World): void {
  const { offers, held } = world;
  world.offers = held;
  world.held = [];
  world.queue.shelved = false;
  refreshLocked(world);
  openPending(world);
  world.held = world.offers;
  world.offers = offers;
  world.queue.shelved = true;
}

/** Takes one level-up for the player, if the setting asks for it and there is one to take. */
function pickForPlayer(world: World): boolean {
  if (!autoPicks(world)) return false;
  if (world.status === "playing" && world.queue.hold) dealUnasked(world);
  if (world.status !== "levelup" || !takenForYou(world.offers)) return false;
  const offer = pickCard(world.offers, world.rng.picks);
  notePicked(world, offer);
  takeOffer(world, offer);
  return true;
}

/** Opens what is due. Does nothing when there is none. */
export function openPending(world: World): void {
  do openDue(world);
  while (pickForPlayer(world));
}

/** How many choices are waiting. */
export const waitingCount = (world: World): number =>
  world.pendingLevels + world.pendingMods + world.queue.banked + (world.rebirth ? 1 : 0);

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
  world.queue.keptLevel ||= !world.rebirth && !choosingMod(world) && !(world.queue.banked > 0 && choosingBoon(world));
  world.queue.shelved = true;
  world.queue.opening = false;
  world.status = "playing";
}

/** Applies the picked offer, then either offers the next pending level or resumes. */
export function chooseUpgrade(world: World, index: number): void {
  if (world.status !== "levelup") return;
  const offer = world.offers[index];
  if (!offer) return;
  takeOffer(world, offer);
  openPending(world);
}

/** Locked cards wait for the next level-up, and those of an endless choice for the next one of their own. */
function keepLocked(world: World, taken: Offer): void {
  const kept: Offer[] = world.offers.flatMap((o, slot) =>
    o !== taken && o.locked ? [{ ...o, locked: "held", slot }] : [],
  );
  const aside = isBoon(taken);
  if (aside && kept.length > 0) world.boons.kept = kept;
  world.offers = aside ? [] : kept;
}

function takeOffer(world: World, offer: Offer): void {
  applyOffer(world, offer);
  world.events.push("choose", world.player.x, world.player.y);
  // Neither a mod nor the Phoenix's successor is a level-up.
  if (offer.kind === "mod") {
    world.pendingMods--;
    // A chest may have readied another weapon since these cards were dealt.
    if (world.readyMods[0] === offer.weapon) world.readyMods.shift();
  } else if (isBoon(offer) && world.queue.banked > 0) world.queue.banked--;
  else if (world.rebirth && !world.queue.keptLevel) world.rebirth = false;
  else world.pendingLevels--;
  world.queue.keptLevel = false;
  keepLocked(world, offer);
  returnHeld(world);
  refreshLocked(world);
  world.status = "playing";
}

/**
 * Takes the evolution card at `pick` if the open cache has a form to choose, and everything in it if not. What else
 * the cache holds then stays open. Without a pick no form is taken. Moves on to whatever is waiting once it is empty.
 */
export function claimChest(world: World, pick?: number): void {
  if (world.status !== "chest") return;
  const forms = cacheForms(world.reward);
  if (forms.length === 0) takeReward(world, world.reward);
  else {
    const form = pick === undefined ? undefined : forms[pick];
    if (!form) return;
    takeReward(world, [form]);
    world.reward = world.reward.filter((o) => o.kind !== "evolution");
    if (world.reward.length > 0) return;
  }
  closeChest(world);
  world.reward = [];
  world.status = "playing";
  openPending(world);
}
