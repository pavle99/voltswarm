/** Dealing the usual cards: what can be offered and what each card says. */
import { luckOf } from "../luck.ts";
import { critGain } from "../stats.ts";
import type { Offer, PassiveId, Rarity, World, WeaponId } from "../types.ts";
import { amplifiable, amplifyOffer } from "./amplify.ts";
import { HEAL } from "./apply.ts";
import { evolutionOffers } from "./evolutions.ts";
import { PASSIVE_INFO } from "./passive-info.ts";
import { RARITIES, rarityFor } from "./rarity.ts";
import { fits, type SlotKind, unlocked } from "./slots.ts";
import { type Info, WEAPON_INFO } from "./weapon-info.ts";

/** Splitter adds whole projectiles, so it can't scale: every copy is this rarity. */
const SPLITTER_RARITY: Rarity = "epic";

export function levelOf(world: World, kind: SlotKind, id: WeaponId | PassiveId): number {
  return kind === "weapon"
    ? (world.weapons.find((w) => w.id === id)?.level ?? 0)
    : (world.passives[id as PassiveId] ?? 0);
}

function infoFor(kind: SlotKind, id: WeaponId | PassiveId): Info {
  return kind === "weapon" ? WEAPON_INFO[id as WeaponId] : PASSIVE_INFO[id as PassiveId];
}

/** Targeting's text once some of what it adds is past the cap, else null. */
function overCapText(world: World, passive: number): string | null {
  const gain = critGain(world, 0.08 * passive);
  const chance = Math.round(100 * gain.chance);
  const damage = Math.round(100 * gain.damage);
  if (damage === 0) return null;
  if (chance === 0) return `+${damage}% critical damage, as crit chance is at its most.`;
  return `+${chance}% critical hit chance and +${damage}% critical damage.`;
}

function rollRarity(world: World): Rarity {
  return rarityFor(world.rng.rarity.next(), luckOf(world));
}

export function offerFor(world: World, kind: SlotKind, id: WeaponId | PassiveId, rolled = rollRarity(world)): Offer {
  const info = infoFor(kind, id);
  const current = levelOf(world, kind, id);
  const level = current + 1;
  const rarity = id === "splitter" ? SPLITTER_RARITY : rolled;
  const { passive, weapon } = RARITIES[rarity];
  let description = info.describe(level, passive);
  if (id === "targeting") description = overCapText(world, passive) ?? description;
  if (kind === "weapon" && weapon > 0) description += ` +${Math.round(weapon * 100)}% damage.`;
  return { kind, id, rarity, name: info.name, description, level, maxLevel: info.maxLevel, isNew: current === 0 };
}

export type Candidate = { kind: SlotKind; id: WeaponId | PassiveId };

/** What can still be offered: not maxed, not banished, unlocked, and owned or with a slot to go in. */
export function candidatesFor(world: World): Candidate[] {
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

export function repairOffer(): Offer {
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
export function makeOffers(world: World): Offer[] {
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

/** Another card for one that was banished from among `others`. */
export function spareCard(world: World, others: Offer[]): Offer | null {
  const shown = new Set(others.map((o) => o.id));
  const spare = candidatesFor(world).filter((c) => !shown.has(c.id));
  return deal(world, others, spare);
}
