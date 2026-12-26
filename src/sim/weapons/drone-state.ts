/** One of the Drones. Plain numbers, strings and booleans only: saved runs store it as it is. */
import type { Body } from "../types.ts";

export const MAX_DRONES = 32;

export interface Drone extends Body {
  /** Seconds left. */
  life: number;
}

export const createDrone = (): Drone => ({ x: 0, y: 0, px: 0, py: 0, life: 0 });
