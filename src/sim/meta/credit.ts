/** Pays what a saved profile proves was reached before there was a goal for it. */
import { ACHIEVEMENT_IDS, ACHIEVEMENTS, type AchievementId, rewardFor } from "./achievements.ts";
import { dropImpossibleRecord, type Profile } from "./meta.ts";

export interface Credit {
  profile: Profile;
  /** The goals credited now, and the Charge they paid. */
  achieved: AchievementId[];
  earned: number;
}

/** A credited goal counts as earned, so this pays nothing the second time. */
export function creditProfile(p: Profile): Credit {
  const achieved = ACHIEVEMENT_IDS.filter((id) => !p.achievements.includes(id) && ACHIEVEMENTS[id].proven?.(p));
  if (!achieved.length) return { profile: p, achieved, earned: 0 };
  const earned = rewardFor(achieved);
  const profile = {
    ...p,
    charge: p.charge + earned,
    achievements: [...p.achievements, ...achieved],
    credited: [...p.credited, ...achieved],
  };
  // Only now that the record has paid what it proves.
  return { profile: dropImpossibleRecord(profile), achieved, earned };
}
