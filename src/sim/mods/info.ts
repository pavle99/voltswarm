/** What the weapon mods are, and which weapon takes which. */
import type { WeaponId, WeaponState } from "../types.ts";

export type ModId =
  | "echo"
  | "cinders"
  | "overload"
  | "repulsor"
  | "fracture"
  | "chill"
  | "splinter"
  | "cull"
  | "leech"
  | "opener"
  | "salvage"
  | SignatureId;

/** The mods only one weapon can take, which its first mastery rank opens. */
export type SignatureId =
  | "grounding"
  | "parry"
  | "harvest"
  | "afterglow"
  | "rekindle"
  | "lodestone"
  | "payload"
  | "keg";

export const MOD_INFO: Record<ModId, { name: string; description: string }> = {
  echo: { name: "Echo", description: "Hits land again a moment later for 12%." },
  cinders: { name: "Cinders", description: "Kills leave a burning spot for 2 s." },
  overload: { name: "Overload", description: "Hits 45% harder, fires 15% slower." },
  repulsor: { name: "Repulsor", description: "Hits shove back enemies that get close." },
  fracture: { name: "Fracture", description: "Every 6th hit on an enemy bursts around it." },
  chill: { name: "Chill", description: "Hits slow enemies down." },
  splinter: { name: "Splinter", description: "Every 5th hit jumps to a second enemy." },
  cull: { name: "Cull", description: "Finishes off enemies below 7% health." },
  leech: {
    name: "Leech",
    description:
      "Every 10th kill repairs 1 HP, up to 0.5% of max HP a second. Below 40% health, where repair is allowed: 4 HP, up to 2%.",
  },
  opener: { name: "Opener", description: "+35% damage to enemies above 70% health." },
  salvage: { name: "Salvage", description: "An elite it hit in the last 4 s repairs 10% of max HP when destroyed." },
  grounding: { name: "Grounding", description: "The last enemy a bolt reaches is stopped in its tracks." },
  parry: { name: "Parry", description: "Blades catch enemy shots and throw a spark back for each." },
  harvest: { name: "Harvest", description: "Rings drag the XP gems they pass over towards you." },
  afterglow: { name: "Afterglow", description: "The beam leaves the ground burning for a moment." },
  rekindle: { name: "Rekindle", description: "A kill on the trail lights it up again." },
  lodestone: { name: "Lodestone", description: "A mine drags enemies in just before it blows." },
  payload: { name: "Payload", description: "A drone's last bite before it returns bursts. Aegis: every sixth ram." },
  keg: { name: "Powder Keg", description: "A catch explodes when its harpoon lets go." },
};
export const MOD_IDS = Object.keys(MOD_INFO) as ModId[];

export const SIGNATURE_MODS: Record<WeaponId, SignatureId> = {
  arc: "grounding",
  orbit: "parry",
  pulse: "harvest",
  lance: "afterglow",
  wake: "rekindle",
  mines: "lodestone",
  drones: "payload",
  harpoon: "keg",
};

const SIGNATURES = new Set<ModId>(Object.values(SIGNATURE_MODS));
export const isSignature = (mod: ModId): boolean => SIGNATURES.has(mod);

/** The mods any weapon may be offered, without mastery. */
export const SHARED_MOD_IDS = MOD_IDS.filter((mod): mod is Exclude<ModId, SignatureId> => !isSignature(mod));

export const MODS_PER_WEAPON = 2;
/** With mastery's last rank. */
export const MOST_MODS = MODS_PER_WEAPON + 1;

/** Orbit's blades have no recharge to slow down, and they shove already. */
const NEVER: Partial<Record<ModId, readonly WeaponId[]>> = { overload: ["orbit"], repulsor: ["orbit"] };

export const suits = (mod: ModId, weapon: WeaponId): boolean =>
  isSignature(mod) ? SIGNATURE_MODS[weapon] === mod : !NEVER[mod]?.includes(weapon);

/** Whether this weapon, with room for `slots` mods, can still take this one. */
export const takes = (weapon: WeaponState, mod: ModId, slots = MODS_PER_WEAPON): boolean =>
  (weapon.mods?.length ?? 0) < slots && !weapon.mods?.includes(mod) && suits(mod, weapon.id);
