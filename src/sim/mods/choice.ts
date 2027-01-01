import { masteryRank, READY_RANK, SIGNATURE_RANK, SLOT_RANK } from "../meta/mastery.ts";
/** The choice of a mod: when one is owed, what its three cards say and what taking one does. */
import type { Offer, WeaponState, World } from "../types.ts";
import { isSignature, MOD_IDS, MOD_INFO, type ModId, MODS_PER_WEAPON, MOST_MODS, takes } from "./info.ts";

/** The levels that owe a choice, five of them by the end of a won run, and how often more follow. */
const MOD_LEVELS = [32, 37, 42, 47, 53];
const MOD_EVERY = 6;
const LAST = MOD_LEVELS[MOD_LEVELS.length - 1];
const CARDS = 3;

export const isModLevel = (level: number): boolean =>
  MOD_LEVELS.includes(level) || (level > LAST && (level - LAST) % MOD_EVERY === 0);

interface Pair {
  weapon: WeaponState;
  mod: ModId;
}

/** A signature mod comes with its weapon's mastery, the others with the loadout. */
function opened(world: World, weapon: WeaponState, mod: ModId): boolean {
  // It does nothing but repair. Leech goes on working, as it did before the run could forbid its boost.
  if (mod === "salvage" && !world.rules.healDrops) return false;
  return isSignature(mod) ? masteryRank(world, weapon.id) >= SIGNATURE_RANK : world.loadout.mods.includes(mod);
}

/** How many mods the weapon has room for. */
const slotsFor = (world: World, weapon: WeaponState): number =>
  masteryRank(world, weapon.id) >= SLOT_RANK ? MOST_MODS : MODS_PER_WEAPON;

function pairsFor(world: World, weapon: WeaponState): Pair[] {
  const slots = slotsFor(world, weapon);
  return MOD_IDS.filter(
    (mod) => takes(weapon, mod, slots) && !world.banished.has(mod) && opened(world, weapon, mod),
  ).map((mod) => ({ weapon, mod }));
}

/**
 * Every mod the run may still be offered, with each weapon that can take it. A choice owed to a weapon
 * that just evolved is for that weapon only.
 */
export function modPairs(world: World): Pair[] {
  const only = world.readyMods[0];
  return world.weapons.filter((w) => !only || w.id === only).flatMap((weapon) => pairsFor(world, weapon));
}

/** How many more mods the weapons can take between them. */
const modRoom = (world: World): number =>
  world.weapons.reduce(
    (sum, w) => sum + Math.min(slotsFor(world, w) - (w.mods?.length ?? 0), pairsFor(world, w).length),
    0,
  );

/** Whether one more mod can be owed. Mods waiting for the player to open them have their slots already. */
export const canOweMod = (world: World): boolean =>
  world.queue.hold ? modRoom(world) > world.pendingMods : modPairs(world).length > 0;

/** A level whose mod is not to be chosen after all counts towards the endless choice. */
export function uncountModLevel(world: World): void {
  if (world.queue.counted === 0) return;
  world.queue.counted--;
  world.boons.modLevels = Math.max(0, world.boons.modLevels - 1);
}

/** Forgets the waiting mods that have no slot left, though never more than all but `keep` of them. */
export function dropUnfitMods(world: World, keep = 0): void {
  const fit = Math.max(modRoom(world), keep);
  while (world.pendingMods > fit) {
    world.pendingMods--;
    uncountModLevel(world);
  }
  world.readyMods.splice(world.pendingMods);
}

/** Mastery's second rank: a weapon that just evolved is owed a mod at once, if it can still take one. */
export function readyMade(world: World, weapon: WeaponState): void {
  if (masteryRank(world, weapon.id) < READY_RANK || pairsFor(world, weapon).length === 0) return;
  if (world.queue.hold && !canOweMod(world)) return;
  world.readyMods.push(weapon.id);
  world.pendingMods++;
}

function card(world: World, { weapon, mod }: Pair): Offer {
  const { name, description } = MOD_INFO[mod];
  const level = (weapon.mods?.length ?? 0) + 1;
  const about = { name, description, level, maxLevel: slotsFor(world, weapon), isNew: false };
  return { kind: "mod", id: mod, weapon: weapon.id, rarity: "common", ...about };
}

const same = (offer: Offer, p: Pair): boolean => offer.id === p.mod && offer.weapon === p.weapon.id;

/**
 * Up to `count` cards, none of them among `seen` unless there is nothing else. They differ in both mod
 * and weapon where the build allows, else in mod.
 */
export function drawMods(world: World, count = CARDS, seen: readonly Offer[] = []): Offer[] {
  const all = modPairs(world);
  const fresh = all.filter((p) => !seen.some((o) => same(o, p)));
  const pool = fresh.length >= count ? fresh : all;
  const offers: Offer[] = [];
  while (offers.length < count) {
    const left = pool.filter((p) => !offers.some((o) => same(o, p)));
    if (left.length === 0) break;
    const newMod = left.filter((p) => !offers.some((o) => o.id === p.mod));
    const newBoth = newMod.filter((p) => !offers.some((o) => o.weapon === p.weapon.id));
    const from = [newBoth, newMod, left].find((list) => list.length > 0)!;
    offers.push(card(world, from[world.rng.mods.int(from.length)]));
  }
  return offers;
}

/** One card in place of a banished one, or null when every other is already on the table. */
export function spareMod(world: World, others: readonly Offer[]): Offer | null {
  const left = modPairs(world).filter((p) => !others.some((o) => same(o, p)));
  return left.length > 0 ? card(world, left[world.rng.mods.int(left.length)]) : null;
}

export const choosingMod = (world: World): boolean => world.offers[0]?.kind === "mod";

export function applyMod(world: World, offer: Offer): void {
  const weapon = world.weapons.find((w) => w.id === offer.weapon);
  if (weapon) (weapon.mods ??= []).push(offer.id as ModId);
}
