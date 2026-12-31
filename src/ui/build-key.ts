/** A fingerprint of the build. No DOM, so it can be tested in Node. */
import { MYTHIC_SLOTS } from "../sim/constants.ts";
import { MOD_IDS, MODS_PER_WEAPON } from "../sim/mods/info.ts";
import type { WeaponId, World } from "../sim/types.ts";
import { BOON_IDS } from "../sim/upgrades/boon-info.ts";
import { MYTHIC_IDS } from "../sim/upgrades/mythics.ts";
import { PASSIVE_IDS, WEAPON_IDS } from "./ids.ts";

/** No level goes above 5, and an evolved weapon counts as one more. */
const PASSIVE_BASE = 6;
const WEAPON_BASE = 7;
/** One of the Mythics, or none. */
const MYTHIC_BASE = MYTHIC_IDS.length + 1;
/** More banishes than a run can hold. */
const BANISH_BASE = 16;
/** One more than the most any chosen upgrade with a limit can be taken. The one without a limit comes first. */
const BOON_BASE = 11;
/** Whole percents of weapon bonus, wrapping round: one card adds far less than this. */
const BOOST_BASE = 512;
/** More endless steps than a run is likely to reach, wrapping round past that. */
const STEP_BASE = 4096;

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
  // One digit a slot, since they are shown in the order they were taken.
  for (let i = 0; i < MYTHIC_SLOTS; i++) key = key * MYTHIC_BASE + MYTHIC_IDS.indexOf(world.mythics[i]) + 1;
  // A banished passive can close off an evolution.
  return key * BANISH_BASE + (world.banished.size % BANISH_BASE);
}

/** The mods, which the two keys above have no room for. */
export function modsKey({ weapons }: World): number {
  let key = 0;
  for (const w of weapons) {
    for (let i = 0; i < MODS_PER_WEAPON; i++) {
      const mod = w.mods?.[i];
      key = key * (MOD_IDS.length + 1) + (mod ? MOD_IDS.indexOf(mod) + 1 : 0);
    }
  }
  return key;
}

/** The chosen upgrades, and how many endless steps were taken. */
export function boonsKey({ boons }: World): number {
  let key = 0;
  for (const id of BOON_IDS) key = key * BOON_BASE + (boons.taken[id] ?? 0);
  // Steps are only ever added, so their total tells every change.
  let steps = 0;
  for (const id in boons.extra) steps += boons.extra[id as WeaponId]!;
  return key * STEP_BASE + (steps % STEP_BASE);
}
