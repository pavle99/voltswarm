/** One mine of the Mines weapon. Plain numbers, strings and booleans only: saved runs store it as it is. */
import type { Body } from "../types.ts";

export const MAX_MINES = 96;

export interface Mine extends Body {
  /** Seconds left. */
  life: number;
}

export const createMine = (): Mine => ({ x: 0, y: 0, px: 0, py: 0, life: 0 });
