/** Fast-forward steps: the sim runs this many times faster than real time. */
export const SPEEDS = [1, 2, 3, 5] as const;

/** The next step up, wrapping back to 1x. */
export function nextSpeed(speed: number): number {
  return SPEEDS.find((s) => s > speed) ?? SPEEDS[0];
}
