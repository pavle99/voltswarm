/** A fingerprint of the build. No DOM, so it can be tested in Node. */
import { MYTHIC_SLOTS } from "../sim/constants.ts";
import { MOD_IDS, MOST_MODS } from "../sim/mods/info.ts";
import type { MythicId, WeaponId, World } from "../sim/types.ts";
import { BOON_IDS, BOON_INFO, type BoonId } from "../sim/upgrades/boon-info.ts";
import { MYTHIC_IDS } from "../sim/upgrades/mythics.ts";
import { PASSIVE_IDS, WEAPON_IDS } from "./ids.ts";

/** No level goes above 5, and an evolved weapon counts as one more. */
const PASSIVE_BASE = 6;
const WEAPON_BASE = 7;
/** One of the Mythics, or none. */
const MYTHIC_BASE = MYTHIC_IDS.length + 1;
/** More banishes than a run can hold. */
const BANISH_BASE = 16;
/** Whole percents of weapon bonus, wrapping round: one card adds far less than this. */
const BOOST_BASE = 512;
/** More endless steps, or chosen upgrades of a kind without a limit, than a run is likely to reach, wrapping round past that. */
const OPEN_BASE = 4096;
/** What each chosen upgrade needs: one more than the most it can be taken. */
const BOON_BASES = BOON_IDS.map((id): [BoonId, number] => {
  const { max } = BOON_INFO[id];
  return [id, Number.isFinite(max) ? max + 1 : OPEN_BASE];
});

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
  // One digit a slot, as each Mythic is shown in its own. An empty one is 0.
  for (let i = 0; i < MYTHIC_SLOTS; i++)
    key = key * MYTHIC_BASE + (MYTHIC_IDS as (MythicId | null)[]).indexOf(world.mythics[i]) + 1;
  // A banished passive can close off an evolution.
  return key * BANISH_BASE + (world.banished.size % BANISH_BASE);
}

/** The mods, which the two keys above have no room for. */
export function modsKey({ weapons }: World): number {
  let key = 0;
  for (const w of weapons) {
    for (let i = 0; i < MOST_MODS; i++) {
      const mod = w.mods?.[i];
      key = key * (MOD_IDS.length + 1) + (mod ? MOD_IDS.indexOf(mod) + 1 : 0);
    }
  }
  return key;
}

/** The chosen upgrades, and how many endless steps were taken. */
export function boonsKey({ boons }: World): number {
  let key = 0;
  for (const [id, base] of BOON_BASES) key = key * base + ((boons.taken[id] ?? 0) % base);
  // Steps are only ever added, so their total tells every change.
  let steps = 0;
  for (const id in boons.extra) steps += boons.extra[id as WeaponId]!;
  return key * OPEN_BASE + (steps % OPEN_BASE);
}
