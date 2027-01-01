/** Shard Halo: kills leave shards circling the ship, which burst on the first enemy or shot they meet. */
import { DT } from "../constants.ts";
import { MAX_ENEMY_RADIUS, touches } from "../enemies/enemy-core.ts";
import type { Enemy, World } from "../types.ts";
import { strength } from "./strength.ts";
import { HALO } from "./tuning.ts";

/** Splitter and Twin Core add places. */
export const haloPlaces = (world: World): number => HALO.places + world.stats.extraProjectiles;

/** Angle of a place in the circle at a given time. */
export const shardAngle = (world: World, place: number, time: number): number =>
  time * HALO.spin + (place / haloPlaces(world)) * Math.PI * 2;

/** Puts a new shard in the first free place once enough enemies fell. With no place free, one waits. */
function grow(world: World): void {
  const state = world.mythicState;
  // Twin Core can be swapped away, and its places with it.
  const places = haloPlaces(world);
  if (state.shards.length > places) state.shards.length = places;
  while (state.shardKills >= HALO.kills) {
    const free = Array.from({ length: places }, (_, i) => i).find((i) => !state.shards[i]);
    if (free === undefined) {
      state.shardKills = HALO.kills;
      return;
    }
    state.shards[free] = true;
    state.shardKills -= HALO.kills;
  }
}

function meetsEnemy(world: World, x: number, y: number): boolean {
  const { grid, enemies, bosses } = world;
  const hit = (e: Enemy): boolean => !e.dead && touches(e, x, y, HALO.size);
  if (bosses.some(hit)) return true;
  const n = grid.query(x, y, HALO.size + MAX_ENEMY_RADIUS);
  for (let k = 0; k < n; k++) if (hit(enemies.items[grid.found[k]])) return true;
  return false;
}

/** Takes one enemy shot out of the air, if there is one here. */
function meetsShot(world: World, x: number, y: number): boolean {
  const { shots } = world;
  for (let i = 0; i < shots.count; i++) {
    const s = shots.items[i];
    if ((s.x - x) ** 2 + (s.y - y) ** 2 >= (HALO.size + s.radius) ** 2) continue;
    world.events.push("block", s.x, s.y);
    shots.release(i);
    return true;
  }
  return false;
}

export function updateHalo(world: World): void {
  grow(world);
  const { shards } = world.mythicState;
  const { player } = world;
  const damage = HALO.damage * strength(world);
  for (let i = 0; i < shards.length; i++) {
    if (!shards[i]) continue;
    const a = shardAngle(world, i, world.tick * DT);
    const x = player.x + Math.cos(a) * HALO.radius;
    const y = player.y + Math.sin(a) * HALO.radius;
    if (!meetsShot(world, x, y) && !meetsEnemy(world, x, y)) continue;
    shards[i] = false;
    world.blasts.push({ x, y, radius: HALO.blast, damage, source: "halo" });
  }
}
