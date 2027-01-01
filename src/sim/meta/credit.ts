/** Pays what a saved profile or history proves was reached before there was a goal or a bounty for it. */
import { ACHIEVEMENT_IDS, ACHIEVEMENTS, type AchievementId, rewardFor } from "./achievements.ts";
import { historyBounties } from "./bounty.ts";
import type { HistoryEntry } from "./history.ts";
import { dropImpossibleRecord, type Profile } from "./meta.ts";

export interface Credit {
  profile: Profile;
  /** The goals credited now, and all the Charge paid, `bounty` of it for past wins. */
  achieved: AchievementId[];
  earned: number;
  bounty: number;
}

/** A credited goal counts as earned, and a bounty as paid, so this pays nothing the second time. */
export function creditProfile(p: Profile, history: readonly HistoryEntry[] = []): Credit {
  const achieved = ACHIEVEMENT_IDS.filter((id) => !p.achievements.includes(id) && ACHIEVEMENTS[id].proven?.(p));
  const { paid, earned: bounty } = historyBounties(p.bounties, history);
  if (!achieved.length && !bounty) return { profile: p, achieved, earned: 0, bounty };
  const earned = rewardFor(achieved) + bounty;
  const profile = {
    ...p,
    charge: p.charge + earned,
    achievements: [...p.achievements, ...achieved],
    credited: [...p.credited, ...achieved],
    bounties: paid,
  };
  // Only now that the record has paid what it proves.
  return { profile: dropImpossibleRecord(profile), achieved, earned, bounty };
}
