/** One of the Drones. Plain numbers, strings and booleans only: saved runs store it as it is. */
import type { Body } from "../types.ts";

export const MAX_DRONES = 32;

export interface Drone extends Body {
  /** docked: recharging beside the ship. out: hunting. back: flying home, its time is up. */
  phase: "docked" | "out" | "back";
  /** Seconds of recharge left when docked, else of flight. */
  timer: number;
  /** Heading. */
  angle: number;
  /** How hard it is turning, -1 to 1; only for drawing. */
  bank: number;
  /** Id of the enemy it is after, or -1, and the seconds it has been trying to get there. */
  target: number;
  chase: number;
  /** Seconds it still shoots on past the enemy it rammed before it turns. */
  coast: number;
  /** Seconds before it can bite anything again. */
  gap: number;
  /** The enemy it bit last, and the seconds before it can bite that one again. */
  last: number;
  again: number;
}

export const createDrone = (): Drone => ({
  x: 0,
  y: 0,
  px: 0,
  py: 0,
  phase: "docked",
  timer: 0,
  angle: 0,
  bank: 0,
  target: -1,
  chase: 0,
  coast: 0,
  gap: 0,
  last: -1,
  again: 0,
});
