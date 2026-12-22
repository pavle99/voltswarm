/** How enemies grow over a run. Kept apart so any sim module can use it. */
export function hpScale(time: number): number {
  return 1 + time / 95 + (time / 175) ** 2;
}

export function speedScale(time: number): number {
  return 1 + Math.min(time, 540) / 700;
}

export function damageScale(time: number): number {
  return 1 + Math.min(time, 540) / 400;
}
