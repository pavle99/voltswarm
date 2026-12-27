/** What every form of the Harpoon does with its line: throw, take hold, carry and reel back. */
import { clampToArena } from "../arena.ts";
import { DT } from "../constants.ts";
import { pushOut } from "../terrain/cover.ts";
import type { Enemy, World } from "../types.ts";
import { daze } from "./harpoon-hits.ts";
import type { Hook } from "./hook-state.ts";

/** Units a second. */
const FLY_SPEED = 1150;
const HOME_SPEED = 2000;
/** Seconds each of those takes at most. */
export const FLY_SECONDS = 0.7;
const HOME_SECONDS = 0.3;

/** The metal hits something. `size` is how big that looks, in world units. */
export const bite = (world: World, h: Hook, size: number): void =>
  world.events.push("fire", h.x, h.y, size, "harpoonbite", world.player.x, world.player.y);

export function enter(h: Hook, phase: Hook["phase"], seconds: number): void {
  h.phase = phase;
  h.clock = seconds;
}

export function reelIn(h: Hook): void {
  h.target = -1;
  h.size = 0;
  enter(h, "home", HOME_SECONDS);
}

/** Moves the hook to an enemy, which a knock can have thrown over the arena's edge. */
export function takeAt(h: Hook, e: Enemy): void {
  h.size = e.radius;
  h.x = clampToArena(e.x, e.radius);
  h.y = clampToArena(e.y, e.radius);
}

/** Puts the catch where the hook is, whatever it did by itself this tick. */
export function carry(world: World, h: Hook, e: Enemy): void {
  e.x = h.x;
  e.y = h.y;
  // The hook swings over cover; what hangs on it goes round.
  pushOut(world.terrain, e, e.radius);
  e.px = h.px;
  e.py = h.py;
  daze(e);
}

export function home(world: World, h: Hook): void {
  const dx = world.player.x - h.x;
  const dy = world.player.y - h.y;
  const d = Math.hypot(dx, dy);
  const move = Math.min(d, HOME_SPEED * DT);
  if (d <= move) h.clock = 0;
  if (d > 0) {
    h.x += (dx / d) * move;
    h.y += (dy / d) * move;
  }
}

/** Counts down what every hook waits out. */
export function age(h: Hook): void {
  h.px = h.x;
  h.py = h.y;
  h.clock -= DT;
  if (h.phase === "swing" || h.phase === "stick") h.life -= DT;
}

/** Flies one tick at an enemy. True once it is there. */
export function approach(h: Hook, e: Enemy): boolean {
  const dx = e.x - h.x;
  const dy = e.y - h.y;
  const d = Math.hypot(dx, dy);
  h.angle = Math.atan2(dy, dx);
  if (d <= FLY_SPEED * DT + e.radius) return true;
  h.x += (dx / d) * FLY_SPEED * DT;
  h.y += (dy / d) * FLY_SPEED * DT;
  return false;
}

/** Takes where the hook is as its direction and distance from the ship. */
export function measure(world: World, h: Hook): void {
  const { x, y } = world.player;
  h.angle = Math.atan2(h.y - y, h.x - x);
  h.length = Math.hypot(h.x - x, h.y - y);
}
