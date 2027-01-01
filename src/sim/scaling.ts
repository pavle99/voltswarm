import { BOSS_SECONDS } from "./constants.ts";

/** How enemies grow over a run. Kept apart so any sim module can use it. */

/** From here to the boss the swarm steps up beyond its steady growth. */
export const LATE_FROM = 240;
/** What that adds by the time the boss arrives, on top of the steady growth. */
const LATE_HP = 2.25;
const LATE_SPEED = 0.52;
const LATE_DAMAGE = 0.4;

/** How far into the late run it is: 0 until LATE_FROM, then rising evenly to 1 when the boss arrives. */
export function lateShare(time: number, bossAt = BOSS_SECONDS): number {
  return Math.max(0, Math.min(time, bossAt) - LATE_FROM) / (bossAt - LATE_FROM);
}

/** A time on the usual schedule, moved up with an earlier boss. Exactly `seconds` with the usual one. */
export const scheduled = (seconds: number, bossAt: number): number => (seconds * bossAt) / BOSS_SECONDS;

/**
 * The clock the steady growth runs on. An earlier boss brings it forward, so the swarm has grown as much by
 * then as it would have by 9:00. Exactly `time` with the usual boss.
 */
const grownFor = (time: number, bossAt: number): number =>
  time + ((BOSS_SECONDS - bossAt) * Math.min(time, bossAt)) / bossAt;

export function hpScale(time: number, bossAt = BOSS_SECONDS): number {
  const grown = grownFor(time, bossAt);
  return (1 + grown / 95 + (grown / 175) ** 2) * (1 + LATE_HP * lateShare(time, bossAt));
}

export function speedScale(time: number, bossAt = BOSS_SECONDS): number {
  return 1 + grownFor(Math.min(time, bossAt), bossAt) / 700 + LATE_SPEED * lateShare(time, bossAt);
}

export function damageScale(time: number, bossAt = BOSS_SECONDS): number {
  return 1 + grownFor(Math.min(time, bossAt), bossAt) / 400 + LATE_DAMAGE * lateShare(time, bossAt);
}
