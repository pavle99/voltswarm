import { ARENA_HALF } from "./constants.ts";

export function clampToArena(v: number, radius: number): number {
  const max = ARENA_HALF - radius;
  return v < -max ? -max : v > max ? max : v;
}
