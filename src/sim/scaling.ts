import { BOSS_SECONDS } from "./constants.ts";

/** How enemies grow over a run. Kept apart so any sim module can use it. */

/** From here to the boss the swarm steps up beyond its steady growth. */
export const LATE_FROM = 240;
/** What that adds by the time the boss arrives, on top of the steady growth. */
const LATE_HP = 1.95;
const LATE_SPEED = 0.52;
const LATE_DAMAGE = 0.4;

/** How far into the late run it is: 0 until LATE_FROM, then rising evenly to 1 when the boss arrives. */
export function lateShare(time: number): number {
  return Math.max(0, Math.min(time, BOSS_SECONDS) - LATE_FROM) / (BOSS_SECONDS - LATE_FROM);
}

export function hpScale(time: number): number {
  return (1 + time / 95 + (time / 175) ** 2) * (1 + LATE_HP * lateShare(time));
}

export function speedScale(time: number): number {
  return 1 + Math.min(time, BOSS_SECONDS) / 700 + LATE_SPEED * lateShare(time);
}

export function damageScale(time: number): number {
  return 1 + Math.min(time, BOSS_SECONDS) / 400 + LATE_DAMAGE * lateShare(time);
}
