/** Charge paid once for the first win with each starting weapon at each threat level. */
import type { World } from "../types.ts";
import type { HistoryEntry } from "./history.ts";
import { tally } from "./mastery.ts";
import { START_WEAPONS, type StartWeapon } from "./start-weapons.ts";
import { MAX_THREAT } from "./threat.ts";

/** A level's bounty is this times the level, so level 0 has none. */
const BOUNTY_PER_LEVEL = 10;

/** The highest level paid with each weapon. A win pays everything below it, so there are no gaps. */
export type Bounties = Partial<Record<StartWeapon, number>>;

/** What a win with this weapon at this level would pay now. */
export function bountyDue(paid: Bounties, weapon: StartWeapon, level: number): number {
  let due = 0;
  for (let n = (paid[weapon] ?? 0) + 1; n <= level; n++) due += n * BOUNTY_PER_LEVEL;
  return due;
}

/** What one finished run pays. The daily run is not counted. */
export function runBounty(paid: Bounties, world: World): number {
  if (world.status !== "won" || world.daily !== null || world.cheated) return 0;
  return bountyDue(paid, world.loadout.weapon, world.loadout.threat);
}

export function claimBounty(paid: Bounties, weapon: StartWeapon, level: number): Bounties {
  return level > (paid[weapon] ?? 0) ? { ...paid, [weapon]: level } : paid;
}

/**
 * Pays for the wins the match history shows, which pays nothing the second time. A run's first weapon is
 * the one it started with. Debug runs never reach the history.
 */
export function historyBounties(paid: Bounties, history: readonly HistoryEntry[]): { paid: Bounties; earned: number } {
  let out = paid;
  let earned = 0;
  for (const { won, daily, threat, weapons } of history) {
    const weapon = START_WEAPONS.find((id) => id === weapons[0]?.id);
    if (!won || daily !== null || !weapon) continue;
    earned += bountyDue(out, weapon, threat);
    out = claimBounty(out, weapon, threat);
  }
  return { paid: out, earned };
}

/** Accepts whatever was saved and keeps only what makes sense. */
export const parseBounties = (saved: unknown): Bounties => tally(saved, MAX_THREAT);
