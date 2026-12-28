/** Setting a reactor off. Apart from the rest of the reactors, so the ability can use it. */
import type { World } from "../types.ts";
import { pushOut } from "./cover.ts";
import type { Reactor } from "./terrain-state.ts";

/** How close the ship's edge must come to set a ready one off. */
const REACTOR_TOUCH = 40;
/** Long enough for the slowest ship, without Drive, to fly straight on over one and be clear. */
export const FUSE_SECONDS = 2.85;
export const BLAST_RADIUS = 470;

/** Whether the straight way from one point to another comes within `reach` of the reactor. */
function passes(r: Reactor, fromX: number, fromY: number, toX: number, toY: number, reach: number): boolean {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const length = dx * dx + dy * dy;
  const t = length > 0 ? Math.min(1, Math.max(0, ((r.x - fromX) * dx + (r.y - fromY) * dy) / length)) : 0;
  return Math.hypot(r.x - fromX - dx * t, r.y - fromY - dy * t) < reach;
}

/** Lights the fuse of a ready reactor that the way from (fromX, fromY) to (toX, toY) touches. */
export function touch(world: World, r: Reactor, fromX: number, fromY: number, toX: number, toY: number): void {
  if (r.phase !== "ready" || !passes(r, fromX, fromY, toX, toY, REACTOR_TOUCH + world.player.radius)) return;
  r.phase = "fuse";
  r.timer = FUSE_SECONDS;
  world.events.push("reactorArm", r.x, r.y, BLAST_RADIUS);
}

/**
 * The ability passing from the ship to (toX, toY): it sets off what it passes through, and ends
 * beside any cover it would have ended in. Returns where that is.
 */
export function dashThrough(world: World, toX: number, toY: number): { x: number; y: number } {
  const { player, terrain } = world;
  for (const r of terrain.reactors) touch(world, r, player.x, player.y, toX, toY);
  const landing = { x: toX, y: toY };
  pushOut(terrain, landing, player.radius);
  return landing;
}
