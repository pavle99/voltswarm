import { choosingMod, drawMods, spareMod } from "../mods/choice.ts";
import type { ModId } from "../mods/info.ts";
import { breakerText, magnetText, thrustersText } from "../passives/text.ts";
import type { MythicId, Offer, PassiveId, Rarity, World, WeaponId } from "../types.ts";
import { amplifiable, amplifyOffer, weaponByDamage } from "./amplify.ts";
import { applyHeal, applyOffer, HEAL } from "./apply.ts";
import { isBoon } from "./boon-info.ts";
import { boonDue, boonOffers, choosingBoon, countQuiet } from "./boon-offer.ts";
import { evolutionOffers } from "./evolutions.ts";
import { choosingMythic, drawMythics, mythicMoment, mythicOffers } from "./mythic-offer.ts";
import { quietAmplify } from "./quiet.ts";
import { RARITIES, rarityFor } from "./rarity.ts";
import { fits, type SlotKind, unlocked } from "./slots.ts";
import { type Info, WEAPON_INFO } from "./weapon-info.ts";

export const PASSIVE_INFO: Record<PassiveId, Info> = {
  thrusters: { name: "Thrusters", maxLevel: 5, describe: (_, m) => thrustersText(m) },
  plating: { name: "Plating", maxLevel: 5, describe: (_, m) => `+${20 * m} max HP and repair ${20 * m}.` },
  magnet: { name: "Magnet", maxLevel: 5, describe: (_, m) => magnetText(m) },
  capacitor: {
    name: "Capacitor",
    maxLevel: 5,
    describe: (_, m) => `Weapons recharge ${Math.round(100 * (1 - 0.92 ** m))}% faster.`,
  },
  overcharge: { name: "Overcharge", maxLevel: 5, describe: (_, m) => `+${Math.round(12 * m)}% damage.` },
  targeting: { name: "Targeting", maxLevel: 5, describe: (_, m) => `+${Math.round(8 * m)}% critical hit chance.` },
  breaker: { name: "Breaker", maxLevel: 5, describe: (_, m) => breakerText(m) },
  splitter: {
    name: "Splitter",
    maxLevel: 3,
    describe: () => "+1 Arc jump, Orbit blade, Pulse ring, Lance beam, Wake spark, mine, drone and harpoon.",
  },
};

/** Splitter adds whole projectiles, so it can't scale: every copy is this rarity. */
const SPLITTER_RARITY: Rarity = "epic";

function levelOf(world: World, kind: SlotKind, id: WeaponId | PassiveId): number {
  return kind === "weapon"
    ? (world.weapons.find((w) => w.id === id)?.level ?? 0)
    : (world.passives[id as PassiveId] ?? 0);
}

function infoFor(kind: SlotKind, id: WeaponId | PassiveId): Info {
  return kind === "weapon" ? WEAPON_INFO[id as WeaponId] : PASSIVE_INFO[id as PassiveId];
}

function rollRarity(world: World): Rarity {
  return rarityFor(world.rng.rarity.next(), world.loadout.ranks.luck);
}

function offerFor(world: World, kind: SlotKind, id: WeaponId | PassiveId, rolled = rollRarity(world)): Offer {
  const info = infoFor(kind, id);
  const current = levelOf(world, kind, id);
  const level = current + 1;
  const rarity = id === "splitter" ? SPLITTER_RARITY : rolled;
  const { passive, weapon } = RARITIES[rarity];
  let description = info.describe(level, passive);
  if (kind === "weapon" && weapon > 0) description += ` +${Math.round(weapon * 100)}% damage.`;
  return { kind, id, rarity, name: info.name, description, level, maxLevel: info.maxLevel, isNew: current === 0 };
}

type Candidate = { kind: SlotKind; id: WeaponId | PassiveId };

/** What can still be offered: not maxed, not banished, unlocked, and owned or with a slot to go in. */
function candidatesFor(world: World): Candidate[] {
  return [
    ...(Object.keys(WEAPON_INFO) as WeaponId[]).map((id) => ({ kind: "weapon" as const, id })),
    ...(Object.keys(PASSIVE_INFO) as PassiveId[]).map((id) => ({ kind: "passive" as const, id })),
  ].filter(
    ({ kind, id }) =>
      levelOf(world, kind, id) < infoFor(kind, id).maxLevel &&
      !world.banished.has(id) &&
      unlocked(world, id) &&
      fits(world, kind, id),
  );
}

function draw(world: World, candidates: Candidate[]): Offer {
  const { kind, id } = candidates.splice(world.rng.offer.int(candidates.length), 1)[0];
  return offerFor(world, kind, id);
}

/**
 * One more card to go with `shown`: an upgrade from `candidates` (which loses it), or an Amplify card
 * once they are used up. Null when there is neither.
 */
function deal(world: World, shown: Offer[], candidates: Candidate[]): Offer | null {
  const weapons = candidates.length > 0 ? [] : amplifiable(world, shown);
  if (candidates.length === 0 && weapons.length === 0) return null;
  if (candidates.length > 0) return draw(world, candidates);
  return amplifyOffer(weapons[world.rng.offer.int(weapons.length)], rollRarity(world));
}

function repairOffer(): Offer {
  return {
    kind: "heal",
    id: "heal",
    rarity: "common",
    name: "Repair",
    description: `Restore ${HEAL} HP.`,
    level: 1,
    maxLevel: 1,
    isNew: false,
  };
}

/**
 * Up to three distinct upgrades, topped up with Amplify cards; a heal if there is not even one of those.
 * Locked cards stay where they are.
 * A ready evolution always takes a free card per path, without luck being involved.
 * With too few free cards there is an extra one.
 */
function makeOffers(world: World): Offer[] {
  const held = world.offers.flatMap((offer, i) => (offer.locked ? [{ offer, slot: offer.slot ?? i }] : []));
  const locked = held.map((h) => h.offer);
  const kept = new Set(locked.map((o) => o.id));
  const candidates = candidatesFor(world).filter((c) => !kept.has(c.id));
  const offers: Offer[] = [];
  const evolutions = evolutionOffers(world).filter((o) => !kept.has(o.id));
  for (let i = held.length; i < 3; i++) {
    const card = evolutions.shift() ?? deal(world, [...offers, ...locked], candidates);
    if (card) offers.push(card);
  }
  // Back where they were, or at the end if there are too few cards to reach that far.
  for (const { offer, slot } of held) {
    delete offer.slot;
    offers.splice(slot, 0, offer);
  }
  offers.push(...evolutions);
  if (offers.length === 0) {
    offers.push(repairOffer());
  }
  return offers;
}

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

/** Another card for one that was banished from among `others`. */
function spareCard(world: World, others: Offer[]): Offer | null {
  const shown = new Set(others.map((o) => o.id));
  const spare = candidatesFor(world).filter((c) => !shown.has(c.id));
  return deal(world, others, spare);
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

/** Opens a choice of mods if one is owed and any mod still fits. One that can't be made is paid in damage or health. */
function openModChoice(world: World): boolean {
  while (world.pendingMods > 0) {
    const offers = drawMods(world);
    if (offers.length > 0) {
      if (world.endless && world.pendingLevels > 0 && world.readyMods.length === 0) world.boons.modLevels++;
      openAside(world, offers, "modOffer");
      return true;
    }
    world.pendingMods--;
    // A weapon's ready-made mod is a bonus: with none left to give, nothing takes its place.
    if (world.readyMods.shift()) continue;
    if (!quietAmplify(world, "legendary")) applyHeal(world);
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

/** Takes the pending levels that leave nothing to choose, then offers the next that does. */
function openLevels(world: World): void {
  while (world.pendingLevels > 0 && onlyAmplifyLeft(world)) {
    if (boonDue(world)) return openBoonChoice(world);
    if (!quietAmplify(world)) break;
    countQuiet(world);
    world.pendingLevels--;
  }
  if (world.pendingLevels > 0) openLevelUp(world);
}

export function openLevelUp(world: World): void {
  world.status = "levelup";
  if (!mythicMoment(world)) {
    openCards(world);
    return;
  }
  openAside(world, mythicOffers(world), "mythicOffer");
}

/**
 * Opens what is waiting: a risen Phoenix's successor, then chests, then mods, then level-ups. Does
 * nothing when there is none.
 */
export function openPending(world: World): void {
  if (world.rebirth) openLevelUp(world);
  else if (world.pendingChests > 0) {
    world.reward = chestReward(world);
    world.status = "chest";
  } else if (!openModChoice(world)) openLevels(world);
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
    world.readyMods.shift();
  } else if (world.rebirth) world.rebirth = false;
  else world.pendingLevels--;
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
 * What was just taken may have levelled what a locked card offers, or filled the slot it needs:
 * bring the card up to date, or hand the lock back.
 */
function refreshLocked(world: World): void {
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
  refreshLocked(world);
  world.status = "playing";
  openPending(world);
}
