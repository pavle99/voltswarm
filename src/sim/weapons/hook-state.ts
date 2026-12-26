/** One harpoon, in flight or holding an enemy. Plain numbers, strings and booleans only: saved runs store it as it is. */
import type { Body } from "../types.ts";

/** Two volleys of the Dragnet with every extra harpoon. */
export const MAX_HOOKS = 18;

/**
 * fly: on its way to `target`. swing: circling the ship, with a catch or bare.
 * stick: stuck in something that stays where it is. fling: carrying the catch away. home: reeled back in.
 */
type HookPhase = "fly" | "swing" | "stick" | "fling" | "home";

export interface Hook extends Body {
  phase: HookPhase;
  /** Id of the enemy it flies at or holds, -1 for none. */
  target: number;
  /** Radius of the enemy it holds, 0 while bare. */
  size: number;
  /** Seconds of the hold left. */
  life: number;
  /** Seconds left of a flight, a fling or the way home; while swinging, until it may catch again. */
  clock: number;
  /** Direction from the ship and distance to it, while swinging. */
  angle: number;
  length: number;
  /** 1 or -1: which way it swings. */
  spin: number;
  /** Its place in the circle: the angle it would have had at tick 0. */
  lane: number;
  /** Radians swung so far. */
  turned: number;
  /** Seconds until the next charge comes down the cable, of the `pace` between two. */
  beat: number;
  pace: number;
  /** Its share of the weapon's damage: less than 1 for the Impaler's side harpoons. */
  share: number;
  /** Velocity of a fling. */
  vx: number;
  vy: number;
}

export const createHook = (): Hook => ({
  x: 0,
  y: 0,
  px: 0,
  py: 0,
  phase: "fly",
  target: -1,
  size: 0,
  life: 0,
  clock: 0,
  angle: 0,
  length: 0,
  spin: 1,
  lane: 0,
  turned: 0,
  beat: 0,
  pace: 1,
  share: 1,
  vx: 0,
  vy: 0,
});
