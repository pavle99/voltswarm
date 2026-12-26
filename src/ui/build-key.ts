/** A fingerprint of the build. No DOM, so it can be tested in Node. */
import type { WeaponId, World } from "../sim/types.ts";
import { MYTHIC_IDS } from "../sim/upgrades/mythics.ts";
import { PASSIVE_IDS, WEAPON_IDS } from "./ids.ts";

/** No level goes above 5, and an evolved weapon counts as one more. */
const PASSIVE_BASE = 6;
const WEAPON_BASE = 7;
/** More banishes than a run can hold. */
const BANISH_BASE = 16;
/** Whole percents of weapon bonus, wrapping round: one card adds far less than this. */
const BOOST_BASE = 512;

function weaponKey(world: World, id: WeaponId): number {
  for (const w of world.weapons) if (w.id === id) return w.level + (w.evolved ? 1 : 0);
  return 0;
}

/**
 * Together these two numbers stand for everything the HUD's build shows, so it can detect changes
 * without allocating. One number could not hold all of it exactly.
 */
export function weaponsKey(world: World): number {
  let key = 0;
  for (const id of WEAPON_IDS) key = key * WEAPON_BASE + weaponKey(world, id);
  let boost = 0;
  for (const w of world.weapons) boost += w.boost;
  return key * BOOST_BASE + (Math.round(boost * 100) % BOOST_BASE);
}

export function passivesKey(world: World): number {
  let key = 0;
  for (const id of PASSIVE_IDS) key = key * PASSIVE_BASE + (world.passives[id] ?? 0);
  let owned = 0;
  MYTHIC_IDS.forEach((id, i) => (owned |= world.mythics.includes(id) ? 1 << i : 0));
  key = key * 2 ** MYTHIC_IDS.length + owned;
  // A banished passive can close off an evolution.
  return key * BANISH_BASE + (world.banished.size % BANISH_BASE);
}
