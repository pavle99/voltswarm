/** The stats of the choice of three: what each is worth and how often it can be taken. */
import type { Offer, PassiveId, WeaponId, World } from "../types.ts";

export type BoonId = "reticle" | "warhead" | "bulkhead" | "dampers" | "boosters" | "coolant" | "tractor" | "charm";
type BoonRole = "damage" | "toughness" | "utility";

/** Every one of these is per card taken. The two shares multiply up, so neither ever reaches nothing. */
export const BULKHEAD_HP = 30;
const RETICLE_CRIT = 0.1;
const WARHEAD_CRIT = 0.15;
const DAMPERS_TAKEN = 0.88;
const COOLANT_RECHARGE = 0.9;
const BOOSTERS_SPEED = 0.08;
const TRACTOR_RADIUS = 0.4;
const CHARM_LUCK = 10;
/** What each level gained in endless multiplies max HP by. */
export const ENDLESS_HP_PER_LEVEL = 1.02;

interface BoonInfo {
  name: string;
  role: BoonRole;
  /** More than this and the ship could not be killed, or not be steered. Crits have no such limit. */
  max: number;
  /** What `n` of them come to. */
  total: (n: number) => string;
}

const percent = (n: number): string => `${Math.round(100 * n)}%`;

export const BOON_INFO: Record<BoonId, BoonInfo> = {
  reticle: {
    name: "Reticle",
    role: "damage",
    max: Infinity,
    total: (n) => `+${percent(RETICLE_CRIT * n)} crit chance`,
  },
  warhead: {
    name: "Warhead",
    role: "damage",
    max: Infinity,
    total: (n) => `+${percent(WARHEAD_CRIT * n)} crit damage`,
  },
  bulkhead: { name: "Bulkhead", role: "toughness", max: 10, total: (n) => `+${BULKHEAD_HP * n} max HP` },
  dampers: {
    name: "Dampers",
    role: "toughness",
    max: 5,
    total: (n) => `${percent(1 - DAMPERS_TAKEN ** n)} less damage taken`,
  },
  boosters: { name: "Boosters", role: "utility", max: 3, total: (n) => `+${percent(BOOSTERS_SPEED * n)} move speed` },
  coolant: {
    name: "Coolant",
    role: "utility",
    max: 4,
    total: (n) => `Weapons recharge ${percent(1 - COOLANT_RECHARGE ** n)} faster`,
  },
  tractor: { name: "Tractor", role: "utility", max: 3, total: (n) => `+${percent(TRACTOR_RADIUS * n)} pickup radius` },
  // Luck makes gems bigger, and so levels faster. Five are worth about a tenth more XP.
  charm: { name: "Charm", role: "utility", max: 5, total: (n) => `+${CHARM_LUCK * n} Luck` },
};

/** A card of a choice of three: a stat, an endless step, or an Amplify that counts several times over. */
export const isBoon = (offer: Offer): boolean =>
  offer.kind === "boon" || offer.kind === "extra" || offer.times !== undefined;

export const BOON_IDS = Object.keys(BOON_INFO) as BoonId[];

/** The choices made, and what decides when the next one comes. */
export interface BoonState {
  taken: Partial<Record<BoonId, number>>;
  /** Automatic Amplifies since the last choice. */
  quiet: number;
  /** Mod choices opened by levels that are still to be handed out. */
  modLevels: number;
  /** Levels gained in endless, each of which made the hull bigger. Missing in runs saved before this. */
  grown?: number;
  /** Endless steps taken past each weapon's or passive's level. Missing in runs saved before this. */
  extra?: Partial<Record<WeaponId | PassiveId, number>>;
  /** Cards locked in one choice, for the next. Those of normal level-ups wait elsewhere. Missing when there are none. */
  kept?: Offer[];
}

/** What one of those steps adds: damage to a weapon, or this share of a Common card to a passive. */
export const WEAPON_STEP = 0.35;
export const PASSIVE_STEP = 0.5;

export const createBoonState = (): BoonState => ({ taken: {}, quiet: 0, modLevels: 0 });

export type Taken = Pick<World, "boons">;

/** What the choices so far do to the ship's numbers. */
export function boonStats({ boons: { taken } }: Taken) {
  const n = (id: BoonId): number => taken[id] ?? 0;
  return {
    critChance: RETICLE_CRIT * n("reticle"),
    critMul: WARHEAD_CRIT * n("warhead"),
    maxHp: BULKHEAD_HP * n("bulkhead"),
    moveSpeed: 1 + BOOSTERS_SPEED * n("boosters"),
    recharge: COOLANT_RECHARGE ** n("coolant"),
    pickupRadius: 1 + TRACTOR_RADIUS * n("tractor"),
    luck: CHARM_LUCK * n("charm"),
  };
}

/** The share of every hit that still gets through. */
export const damageTaken = ({ boons }: Taken): number => DAMPERS_TAKEN ** (boons.taken.dampers ?? 0);
