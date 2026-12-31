/** The stats of the choice of three: what each is worth and how often it can be taken. */
import type { Offer, World } from "../types.ts";

export type BoonId = "reticle" | "bulkhead" | "dampers" | "boosters" | "coolant" | "tractor";
type BoonRole = "damage" | "toughness" | "utility";

/** Every one of these is per card taken. The two shares multiply up, so neither ever reaches nothing. */
export const BULKHEAD_HP = 30;
const RETICLE_CRIT = 0.1;
const DAMPERS_TAKEN = 0.88;
const COOLANT_RECHARGE = 0.9;
const BOOSTERS_SPEED = 0.08;
const TRACTOR_RADIUS = 0.4;
/** What each level gained in endless multiplies max HP by. */
export const ENDLESS_HP_PER_LEVEL = 1.02;

interface BoonInfo {
  name: string;
  role: BoonRole;
  /** More than this and the ship could not be killed, or not be steered. Crit chance has no such limit. */
  max: number;
  /** What `n` of them come to. */
  total: (n: number) => string;
}

const percent = (n: number): string => `${Math.round(100 * n)}%`;

export const BOON_INFO: Record<BoonId, BoonInfo> = {
  // First, as the HUD's change key needs the one without a limit at its head.
  reticle: {
    name: "Reticle",
    role: "damage",
    max: Infinity,
    total: (n) => `+${percent(RETICLE_CRIT * n)} crit chance`,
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
};

/** A card of the choice of three, whose weapon cards are Amplifies that count several times over. */
export const isBoon = (offer: Offer): boolean => offer.kind === "boon" || offer.times !== undefined;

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
}

export const createBoonState = (): BoonState => ({ taken: {}, quiet: 0, modLevels: 0 });

export type Taken = Pick<World, "boons">;

/** What the choices so far do to the ship's numbers. */
export function boonStats({ boons: { taken } }: Taken) {
  const n = (id: BoonId): number => taken[id] ?? 0;
  return {
    critChance: RETICLE_CRIT * n("reticle"),
    maxHp: BULKHEAD_HP * n("bulkhead"),
    moveSpeed: 1 + BOOSTERS_SPEED * n("boosters"),
    recharge: COOLANT_RECHARGE ** n("coolant"),
    pickupRadius: 1 + TRACTOR_RADIUS * n("tractor"),
  };
}

/** The share of every hit that still gets through. */
export const damageTaken = ({ boons }: Taken): number => DAMPERS_TAKEN ** (boons.taken.dampers ?? 0);
