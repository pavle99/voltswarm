/** A run owns only so many weapons, passives and Mythics. Evolutions take no slot. */
import { MYTHIC_SLOTS, PASSIVE_SLOTS, WEAPON_SLOTS } from "../constants.ts";
import type { MythicId, Offer, PassiveId, WeaponId, World } from "../types.ts";

export type SlotKind = "weapon" | "passive";

export const SLOTS: Record<SlotKind | "mythic", number> = {
  weapon: WEAPON_SLOTS,
  passive: PASSIVE_SLOTS,
  mythic: MYTHIC_SLOTS,
};

/** The run's Mythics in the order of their slots, without the empty ones. */
export const ownedMythics = ({ mythics }: Pick<World, "mythics">): MythicId[] => mythics.filter((id) => id !== null);

export function slotsUsed(world: World, kind: SlotKind | "mythic"): number {
  if (kind === "mythic") return ownedMythics(world).length;
  if (kind === "weapon") return world.weapons.length;
  return Object.values(world.passives).filter((level) => level > 0).length;
}

function owns(world: World, kind: SlotKind, id: WeaponId | PassiveId): boolean {
  return kind === "weapon" ? world.weapons.some((w) => w.id === id) : (world.passives[id as PassiveId] ?? 0) > 0;
}

/** Whether the run owns this or has a slot left for it. New ones among `coming` count as taken. */
export function fits(
  world: World,
  kind: SlotKind,
  id: WeaponId | PassiveId,
  coming: readonly Pick<Offer, "kind" | "isNew">[] = [],
): boolean {
  if (owns(world, kind, id)) return true;
  return slotsUsed(world, kind) + coming.filter((o) => o.isNew && o.kind === kind).length < SLOTS[kind];
}

/**
 * Everything is in the card pool from the start, except the Lance, unless the run started with it, and
 * Regenerator in a run that allows no repair.
 */
export function unlocked(world: World, id: WeaponId | PassiveId): boolean {
  if (id === "regenerator") return world.rules.healDrops;
  return id !== "lance" || world.loadout.lance || world.loadout.weapon === "lance";
}

/** Owned, among the cards `coming`, or something later cards can still bring once those have taken their slots. */
export function obtainable(
  world: World,
  kind: SlotKind,
  id: WeaponId | PassiveId,
  coming: readonly Pick<Offer, "kind" | "id" | "isNew">[] = [],
): boolean {
  if (owns(world, kind, id) || coming.some((o) => o.kind === kind && o.id === id)) return true;
  return unlocked(world, id) && !world.banished.has(id) && fits(world, kind, id, coming);
}
