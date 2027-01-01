/** What the bot knows about the map: going round cover, and using reactors. */
import { coverAt, pushOut } from "../../src/sim/terrain/cover.ts";
import { BLAST_RADIUS } from "../../src/sim/terrain/fuse.ts";
import type { World } from "../../src/sim/types.ts";
import { canSee } from "./sight.ts";

/** Room it keeps beside cover it walks past. */
const BERTH = 18;
/** Enemies around a ready reactor that make it worth the trip. */
const CROWD = 40;

interface Spot {
  x: number;
  y: number;
}

/** Where a move would really leave the ship: cover stops it at its edge. */
export function endsAt(world: World, x: number, y: number): Spot {
  const at = { x, y };
  pushOut(world.terrain, at, world.player.radius);
  return at;
}

/** Cover to be pinned against is worth keeping off, and a fuse means leave. */
export function terrainDanger(world: World, x: number, y: number): number {
  const r = world.player.radius;
  let total = coverAt(world.terrain, x, y, r + 4) ? 3 : 0;
  for (const reactor of world.terrain.reactors) {
    if (reactor.phase !== "fuse") continue;
    const inside = BLAST_RADIUS + r - Math.hypot(x - reactor.x, y - reactor.y);
    if (inside > 0) total += 20 + inside / 5;
  }
  return total;
}

/**
 * Where to head to reach `target`: straight there, or past the side of the nearest cover in the
 * way. Without this it stands against a block for good.
 */
export function aroundCover<T extends Spot>(world: World, target: T): T {
  const { player: p, terrain } = world;
  const dx = target.x - p.x;
  const dy = target.y - p.y;
  const d = Math.hypot(dx, dy) || 1;
  const ux = dx / d;
  const uy = dy / d;
  let first = Infinity;
  let way: T = target;
  for (const c of terrain.cover) {
    const along = (c.x - p.x) * ux + (c.y - p.y) * uy;
    const off = (c.y - p.y) * ux - (c.x - p.x) * uy;
    const room = c.radius + p.radius + BERTH;
    if (along <= 0 || along >= Math.min(d, first) || Math.abs(off) >= room) continue;
    first = along;
    // Past the side it is already nearer to.
    const side = off > 0 ? -1 : 1;
    way = { ...target, x: c.x - uy * room * side * 1.2, y: c.y + ux * room * side * 1.2 };
  }
  return way;
}

function crowdAt(world: World, x: number, y: number): number {
  const { enemies } = world;
  let count = 0;
  for (let i = 0; i < enemies.count && count < CROWD; i++) {
    const e = enemies.items[i];
    if ((e.x - x) ** 2 + (e.y - y) ** 2 < BLAST_RADIUS ** 2 && canSee(world, e)) count++;
  }
  return count;
}

/** A full reactor with a crowd round it, or following the bot, is worth walking to. */
export function offerReactors(world: World, offer: (x: number, y: number, pull: number) => void): void {
  const { player: p, terrain } = world;
  if (p.hp < p.maxHp * 0.4) return;
  for (const r of terrain.reactors) {
    if (r.phase !== "ready") continue;
    if (crowdAt(world, r.x, r.y) >= CROWD || crowdAt(world, p.x, p.y) >= CROWD) offer(r.x, r.y, 10);
  }
}
