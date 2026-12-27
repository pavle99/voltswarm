/** The endless upgrades: what each is worth and how often it can be taken. Damage has none, it is an Amplify card. */
import type { Offer, World } from "../types.ts";

export type BoonId = "bulkhead" | "dampers" | "boosters" | "coolant" | "tractor";
export type BoonRole = "toughness" | "utility";

/** Every one of these is per card taken. The two shares multiply up, so neither ever reaches nothing. */
export const BULKHEAD_HP = 30;
const DAMPERS_TAKEN = 0.88;
const COOLANT_RECHARGE = 0.9;
const BOOSTERS_SPEED = 0.08;
const TRACTOR_RADIUS = 0.4;

interface BoonInfo {
  name: string;
  role: BoonRole;
  /** More than this and the ship could not be killed, or not be steered. */
  max: number;
  /** What `n` of them come to. */
  total: (n: number) => string;
}

const percent = (n: number): string => `${Math.round(100 * n)}%`;

export const BOON_INFO: Record<BoonId, BoonInfo> = {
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

/** A card of the endless choice, whose damage card is an Amplify that counts several times over. */
export const isBoon = (offer: Offer): boolean => offer.kind === "boon" || offer.times !== undefined;

export const BOON_IDS = Object.keys(BOON_INFO) as BoonId[];

/** The choices made in endless, and what decides when the next one comes. */
export interface BoonState {
  taken: Partial<Record<BoonId, number>>;
  /** Automatic Amplifies since the last choice. */
  quiet: number;
  /** Mod choices opened by levels that are still to be handed out. */
  modLevels: number;
}

export const createBoonState = (): BoonState => ({ taken: {}, quiet: 0, modLevels: 0 });

export type Taken = Pick<World, "boons">;

/** What the choices so far do to the ship's numbers. */
export function boonStats({ boons: { taken } }: Taken) {
  const n = (id: BoonId): number => taken[id] ?? 0;
  return {
    maxHp: BULKHEAD_HP * n("bulkhead"),
    moveSpeed: 1 + BOOSTERS_SPEED * n("boosters"),
    recharge: COOLANT_RECHARGE ** n("coolant"),
    pickupRadius: 1 + TRACTOR_RADIUS * n("tractor"),
  };
}

/** The share of every hit that still gets through. */
export const damageTaken = ({ boons }: Taken): number => DAMPERS_TAKEN ** (boons.taken.dampers ?? 0);
