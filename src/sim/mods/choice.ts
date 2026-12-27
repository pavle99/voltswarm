/** The choice of a mod: when one is owed, what its three cards say and what taking one does. */
import type { Offer, WeaponState, World } from "../types.ts";
import { MOD_IDS, MOD_INFO, type ModId, MODS_PER_WEAPON, takes } from "./info.ts";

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

/** Every mod the run may still be offered, with each weapon that can take it. */
export function modPairs(world: World): Pair[] {
  const open = MOD_IDS.filter((mod) => world.loadout.mods.includes(mod) && !world.banished.has(mod));
  return world.weapons.flatMap((weapon) => open.filter((mod) => takes(weapon, mod)).map((mod) => ({ weapon, mod })));
}

function card({ weapon, mod }: Pair): Offer {
  const { name, description } = MOD_INFO[mod];
  const level = (weapon.mods?.length ?? 0) + 1;
  const about = { name, description, level, maxLevel: MODS_PER_WEAPON, isNew: false };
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
    offers.push(card(from[world.rng.mods.int(from.length)]));
  }
  return offers;
}

/** One card in place of a banished one, or null when every other is already on the table. */
export function spareMod(world: World, others: readonly Offer[]): Offer | null {
  const left = modPairs(world).filter((p) => !others.some((o) => same(o, p)));
  return left.length > 0 ? card(left[world.rng.mods.int(left.length)]) : null;
}

export const choosingMod = (world: World): boolean => world.offers[0]?.kind === "mod";

export function applyMod(world: World, offer: Offer): void {
  const weapon = world.weapons.find((w) => w.id === offer.weapon);
  if (weapon) (weapon.mods ??= []).push(offer.id as ModId);
}
