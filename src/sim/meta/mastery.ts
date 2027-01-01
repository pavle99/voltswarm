/**
 * Weapon mastery: four ranks for each weapon, bought with Charge. A rank opens an option for that
 * weapon and never just adds damage. Ranks can be refunded at full price. The daily run has none.
 */
import type { WeaponId, World } from "../types.ts";
import { WEAPON_INFO } from "../upgrades/weapon-info.ts";
import type { Profile } from "./meta.ts";
import { START_WEAPONS, startUnlock } from "./start-weapons.ts";

/** What the ranks open, in the order they are bought. */
export const SIGNATURE_RANK = 1;
export const READY_RANK = 2;
export const THIRD_RANK = 3;
export const SLOT_RANK = 4;
export const MASTERY_COSTS = [150, 300, 600, 1200] as const;
export const MASTERY_MAX = MASTERY_COSTS.length;
/** Won runs with the weapon evolved that each rank asks for. The first asks for a level instead. */
const WINS_NEEDED = [0, 1, 3, 5] as const;

export type MasteryRanks = Partial<Record<WeaponId, number>>;

export interface Mastery {
  ranks: MasteryRanks;
  /** Weapons a run has taken to their highest level. */
  maxed: WeaponId[];
  /** Won runs that held the weapon evolved. */
  wins: Partial<Record<WeaponId, number>>;
}

export const emptyMastery = (): Mastery => ({ ranks: {}, maxed: [], wins: {} });

export const masteryRank = ({ loadout }: Pick<World, "loadout">, weapon: WeaponId): number =>
  // Runs saved before mastery existed have none.
  loadout.mastery?.[weapon] ?? 0;

/** Every rank of every weapon, for the headless runs and tests. */
export const fullMastery = (): MasteryRanks => Object.fromEntries(START_WEAPONS.map((id) => [id, MASTERY_MAX]));

/** A saved whole number from 1 to `max` for each weapon that has one. */
export function tally(saved: unknown, max: number): Partial<Record<WeaponId, number>> {
  const from = (saved ?? {}) as Partial<Record<WeaponId, unknown>>;
  const out: Partial<Record<WeaponId, number>> = {};
  for (const id of START_WEAPONS) {
    const n = from[id];
    if (typeof n === "number" && Number.isFinite(n) && n >= 1) out[id] = Math.min(Math.floor(n), max);
  }
  return out;
}

/** Accepts whatever was saved and keeps only what makes sense. */
export function parseMastery(saved: unknown): Mastery {
  const s = (saved ?? {}) as Partial<Record<keyof Mastery, unknown>>;
  const maxed = Array.isArray(s.maxed) ? s.maxed : [];
  return {
    ranks: tally(s.ranks, MASTERY_MAX),
    maxed: START_WEAPONS.filter((id) => maxed.includes(id)),
    wins: tally(s.wins, Number.MAX_SAFE_INTEGER),
  };
}

/** What a finished run adds towards the requirements. */
export function creditMastery(mastery: Mastery, world: World): Mastery {
  const maxed = new Set(mastery.maxed);
  const wins = { ...mastery.wins };
  for (const { id, level, evolved } of world.weapons) {
    if (level >= WEAPON_INFO[id].maxLevel) maxed.add(id);
    if (evolved && world.status === "won") wins[id] = (wins[id] ?? 0) + 1;
  }
  return { ...mastery, maxed: START_WEAPONS.filter((id) => maxed.has(id)), wins };
}

/** How far the profile is towards what `rank` asks for. */
export function masteryNeed(p: Profile, weapon: WeaponId, rank: number): { have: number; need: number } {
  if (rank === SIGNATURE_RANK) {
    // Opening a weapon as a start has always taken a level 5. Arc starts open, so only the record says.
    const reached = p.mastery.maxed.includes(weapon) || (weapon !== "arc" && p.unlocked.includes(startUnlock(weapon)));
    return { have: reached ? 1 : 0, need: 1 };
  }
  const need = WINS_NEEDED[rank - 1];
  return { have: Math.min(p.mastery.wins[weapon] ?? 0, need), need };
}

export function masteryMet(p: Profile, weapon: WeaponId, rank: number): boolean {
  const { have, need } = masteryNeed(p, weapon, rank);
  return have >= need;
}

/** The profile after buying the weapon's next rank, or null if there is none, or it can't be paid or earned yet. */
export function buyMastery(p: Profile, weapon: WeaponId): Profile | null {
  const rank = p.mastery.ranks[weapon] ?? 0;
  if (rank >= MASTERY_MAX || p.charge < MASTERY_COSTS[rank] || !masteryMet(p, weapon, rank + 1)) return null;
  const ranks = { ...p.mastery.ranks, [weapon]: rank + 1 };
  return { ...p, charge: p.charge - MASTERY_COSTS[rank], mastery: { ...p.mastery, ranks } };
}

/** Sells back the weapon's latest rank at the price paid, or null if there is none. */
export function sellMastery(p: Profile, weapon: WeaponId): Profile | null {
  const rank = p.mastery.ranks[weapon] ?? 0;
  if (rank <= 0) return null;
  const ranks = { ...p.mastery.ranks, [weapon]: rank - 1 };
  if (rank === 1) delete ranks[weapon];
  return { ...p, charge: p.charge + MASTERY_COSTS[rank - 1], mastery: { ...p.mastery, ranks } };
}

/** Sells every rank of every weapon back at full price. What was earned towards them stays. */
export function refundMastery(p: Profile): Profile {
  let charge = p.charge;
  for (const id of START_WEAPONS) for (let r = 0; r < (p.mastery.ranks[id] ?? 0); r++) charge += MASTERY_COSTS[r];
  return { ...p, charge, mastery: { ...p.mastery, ranks: {} } };
}
