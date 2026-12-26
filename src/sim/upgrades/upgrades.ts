import { computeStats, hpMultiplier } from "../stats.ts";
import type { EvolutionId, MythicId, Offer, PassiveId, Rarity, World, WeaponId } from "../types.ts";
import { amplifiable, amplifyBonus, amplifyOffer } from "./amplify.ts";
import { evolutionOffers, evolve } from "./evolutions.ts";
import { choosingMythic, drawMythics, mythicMoment, mythicOffers } from "./mythic-offer.ts";
import { RARITIES, rarityFor } from "./rarity.ts";
import { fits, type SlotKind, unlocked } from "./slots.ts";
import { type Info, WEAPON_INFO } from "./weapon-info.ts";

export const PASSIVE_INFO: Record<PassiveId, Info> = {
  thrusters: { name: "Thrusters", maxLevel: 5, describe: (_, m) => `+${Math.round(8 * m)}% move speed.` },
  plating: { name: "Plating", maxLevel: 5, describe: (_, m) => `+${20 * m} max HP and repair ${20 * m}.` },
  magnet: { name: "Magnet", maxLevel: 5, describe: (_, m) => `+${Math.round(40 * m)}% pickup radius.` },
  capacitor: {
    name: "Capacitor",
    maxLevel: 5,
    describe: (_, m) => `Weapons recharge ${Math.round(100 * (1 - 0.92 ** m))}% faster.`,
  },
  overcharge: { name: "Overcharge", maxLevel: 5, describe: (_, m) => `+${Math.round(12 * m)}% damage.` },
  targeting: { name: "Targeting", maxLevel: 5, describe: (_, m) => `+${Math.round(8 * m)}% critical hit chance.` },
  breaker: { name: "Breaker", maxLevel: 5, describe: (_, m) => `+${Math.round(30 * m)}% critical hit damage.` },
  splitter: {
    name: "Splitter",
    maxLevel: 3,
    describe: () => "+1 Arc jump, Orbit blade, Pulse ring, Lance beam, Wake spark, mine, drone and harpoon.",
  },
};

/** Splitter adds whole projectiles, so it can't scale: every copy is this rarity. */
const SPLITTER_RARITY: Rarity = "epic";

const HEAL = 30;

function recomputeStats(world: World): void {
  world.stats = computeStats(world);
  world.player.maxHp = world.stats.maxHp;
}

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
 * A ready evolution always takes two free cards, one per path, without luck being involved.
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
  offer.kind === "weapon" || offer.kind === "passive" || offer.kind === "mythic";

/** A lock would be wasted on an evolution or a Mythic. A rare Amplify card can be worth one. */
export const canLock = (offer: Offer): boolean =>
  offer.kind !== "evolution" && offer.kind !== "heal" && offer.kind !== "mythic";

/** Throws the unlocked cards away for new ones. Amplify cards come back with a new rarity. */
export function rerollOffers(world: World): void {
  if (world.status !== "levelup" || world.rerolls <= 0 || world.offers[0]?.kind === "heal") return;
  if (world.offers.every((o) => o.locked || o.kind === "evolution")) return;
  world.rerolls--;
  world.offers = choosingMythic(world) ? drawMythics(world, world.offers.length, world.offers) : makeOffers(world);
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
  world.banished.add(offer.id as WeaponId | PassiveId | MythicId);
  const others = world.offers.filter((_, i) => i !== index);
  const card = choosingMythic(world) ? spareMythic(world, others) : spareCard(world, others);
  if (card) world.offers[index] = card;
  else world.offers = others;
  if (world.offers.length === 0) openCards(world);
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

/** Brings back the locked cards a choice of Mythics put aside. */
function returnHeld(world: World): void {
  world.offers.push(...world.held);
  world.held = [];
}

/** Deals the usual cards. */
function openCards(world: World): void {
  returnHeld(world);
  world.offers = makeOffers(world);
}

export function openLevelUp(world: World): void {
  world.status = "levelup";
  if (!mythicMoment(world)) {
    openCards(world);
    return;
  }
  world.held = world.offers;
  world.offers = mythicOffers(world);
  world.events.push("mythicOffer", world.player.x, world.player.y);
}

/** Adds a Mythic, in the place of `swap` if one has to go. */
export function grantMythic(world: World, id: MythicId, swap: MythicId | null = null): void {
  const at = swap ? world.mythics.indexOf(swap) : -1;
  if (at >= 0) world.mythics[at] = id;
  else world.mythics.push(id);
  const { x, y } = world.player;
  if (id === "siege") world.mythicState.siege = { x, y, charge: 0 };
  world.events.push("mythic", x, y, 0, id);
  recomputeStats(world);
  world.player.hp = Math.min(world.player.hp, world.player.maxHp);
}

/** A new weapon, or a level and a damage boost for an owned one. */
function applyWeapon(world: World, offer: Offer): void {
  const { weapon } = RARITIES[offer.rarity];
  const id = offer.id as WeaponId;
  const owned = world.weapons.find((w) => w.id === id);
  if (owned) {
    owned.level = offer.level;
    owned.boost += weapon;
  } else world.weapons.push({ id, level: 1, boost: 1 + weapon, timer: 0 });
}

function applyPassive(world: World, offer: Offer): void {
  const p = world.player;
  const { passive } = RARITIES[offer.rarity];
  const id = offer.id as PassiveId;
  world.passives[id] = offer.level;
  world.power[id] = (world.power[id] ?? 0) + passive;
  recomputeStats(world);
  if (id === "plating")
    p.hp = Math.min(p.maxHp, p.hp + Math.round(20 * passive * hpMultiplier(world.loadout, world.rules)));
}

function applyAmplify(world: World, offer: Offer): void {
  const weapon = world.weapons.find((w) => w.id === offer.id);
  if (weapon) weapon.boost += amplifyBonus(offer.rarity);
}

function applyHeal({ player }: World): void {
  player.hp = Math.min(player.maxHp, player.hp + HEAL);
}

const APPLY: Record<Offer["kind"], (world: World, offer: Offer) => void> = {
  weapon: applyWeapon,
  passive: applyPassive,
  mythic: (world, offer) => grantMythic(world, offer.id as MythicId),
  evolution: (world, offer) => evolve(world, offer.id as EvolutionId),
  amplify: applyAmplify,
  heal: applyHeal,
};

/** Gives the player what one card says. */
function applyOffer(world: World, offer: Offer): void {
  // Only levels go into the history: the build cards show one line for each.
  if (offer.kind === "weapon" || offer.kind === "passive") {
    (world.history[offer.id as WeaponId | PassiveId] ??= [])[offer.level - 1] = offer.rarity;
  }
  APPLY[offer.kind](world, offer);
}

/** Opens what is waiting: a risen Phoenix's successor, then chests, then level-ups. Does nothing when there is none. */
export function openPending(world: World): void {
  if (world.rebirth) openLevelUp(world);
  else if (world.pendingChests > 0) {
    world.reward = chestReward(world);
    world.status = "chest";
  } else if (world.pendingLevels > 0) openLevelUp(world);
}

/** Applies the picked offer, then either offers the next pending level or resumes. */
export function chooseUpgrade(world: World, index: number): void {
  if (world.status !== "levelup") return;
  const offer = world.offers[index];
  if (!offer) return;
  applyOffer(world, offer);
  world.events.push("choose", world.player.x, world.player.y);
  // The Phoenix's successor is no level-up.
  if (world.rebirth) world.rebirth = false;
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
 * number once there are too few.
 * A ready evolution is always inside, as two cards of which one is taken.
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
  // The two paths count as one of the chest's upgrades.
  const size = reward.length > 0 ? count + 1 : count;
  while (reward.length < size && candidates.length > 0) {
    const { kind, id } = candidates.splice(rng.int(candidates.length), 1)[0];
    reward.push(offerFor(world, kind, id, roll()));
    // Two new ones may be after the same last slot.
    candidates = candidates.filter((c) => fits(world, c.kind, c.id, reward));
  }
  while (reward.length < size) {
    const weapons = amplifiable(world, reward);
    if (weapons.length === 0) break;
    reward.push(amplifyOffer(weapons[rng.int(weapons.length)], roll()));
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
 * Of two evolution cards only the one at `pick` is taken.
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
