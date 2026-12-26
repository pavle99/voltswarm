/** One harpoon, in flight or holding an enemy. Plain numbers, strings and booleans only: saved runs store it as it is. */
import type { Body } from "../types.ts";

export const MAX_HOOKS = 12;

export interface Hook extends Body {
  /** Seconds left. */
  life: number;
}

export const createHook = (): Hook => ({ x: 0, y: 0, px: 0, py: 0, life: 0 });
