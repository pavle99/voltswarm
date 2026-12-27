/** Keeping things out of cover. Geometry only, so anything that places or moves something can use it. */
import { ARENA_HALF } from "../constants.ts";
import type { World } from "../types.ts";
import type { Cover, Terrain } from "./terrain-state.ts";

interface Spot {
  x: number;
  y: number;
}

/** The cover that a circle of `radius` at (x, y) overlaps, if any. */
export function coverAt(terrain: Terrain, x: number, y: number, radius: number): Cover | null {
  for (const c of terrain.cover) {
    const min = c.radius + radius;
    const dx = x - c.x;
    const dy = y - c.y;
    if (dx * dx + dy * dy < min * min) return c;
  }
  return null;
}

/** Moves a circle that overlaps cover to its nearest edge. Covers are far apart, so one is enough. */
export function pushOut(terrain: Terrain, at: Spot, radius: number): void {
  const c = coverAt(terrain, at.x, at.y, radius);
  if (!c) return;
  const dx = at.x - c.x;
  const dy = at.y - c.y;
  const d = Math.hypot(dx, dy);
  // A hair outside, so rounding never leaves it overlapping.
  const out = c.radius + radius + 0.01;
  at.x = c.x + (d > 0 ? dx / d : 1) * out;
  at.y = c.y + (d > 0 ? dy / d : 0) * out;
}

/** Cover takes an enemy shot that reaches it. */
export function stopsShot(world: World, s: Spot & { radius: number }): boolean {
  if (!coverAt(world.terrain, s.x, s.y, s.radius / 2)) return false;
  world.events.push("block", s.x, s.y);
  return true;
}

/** Half the width a way out has to leave free, and how far to either side one is looked for. */
const LANE = 45;
const TURNS = [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6, 0.75, -0.75];

/** Whether the straight way from (x, y) is free of cover and stays inside the arena. */
function wayOut(terrain: Terrain, x: number, y: number, angle: number, reach: number): boolean {
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  if (Math.max(Math.abs(x + ux * reach), Math.abs(y + uy * reach)) > ARENA_HALF - 30) return false;
  return terrain.cover.every((c) => {
    const along = Math.min(reach, Math.max(0, (c.x - x) * ux + (c.y - y) * uy));
    return Math.hypot(c.x - x - ux * along, c.y - y - uy * along) >= c.radius + LANE;
  });
}

/**
 * The direction nearest to `angle` in which a gap left open at (x, y) isn't blocked by cover, for
 * the rings and nooses that have one way out. `angle` itself if none nearby is better.
 */
export function openWay(world: World, x: number, y: number, angle: number, reach: number): number {
  for (const turn of TURNS) if (wayOut(world.terrain, x, y, angle + turn, reach)) return angle + turn;
  return angle;
}
