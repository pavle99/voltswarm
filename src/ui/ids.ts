/** The weapons and passives in the order the UI lists them. No DOM, so it can be used in Node. */
import type { PassiveId, WeaponId, World } from "../sim/types.ts";
import { BOON_IDS, type BoonId } from "../sim/upgrades/boon-info.ts";
import { PASSIVE_INFO } from "../sim/upgrades/passive-info.ts";
import { WEAPON_INFO } from "../sim/upgrades/weapon-info.ts";

export const WEAPON_IDS = Object.keys(WEAPON_INFO) as WeaponId[];
export const PASSIVE_IDS = Object.keys(PASSIVE_INFO) as PassiveId[];

export const ownedPassives = (world: Pick<World, "passives">): PassiveId[] =>
  PASSIVE_IDS.filter((id) => world.passives[id]);

export const ownedBoons = (world: { boons: Pick<World["boons"], "taken"> }): BoonId[] =>
  BOON_IDS.filter((id) => world.boons.taken[id]);
